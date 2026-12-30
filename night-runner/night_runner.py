"""Night runner: run a list of jobs from one file, unattended, without piling up or hanging.

    python3 night_runner.py run jobs.yaml                 # dry run: shows the plan, runs nothing
    python3 night_runner.py run jobs.yaml --go            # runs the jobs
    python3 night_runner.py reset jobs.yaml JOB           # let a stopped job run again

State and the log go in --state-dir (default: private per-config state). Jobs run one at a time, in order,
from the jobs file's folder. Exit codes: 0 fine, 1 a job failed or is stopped, 2 bad jobs file, 75 already running.
"""
import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
import re
import signal
import subprocess
import tempfile
import sys

import yaml

FAILED, BAD_FILE, BUSY = 1, 2, 75
TOP_KEYS = {"max_failures", "timeout", "jobs"}
JOB_KEYS = {"name", "command", "check", "timeout"}


def _argv(value):
    return isinstance(value, list) and bool(value) and all(isinstance(v, str) for v in value)


def _seconds(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0


def load_jobs(path):
    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f)
    if not isinstance(data, dict) or set(data) - TOP_KEYS or not isinstance(data.get("jobs"), list):
        raise ValueError("the file needs a jobs list; allowed keys: " + ", ".join(sorted(TOP_KEYS)))
    limit = data.get("max_failures", 3)
    if not isinstance(limit, int) or limit < 1:
        raise ValueError("max_failures must be a whole number, 1 or more")
    seen, jobs = set(), []
    for raw in data["jobs"]:
        if not isinstance(raw, dict) or set(raw) - JOB_KEYS:
            raise ValueError("each job may only have: " + ", ".join(sorted(JOB_KEYS)))
        name = str(raw.get("name", ""))
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._-]{0,99}", name) or name in seen:
            raise ValueError(f"job name missing, repeated or not allowed: {name!r}")
        seen.add(name)
        job = {"name": name, "command": raw.get("command"), "check": raw.get("check"),
               "timeout": raw.get("timeout", data.get("timeout", 600))}
        if not _argv(job["command"]) or (job["check"] is not None and not _argv(job["check"])):
            raise ValueError(f"{name}: command and check are lists of strings, such as [python3, job.py]")
        if not _seconds(job["timeout"]):
            raise ValueError(f"{name}: timeout is a number of seconds above 0")
        jobs.append(job)
    return jobs, limit


def run_group(cmd, timeout, cwd, out):
    """Exit code, or None on a timeout. The command gets its own process group and only that group is killed."""
    try:
        p = subprocess.Popen(cmd, cwd=cwd, stdout=out, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                             start_new_session=True, env={**os.environ, "AGENT_OPS_NIGHT_RUNNER": "1"})
    except OSError as exc:
        out.write(f"could not start: {exc}\n")
        return 127
    try:
        return p.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        return None
    finally:
        if p.returncode is None:  # timed out, or the runner itself is being stopped
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            p.wait()


def save(path, state):
    with tempfile.NamedTemporaryFile("w", dir=os.path.dirname(os.path.abspath(path)), delete=False) as f:
        json.dump(state, f, indent=1)
    os.replace(f.name, path)


def load(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def run_one(job, cwd, log):
    """("ok" | "skip" | "fail", detail) for one job."""
    if job["check"]:
        code = run_group(job["check"], job["timeout"], cwd, log)
        if code == 1:
            return "skip", "no work"
        if code != 0:
            return "fail", "check timed out" if code is None else f"check exit {code}"
    code = run_group(job["command"], job["timeout"], cwd, log)
    if code is None:
        return "fail", f"timed out after {job['timeout']}s"
    return ("ok", "") if code == 0 else ("fail", f"exit {code}")


def run(jobs, limit, cwd, state_dir, go):
    state_path = os.path.join(state_dir, "state.json")
    if not go:
        state = load(state_path)
        for job in jobs:
            n = state.get(job["name"], 0)
            if n >= limit:
                print(f"STOPPED {job['name']}: {n} failures in a row")
            else:
                extra = ", only if its check finds work" if job["check"] else ""
                print(f"WOULD RUN {job['name']}: {job['command']}{extra}")
        print("dry run: nothing ran. Add --go to run.")
        return 0
    os.makedirs(state_dir, mode=0o700, exist_ok=True)
    with open(os.path.join(state_dir, "lock"), "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("BUSY: another run holds the lock")
            return BUSY
        state, result = load(state_path), 0
        logfile = os.path.join(state_dir, "runner.log")
        if os.path.islink(logfile):
            raise ValueError("refusing linked log")
        if os.path.exists(logfile) and os.path.getsize(logfile) >= 5 * 1024 * 1024:
            os.chmod(logfile, 0o600)
            os.replace(logfile, logfile + ".1")
        fd = os.open(logfile, os.O_WRONLY | os.O_APPEND | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "a", encoding="utf-8", buffering=1) as log:
            def say(line):
                print(line)
                log.write(f"{dt.datetime.now().isoformat(timespec='seconds')} {line}\n")

            for job in jobs:
                name = job["name"]
                if state.get(name, 0) >= limit:
                    say(f"STOPPED {name}: {state[name]} failures in a row. Fix it, then reset.")
                    result = FAILED
                    continue
                say(f"START {name}")
                before = state.get(name, 0)
                state[name] = before + 1  # counted first, so a run that is killed half way still counts
                save(state_path, state)
                outcome, detail = run_one(job, cwd, log)
                state[name] = {"ok": 0, "skip": before, "fail": before + 1}[outcome]
                save(state_path, state)
                say(f"{outcome.upper()} {name}" + (f": {detail}" if detail else ""))
                if outcome == "fail":
                    result = FAILED
        return result


def _stop(signum, frame):
    raise SystemExit(128 + signum)


def default_state(jobs_file):
    legacy = os.path.join(os.path.dirname(os.path.abspath(jobs_file)), ".night-runner")
    if os.path.isdir(legacy):
        return legacy
    base = os.environ.get("XDG_STATE_HOME") or os.path.expanduser("~/.local/state")
    key = hashlib.sha256(os.path.realpath(jobs_file).encode()).hexdigest()[:20]
    return os.path.join(base, "agent-ops-kit", "night-runner", key)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["run", "reset"])
    ap.add_argument("jobs_file")
    ap.add_argument("job", nargs="?")
    ap.add_argument("--go", action="store_true", help="run for real (the default is a dry run)")
    ap.add_argument("--state-dir")
    a = ap.parse_args(argv)
    cwd = os.path.dirname(os.path.abspath(a.jobs_file))
    state_dir = os.path.abspath(a.state_dir or default_state(a.jobs_file))
    try:
        jobs, limit = load_jobs(a.jobs_file)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"bad jobs file: {exc}", file=sys.stderr)
        return BAD_FILE
    if a.action == "reset":
        if a.job not in [j["name"] for j in jobs]:
            ap.error("reset needs the name of a job in the file")
        os.makedirs(state_dir, mode=0o700, exist_ok=True)
        with open(os.path.join(state_dir, "lock"), "a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)  # waits for a running batch
            path = os.path.join(state_dir, "state.json")
            state = load(path)
            state.pop(a.job, None)
            save(path, state)
        print(f"RESET {a.job}")
        return 0
    return run(jobs, limit, cwd, state_dir, a.go)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, _stop)
    sys.exit(main())
