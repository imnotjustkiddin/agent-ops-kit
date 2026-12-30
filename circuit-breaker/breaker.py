"""Circuit breaker for scheduled jobs: stop a job that keeps failing for the same reason, and test it now and then.

    python3 breaker.py run --job nightly-report [--config breaker.example.yaml] [--timeout 600] -- <command>
    python3 breaker.py status

Put `run` in front of the command your scheduler starts. Every failed run gets a named cause. Two failures in a row
with the same cause open the breaker (four when the cause is unknown). While it is open the command does not start,
except for one probe every few hours. A good probe closes the breaker.

`run` exits with the command's own code, 75 when the run was held, or 124 when it timed out. State is one small JSON
file per job in --state-dir (default .breaker). It holds the cause and times, never the job's output.

The rules (gate, after_run, derive_cause) are pure functions on plain dicts, so you can also import them.
"""
import argparse
import datetime as dt
import json
import os
import re
import signal
import subprocess
import fcntl
import tempfile
import sys

import yaml

HELD, TIMED_OUT = 75, 124
DEFAULTS = {
    "open_after": 2,          # failures in a row with the same named cause
    "open_after_other": 4,    # "other" is a guess, so it needs more evidence
    "probe_minutes": 360,
    "ignored_causes": [],     # causes some other system already handles; they never open a breaker
    # Matched against the lower-cased output, first match wins, so put the most specific phrases first.
    "cause_phrases": {
        "rate limit": "rate_limit",
        "too many requests": "rate_limit",
        "usage limit": "usage_limit",
        "unauthorized": "signed_out",
        "not logged in": "signed_out",
        "connection refused": "network",
        "could not resolve host": "network",
        "no module named": "missing_dependency",
        "command not found": "missing_command",
        "no space left on device": "disk_full",
    },
}
# A job that knows why it failed can say so by printing a line like "blocked_by: signed_out".
REPORTED = re.compile(r"^blocked_by:[ \t]*([a-z0-9_:.-]{1,60})[ \t]*$", re.M)


def load_config(path=None):
    cfg = dict(DEFAULTS)
    if path:
        with open(path, encoding="utf-8") as f:
            user = yaml.safe_load(f) or {}
        unknown = sorted(set(user) - set(DEFAULTS))
        if unknown:
            raise ValueError("unknown config key(s): " + ", ".join(unknown))
        cfg.update(user)
    return cfg


def derive_cause(text, cfg, timed_out=False):
    """The cause of a failed run: what the job reported, then timeout, then the phrase table, else "other"."""
    reported = REPORTED.findall(text or "")
    if reported:
        return reported[-1]
    if timed_out:
        return "timeout"
    low = (text or "").lower()
    for phrase, cause in cfg["cause_phrases"].items():
        if phrase.lower() in low:
            return cause
    return "other"


def _iso(d):
    return d.isoformat(timespec="seconds")


def gate(state, now, cfg, force=False):
    """(decision, reason) before a run. decision is "run", "hold" or "probe"."""
    if not state.get("open"):
        return "run", None
    if force:
        return "probe", "forced"
    last = dt.datetime.fromisoformat(state.get("last_probe_at") or state["opened_at"])
    if now - last >= dt.timedelta(minutes=cfg["probe_minutes"]):
        return "probe", f"{cfg['probe_minutes']} minutes since the last try"
    return "hold", f"breaker open: {state.get('cause')} since {state.get('opened_at')}"


