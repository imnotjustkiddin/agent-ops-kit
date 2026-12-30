"""Work out each contact's next touch date, counting only the days you send on.

    python3 follow_up.py contacts.csv [--config timing.json] [--today 2026-03-02]

contacts.csv needs name, last_touch (YYYY-MM-DD) and touches (how many went unanswered so far).
Prints a CSV with next_touch and status. Exit 0 when it ran, 2 on bad input.
"""
import argparse
import csv
import datetime as dt
import json
import sys

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
DEFAULTS = {"gaps": [3, 5, 10], "skip_weekdays": ["sat", "sun"], "skip_dates": []}


def load_config(path=None):
    cfg = dict(DEFAULTS)
    if path:
        with open(path, encoding="utf-8") as f:
            user = json.load(f)
        unknown = sorted(set(user) - set(DEFAULTS))
        if unknown:
            raise ValueError("unknown config key(s): " + ", ".join(unknown))  # a typo must not drop a skip list
        cfg.update(user)
    weekdays = {d.lower() for d in cfg["skip_weekdays"]}
    if weekdays - set(DAYS):
        raise ValueError("skip_weekdays takes: " + " ".join(DAYS))
    if len(weekdays) == 7:
        raise ValueError("every weekday is skipped")
    if not cfg["gaps"] or any(type(g) is not int or g < 1 for g in cfg["gaps"]):
        raise ValueError("gaps must be whole numbers of 1 or more")
    skip_dates = set()
    for item in cfg["skip_dates"]:  # one date, or "start..end"
        start, _, end = item.partition("..")
        day, last = dt.date.fromisoformat(start), dt.date.fromisoformat(end or start)
        if last < day:
            raise ValueError("skip range runs backwards: " + item)
        while day <= last:
            skip_dates.add(day)
            day += dt.timedelta(days=1)
    return {"gaps": cfg["gaps"], "skip_weekdays": {DAYS.index(d) for d in weekdays}, "skip_dates": skip_dates}


def open_day(day, cfg):
    return day.weekday() not in cfg["skip_weekdays"] and day not in cfg["skip_dates"]


def next_touch(last, touches, cfg):
    """The date of the next touch, or None when the sequence is used up."""
    if touches < 1:
        raise ValueError("touches must be 1 or more")
    if touches > len(cfg["gaps"]):
        return None
    day, left = last, cfg["gaps"][touches - 1]
    while left:
        day += dt.timedelta(days=1)
        left -= open_day(day, cfg)
    return day


def plan(row, today, cfg):
    day = next_touch(dt.date.fromisoformat(row["last_touch"].strip()), int(row["touches"]), cfg)
    if day is None:
        return "", "stop"
    if day > today:
        return day.isoformat(), "wait"
    if not open_day(today, cfg):
        while not open_day(today, cfg):
            today += dt.timedelta(days=1)
        return today.isoformat(), "wait"
    return day.isoformat(), "due" if day == today else "overdue"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("contacts")
    ap.add_argument("--config")
    ap.add_argument("--today", default=dt.date.today().isoformat())
    a = ap.parse_args(argv)
    try:
        cfg, today = load_config(a.config), dt.date.fromisoformat(a.today)
        with open(a.contacts, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = {"name", "last_touch", "touches"} - set(reader.fieldnames or [])
            if missing:
                raise ValueError("missing column(s): " + ", ".join(sorted(missing)))
            out = []
            for n, row in enumerate(reader, 2):
                try:
                    row["next_touch"], row["status"] = plan(row, today, cfg)
                except (ValueError, TypeError, AttributeError) as e:
                    raise ValueError(f"line {n}: {e}") from e
                out.append(row)
            fields = [*reader.fieldnames, "next_touch", "status"]
    except (ValueError, TypeError, AttributeError, OSError, csv.Error) as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 2
    w = csv.DictWriter(sys.stdout, fields, extrasaction="ignore", lineterminator="\n")
    w.writeheader()
    w.writerows(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
