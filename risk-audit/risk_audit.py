#!/usr/bin/env python3
"""Fail a job that reads private data, reads outside text and can send, with no guard.

    python3 risk_audit.py jobs.yaml

Each job in the `jobs` list names all three, as a list (use [] for none):
  private_data   what it can read that must not leak
  outside_text   what it reads that a stranger can write
  can_send       any way data can leave: mail, posts, web requests, shared files
A job with all three needs a `guard` with `how` (approval, recipients, split or sandbox) and a `note`.

The tool checks what you declare. It does not read your code or prompts.
Exit 0: no job fails. 1: at least one does. 2: the file cannot be used.
"""
import argparse
import json
import sys

import yaml

LEGS = ("private_data", "outside_text", "can_send")
GUARDS = {"approval": "a person approves each send", "recipients": "it can only send to a fixed list",
          "split": "the part that reads outside text cannot send", "sandbox": "network and tools are locked down"}


def load(path):
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    jobs = doc.get("jobs") if isinstance(doc, dict) else None
    if not isinstance(jobs, list) or not jobs:
        raise ValueError("the file needs a `jobs` list with at least one job")
    seen = set()
    for job in jobs:
        if not isinstance(job, dict) or not isinstance(job.get("name"), str) or not job["name"]:
            raise ValueError("every job needs a `name`")
        name = job["name"]
        if name in seen:
            raise ValueError(f"{name}: listed twice")
        seen.add(name)
        unknown = sorted(str(k) for k in set(job) - {"name", "guard", *LEGS})
        if unknown:
            raise ValueError(f"{name}: unknown key(s): {', '.join(unknown)}")
    return jobs


def audit(job):
    """(status, detail). status is ok, guarded or FAIL."""
    # A missing or vague answer is never read as "no".
    unclear = [leg for leg in LEGS if not isinstance(job.get(leg), list)]
    if unclear:
        return "FAIL", f"say what these are, with [] for none: {', '.join(unclear)}"
    missing = [leg for leg in LEGS if not job[leg]]
    if missing:
        return "ok", f"no {', '.join(missing)}"
    guard = job.get("guard")
    if guard is None:
        return "FAIL", "has private data, outside text and can send, with no guard"
    how = guard.get("how") if isinstance(guard, dict) else None
    note = guard.get("note") if isinstance(guard, dict) else None
    if not isinstance(how, str) or how not in GUARDS or not isinstance(note, str) or not note.strip():
        return "FAIL", f"the guard needs `how` ({', '.join(GUARDS)}) and a `note`"
    if note.strip().lower().strip(".!? ") in {"todo", "tbd", "n/a", "none", "unknown", "pending", "fixme"}:
        return "FAIL", "describe the actual control instead of a placeholder"
    return "guarded", f"{how}: {note.strip()}"


def main(argv=None):
    ap = argparse.ArgumentParser(description="Fail risky jobs that have no guard.")
    ap.add_argument("jobs")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    try:
        jobs = load(args.jobs)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"risk-audit: cannot use {args.jobs}: {exc}", file=sys.stderr)
        return 2
    rows = [(job["name"], *audit(job)) for job in jobs]
    failed = sum(status == "FAIL" for _, status, _ in rows)
    if args.json:
        print(json.dumps([{"job": n, "status": s, "detail": d} for n, s, d in rows], indent=2))
    else:
        for name, status, detail in rows:
            print(f"{status:<8} {name}: {detail}")
        print(f"{failed} of {len(rows)} jobs failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
