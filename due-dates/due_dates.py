#!/usr/bin/env python3
"""A calendar of obligations and renewals that warns by owner.

    python3 due_dates.py dates.yaml                 # what needs attention, grouped by owner
    python3 due_dates.py dates.yaml --owner sam --today 2026-03-01

Each entry under `items`:
  what          the obligation, in a few words
  owner         who has to act
  due           first due date, YYYY-MM-DD
  repeat        monthly, quarterly or annual (leave out for a one-off)
  notice_days   for a renewal you might cancel: you must act this many days before the due date
  lead_days     how many days ahead to start warning (default 30)
  done_through  every due date up to and including this one is finished
  proof         needed with done_through: an http link, or a file that exists (from the config's folder)

The file is only read, never changed. Exit 0: nothing needs attention. 1: something does. 2: bad file.
"""
import argparse
import calendar
import datetime as dt
import json
import os
import sys

import yaml

STEP = {"monthly": 1, "quarterly": 3, "annual": 12}
KEYS = {"what", "owner", "due", "repeat", "notice_days", "lead_days", "done_through", "proof"}


def add_months(day, n):
    year, month = divmod(day.month - 1 + n, 12)
    year, month = day.year + year, month + 1
    return dt.date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def load(path):
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    items = doc.get("items") if isinstance(doc, dict) else None
    if not isinstance(items, list) or not items:
        raise ValueError("the file needs an `items` list")
    for n, item in enumerate(items, 1):
        name = item.get("what") if isinstance(item, dict) else None
        if not name:
            raise ValueError(f"item {n}: needs `what`")
        unknown = sorted(set(item) - KEYS)
        if unknown:
            raise ValueError(f"{name}: unknown key(s): {', '.join(map(str, unknown))}")
        if type(item.get("due")) is not dt.date:
            raise ValueError(f"{name}: `due` must be a date, YYYY-MM-DD")
        if "done_through" in item and type(item["done_through"]) is not dt.date:
            raise ValueError(f"{name}: `done_through` must be a date, YYYY-MM-DD")
        if item.get("repeat") not in (None, *STEP):
            raise ValueError(f"{name}: `repeat` is {', '.join(STEP)}")
        for key in ("notice_days", "lead_days"):
            if type(item.get(key, 0)) is not int or item.get(key, 0) < 0:
                raise ValueError(f"{name}: `{key}` must be a whole number, 0 or more")
    return items


def has_proof(item, root):
    ref = str(item.get("proof") or "").strip()
    return bool(ref) and (ref.startswith(("http://", "https://")) or os.path.isfile(os.path.join(root, ref)))


def open_dates(item, done, today, horizon):
    """Due dates not yet finished, oldest first, up to the warning horizon."""
    out, k = [], 0
    while True:
        day = add_months(item["due"], STEP.get(item.get("repeat"), 0) * k)  # from the first date, so the 31st stays
        if day - dt.timedelta(days=item.get("notice_days", 0)) > horizon:
            return out
        if done is None or day > done:
            out.append(day)
        if not item.get("repeat"):
            return out
        k += 1


def check(items, today, root):
    """One finding per item that needs attention, most urgent first."""
    found = []
    for item in items:
        done, note = item.get("done_through"), ""
        if done and not has_proof(item, root):
            done, note = None, "marked done without proof"
        notice, lead = item.get("notice_days", 0), item.get("lead_days", 30)
        days = open_dates(item, done, today, today + dt.timedelta(days=lead))
        if not days:
            continue
        due = days[0]
        act_by = due - dt.timedelta(days=notice)
        left = (act_by - today).days
        missed = sum(1 for d in days if d - dt.timedelta(days=notice) < today)
        found.append({"owner": str(item.get("owner") or "NO OWNER"), "what": item["what"], "due": due.isoformat(),
                      "act_by": act_by.isoformat(), "days_left": left,
                      "status": "OVERDUE" if left < 0 else "DUE", "missed": missed, "note": note})
    return sorted(found, key=lambda x: (x["owner"], x["days_left"]))


def line(x):
    n = x["days_left"]
    when = f"{-n} day(s) late" if n < 0 else "today" if n == 0 else f"in {n} day(s)"
    text = f"  {x['status']:<8}{x['what']}: act by {x['act_by']} ({when})"
    if x["act_by"] != x["due"]:
        text += f", renews {x['due']}"
    if x["missed"] > 1:
        text += f", {x['missed']} dates missed"
    return text + (f" [{x['note']}]" if x["note"] else "")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("file")
    ap.add_argument("--owner")
    ap.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today())
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    try:
        items = load(a.file)
        found = check(items, a.today, os.path.dirname(os.path.abspath(a.file)))
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"due dates: {exc}", file=sys.stderr)
        return 2
    if a.owner:
        found = [x for x in found if x["owner"] == a.owner]
    if a.json:
        print(json.dumps(found, indent=2))
    else:
        owner = None
        for x in found:
            if x["owner"] != owner:
                owner = x["owner"]
                print(owner)
            print(line(x))
        print(f"{len(found)} of {len(items)} item(s) need attention on {a.today}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
