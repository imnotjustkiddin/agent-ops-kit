"""Planner: choose which tickets an autonomous worker takes next, from a list of candidates.

    python3 planner.py tickets.json [--config planner.example.yaml]

tickets.json: [{"key": "T-1", "priority": "High", "labels": ["candidate"], "age_days": 3, "attempts": 0,
"done_when": "The page loads", "hold_until": "2030-01-01"}]. A ticket is skipped when it lacks the candidate
label, carries a skip label, has no done_when line, is on hold until a future date, or has used its attempts. The rest sort by priority, then age. Prints which tickets start,
which wait when the cap is reached, and why each skipped ticket was excluded.
"""
import argparse
import datetime
import json
import sys

import yaml

DEFAULTS = {"candidate_label": "candidate", "skip_labels": ["in-progress", "human-only"], "max_attempts": 2,
            "cap": 3, "require_done_when": True,
            "priority_order": ["Highest", "High", "Medium", "Low"]}


def why_not(t, cfg, today):
    labels = set(t.get("labels", []))
    if cfg["candidate_label"] not in labels:
        return "not a candidate"
    hit = labels & set(cfg["skip_labels"])
    if hit:
        return "label " + sorted(hit)[0]
    if cfg["require_done_when"] and not str(t.get("done_when") or "").strip():
        return "no done_when line"
    hold = t.get("hold_until")
    if hold and datetime.date.fromisoformat(hold) > today:
        return f"on hold until {hold}"
    if t.get("attempts", 0) >= cfg["max_attempts"]:
        return "attempts used"
    return None


def plan(tickets, cfg=None, today=None):
    """Return started keys, skipped key/reason pairs, and waiting keys."""
    unknown = sorted(set(cfg or {}) - set(DEFAULTS))
    if unknown:
        raise ValueError("unknown config key(s): " + ", ".join(unknown))  # a typo must not change the plan quietly
    cfg = {**DEFAULTS, **(cfg or {})}
    today = today or datetime.date.today()
    skipped, ready = [], []
    for t in tickets:
        r = why_not(t, cfg, today)
        (skipped.append((t["key"], r)) if r else ready.append(t))
    order = cfg["priority_order"]
    ready.sort(key=lambda t: (order.index(t["priority"]) if t.get("priority") in order else len(order),
                              -t.get("age_days", 0), t["key"]))
    keys = [t["key"] for t in ready]
    cap = cfg["cap"]
    return keys[:cap], skipped, keys[cap:]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("tickets")
    ap.add_argument("--config")
    a = ap.parse_args(argv)
    cfg = {}
    if a.config:
        with open(a.config) as f:
            cfg = yaml.safe_load(f) or {}
    with open(a.tickets) as f:
        start, skipped, waiting = plan(json.load(f), cfg)
    for k, r in skipped:
        print(f"skip {k}: {r}")
    for k in start:
        print(f"start {k}")
    cap = cfg.get("cap", DEFAULTS["cap"])
    for k in waiting:
        print(f"wait {k}: over the cap of {cap}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