def after_run(state, ok, cause, now, cfg):
    """(new_state, event) after a run. event is None, "open", "close" or "cause_changed". Alert on events, not runs."""
    if ok:
        return {"open": False, "streak": 0}, ("close" if state.get("open") else None)
    new = dict(state)
    if state.get("open"):
        new["last_probe_at"] = _iso(now)  # any failed try restarts the wait
        if cause == state.get("cause"):
            new["streak"] = state.get("streak", 0) + 1
            return new, None
        new.update(cause=cause, streak=1)
        return new, "cause_changed"
    if cause in cfg["ignored_causes"]:
        return {"open": False, "streak": 0}, None
    new.update(open=False, cause=cause, streak=state.get("streak", 0) + 1 if state.get("cause") == cause else 1)
    if new["streak"] >= (cfg["open_after_other"] if cause == "other" else cfg["open_after"]):
        new.update(open=True, opened_at=_iso(now), last_probe_at=_iso(now))
        return new, "open"
    return new, None


def state_path(state_dir, job):
    if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._-]{0,99}", job):
        raise ValueError("job name: letters, digits, dot, dash and underscore only")
    return os.path.join(state_dir, job + ".json")


def load_state(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_state(path, state):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=os.path.dirname(path) or ".", delete=False) as f:
        json.dump(state, f, indent=1)
    os.replace(f.name, path)


def run_command(cmd, timeout=None):
    """(exit_code, output, timed_out). On a timeout the whole process group is stopped, not only the parent."""
    supervised = os.environ.get("AGENT_OPS_NIGHT_RUNNER") == "1"
    if supervised and timeout is not None:
        return 2, "set timeout on night-runner only when running under its supervision\n", False
    try:
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace",
                             start_new_session=not supervised)
    except OSError as exc:
        return 127, f"command not found or not runnable: {exc}\n", False
    try:
        out, _ = p.communicate(timeout=timeout)
        return p.returncode, out, False
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        out, _ = p.communicate()
        return TIMED_OUT, out, True


def cmd_run(a):
    cfg = load_config(a.config)
    path = state_path(a.state_dir, a.job)
    os.makedirs(a.state_dir, mode=0o700, exist_ok=True)
    with open(path + ".lock", "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print(f"HOLD {a.job}: another run is active")
            return HELD
        return run_locked(a, cfg, path)


def run_locked(a, cfg, path):
    state = load_state(path)
    decision, reason = gate(state, dt.datetime.now(dt.timezone.utc), cfg, a.force)
    if decision == "hold":
        print(f"HOLD {a.job}: {reason}")
        return HELD
    if decision == "probe":
        print(f"PROBE {a.job}: {reason}")
    code, out, timed_out = run_command(a.command, a.timeout)
    sys.stdout.write(out)
    ok = code == 0
    cause = None if ok else derive_cause(out, cfg, timed_out)
    state, event = after_run(state, ok, cause, dt.datetime.now(dt.timezone.utc), cfg)
    save_state(path, state)
    if not ok:
        print(f"FAILED {a.job}: {cause} ({state['streak']} in a row)")
    if event:
        print(f"BREAKER {event} {a.job}")
    return code if code >= 0 else 128 - code  # killed by a signal: the usual shell code


def cmd_status(a):
    names = sorted(n for n in os.listdir(a.state_dir) if n.endswith(".json")) if os.path.isdir(a.state_dir) else []
    held = 0
    for n in names:
        s = load_state(os.path.join(a.state_dir, n))
        if s.get("open"):
            held += 1
            print(f"{n[:-5]}: open, {s.get('cause')} since {s.get('opened_at')}")
    print(f"{held} open of {len(names)} job(s)")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--job", required=True)
    r.add_argument("--config")
    r.add_argument("--state-dir", default=".breaker")
    r.add_argument("--timeout", type=float, help="seconds")
    r.add_argument("--force", action="store_true", help="run now even if the breaker is open")
    r.add_argument("command", nargs=argparse.REMAINDER, help="-- then the command to run")
    s = sub.add_parser("status")
    s.add_argument("--state-dir", default=".breaker")
    a = ap.parse_args(argv)
    if a.cmd == "status":
        return cmd_status(a)
    if a.command[:1] == ["--"]:
        a.command = a.command[1:]
    if not a.command:
        ap.error("give the command to run after --")
    return cmd_run(a)


if __name__ == "__main__":
    sys.exit(main())
