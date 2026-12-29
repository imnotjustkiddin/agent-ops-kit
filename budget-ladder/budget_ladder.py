"""Budget ladder: pick the cheapest option that meets the bar, and the budget with the most room.

    python3 budget_ladder.py pick-model --config ladder.example.yaml --need lookup
    python3 budget_ladder.py pick-model --config ladder.example.yaml --need bulk-check --unavailable local-model
    python3 budget_ladder.py pick-budget --config ladder.example.yaml --usage sample_usage.json --week-elapsed 0.5

pick-model: the config lists rungs from cheapest to dearest, and names the lowest rung each kind of work needs.
A job takes that rung, or the next one up that is available. It never drops below what the job needs.

pick-budget: a budget is a weekly allowance, for example one per project. Its room is the pace line (share of the
week gone, plus a margin) minus the share it has used. A budget over its pace line is skipped, and so is one with no
usage reading. If none is left, nothing starts (exit 1). The usage file is {"budget-a": 0.40, ...}, share of the
week used.
"""
import argparse
import json
import sys

import yaml


def pick_model(ladder, need, needs=None, unavailable=()):
    """ladder: rung names, cheapest first. need: a kind of work from `needs`, or a rung name. None: no rung left."""
    rung = (needs or {}).get(need, need)
    if rung not in ladder:
        raise ValueError(f"unknown need '{need}', known: {sorted(needs or {}) + list(ladder)}")
    for name in ladder[ladder.index(rung):]:
        if name not in unavailable:
            return name
    return None


def pace_line(week_elapsed, margin=0.10):
    return min(1.0, week_elapsed + margin)


def budget_room(used, week_elapsed, margin=0.10):
    return pace_line(week_elapsed, margin) - used


def pick_budget(budgets, usage, week_elapsed, margin=0.10):
    """The budget with the most room, or None. A budget with no reading is skipped: unknown is not the same as empty."""
    rooms = {s: budget_room(usage[s], week_elapsed, margin) for s in budgets if s in usage}
    ok = {s: r for s, r in rooms.items() if r > 0}
    return max(ok, key=ok.get) if ok else None


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["pick-budget", "pick-model"])
    ap.add_argument("--config", required=True)
    ap.add_argument("--need", help="pick-model: the kind of work, or a rung name")
    ap.add_argument("--unavailable", default="", help="pick-model: rungs to skip, comma separated")
    ap.add_argument("--usage", help="pick-budget: JSON file with the share of the week each budget has used")
    ap.add_argument("--week-elapsed", type=float, help="pick-budget: share of the week gone, 0 to 1")
    a = ap.parse_args(argv)
    with open(a.config) as f:
        cfg = yaml.safe_load(f)
    if a.cmd == "pick-model":
        if not a.need:
            ap.error("pick-model needs --need")
        skip = {s.strip() for s in a.unavailable.split(",") if s.strip()}
        try:
            rung = pick_model(cfg["ladder"], a.need, cfg.get("needs"), skip)
        except ValueError as exc:
            ap.error(str(exc))
        print(rung or "none: no available rung meets this need")
        return 0 if rung else 1
    if not a.usage or a.week_elapsed is None:
        ap.error("pick-budget needs --usage and --week-elapsed")
    if not 0 <= a.week_elapsed <= 1:
        ap.error("--week-elapsed is a share from 0 to 1")
    with open(a.usage) as f:
        usage = json.load(f)
    budget = pick_budget(cfg["budgets"], usage, a.week_elapsed, cfg.get("margin", 0.10))
    print(budget or "none: every budget is over its pace line or has no usage reading")
    return 0 if budget else 1


if __name__ == "__main__":
    sys.exit(main())
