#!/usr/bin/env python3
"""Ask "is there work?" with plain code, before you pay for a model to look.

    python3 work_gate.py check gates.yaml inbox              # exit 0: there is work, 1: nothing to do
    python3 work_gate.py run gates.yaml inbox -- CMD ...     # run CMD only when there is work

A gate has one or more checks. Any one of them can say there is work:
  new_files: "drop/*.csv"      a file that is new, or whose size or write time changed
  new_lines: "log/leads.csv"   lines added to a file that only grows
  command: "some command"      the command prints something (it must exit 0)
  weekdays: [mon]              today is one of these days
  month_days: [1]              today is one of these days of the month

`run` remembers what it saw only after CMD exits 0, and it remembers what was there before CMD
started, so work that fails or arrives during a run is picked up next time. `mark` remembers the
current files by hand. Paths start at the config file's folder. Exit 2: the gate could not be checked.
"""
import argparse
import datetime as dt
import glob
import json
import os
import subprocess
import tempfile
import shlex
import sys

import yaml

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
KINDS = ("new_files", "new_lines", "command", "weekdays", "month_days")


def load(config, name):
    with open(config, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    gates = doc.get("gates") if isinstance(doc, dict) else None
    if not isinstance(gates, dict) or name not in gates:
        raise ValueError(f"no gate named {name!r} under `gates`")
    checks = gates[name]
    if not isinstance(checks, list) or not checks:
        raise ValueError(f"{name}: needs a list of checks")
    for c in checks:
        if not isinstance(c, dict) or len(c) != 1 or next(iter(c)) not in KINDS:
            raise ValueError(f"{name}: each check is one of {', '.join(KINDS)}")
        kind, value = next(iter(c.items()))
        if kind == "command" and isinstance(value, list) and value and all(isinstance(v, str) for v in value):
            continue
        if kind in ("new_files", "new_lines", "command") and not (isinstance(value, str) and value):
            raise ValueError(f"{name}: {kind} needs text")
        if kind == "weekdays" and not (isinstance(value, list) and value and set(value) <= set(DAYS)):
            raise ValueError(f"{name}: weekdays is a list from {', '.join(DAYS)}")
        if kind == "month_days" and not (isinstance(value, list) and value
                                         and all(type(d) is int and 1 <= d <= 31 for d in value)):
            raise ValueError(f"{name}: month_days is a list of numbers from 1 to 31")
    return checks


def look(checks, root, seen, today):
    """(reasons there is work, what to remember once the work is done)."""
    reasons, now = [], {}
    for c in checks:
        kind, value = next(iter(c.items()))
        key = f"{kind} {value}"
        if kind in ("new_files", "new_lines"):
            paths = sorted(p for p in glob.glob(os.path.join(glob.escape(root), value), recursive=True)
                           if os.path.isfile(p))
        if kind == "new_files":
            old = seen.get(key, {})
            state = {}
            for p in paths:
                s = os.stat(p)
                state[os.path.relpath(p, root)] = [s.st_size, s.st_mtime_ns]
            fresh = [p for p, sig in state.items() if old.get(p) != sig]
            if fresh:
                reasons.append(f"{len(fresh)} new or changed file(s): {', '.join(fresh[:3])}")
            now[key] = state
        elif kind == "new_lines":
            old = seen.get(key, {})
            state = {}
            for p in paths:
                with open(p, "rb") as f:
                    state[os.path.relpath(p, root)] = sum(1 for line in f if line.strip())
            for p, count in state.items():
                before = old.get(p, 0)
                if count < before:  # the file was cut or replaced, so all of it is unread
                    before = 0
                if count > before:
                    reasons.append(f"{count - before} new line(s) in {p}")
            now[key] = state
        elif kind == "command":
            r = subprocess.run(shlex.split(value) if isinstance(value, str) else value, cwd=root, capture_output=True, text=True, timeout=60)
            if r.returncode != 0:
                raise RuntimeError(f"command exited {r.returncode}: {value}")
            if r.stdout.strip():
                reasons.append(f"command printed {len(r.stdout.strip().splitlines())} line(s): {value}")
        elif kind == "weekdays" and DAYS[today.weekday()] in value:
            reasons.append(f"today is {DAYS[today.weekday()]}")
        elif kind == "month_days" and today.day in value:
            reasons.append(f"today is day {today.day} of the month")
    return reasons, now


def read_state(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_state(path, name, now):
    state = read_state(path)
    state[name] = now
    with tempfile.NamedTemporaryFile("w", dir=os.path.dirname(os.path.abspath(path)), delete=False) as f:
        json.dump(state, f)
    os.replace(f.name, path)


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    command = []
    if "--" in argv:
        i = argv.index("--")
        argv, command = argv[:i], argv[i + 1:]
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("action", choices=("check", "run", "mark"))
    ap.add_argument("config")
    ap.add_argument("gate")
    ap.add_argument("--allow-command", action="store_true", help="allow trusted executable checks")
    ap.add_argument("--state", help="memory file (default: CONFIG.state.json)")
    ap.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today())
    a = ap.parse_args(argv)
    if (a.action == "run") != bool(command):
        ap.error("`run` needs a command after --, and only `run` takes one")
    state_path = a.state or a.config + ".state.json"
    try:
        checks = load(a.config, a.gate)
        if any("command" in check for check in checks) and not a.allow_command:
            raise ValueError("executable checks require --allow-command")
        root = os.path.dirname(os.path.abspath(a.config))
        reasons, now = look(checks, root, read_state(state_path).get(a.gate, {}), a.today)
        if a.action == "mark":
            save_state(state_path, a.gate, now)
            print(f"MARKED {a.gate}")
            return 0
        if not reasons:
            print(f"SKIP {a.gate}: nothing to do")
            return 1 if a.action == "check" else 0
        print(f"WORK {a.gate}: {'; '.join(reasons)}", flush=True)
        if a.action == "check":
            return 0
        code = subprocess.run(command).returncode
        if code == 0:
            save_state(state_path, a.gate, now)
        return code
    except (OSError, ValueError, RuntimeError, yaml.YAMLError, subprocess.TimeoutExpired) as exc:
        print(f"work gate: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
