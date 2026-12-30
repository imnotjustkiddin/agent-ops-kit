"""Due dates for data requests, from a CSV. A reminder, not legal advice.

    python3 privacy_clock.py requests.csv [--rules rules.json] [--today 2026-03-02] [--warn 7]

requests.csv needs id, received (YYYY-MM-DD), law; optional extended (yes) and closed (a date).
Exit 0 nothing late, 1 something is late, 2 bad input.
"""
import argparse
import calendar
import csv
import datetime as dt
import json
import sys

# Check these against the law that applies to you.
RULES = {
    "gdpr": {"unit": "months", "first": 1, "extended": 3},
    "ccpa": {"unit": "days", "first": 45, "extended": 90},
}


def add_months(day, months):
    """Same day of a later month, or that month's last day when it has no such day."""
    year, month = divmod(day.month - 1 + months, 12)
    year, month = day.year + year, month + 1
    return dt.date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def due_date(received, law, extended, rules):
    rule = rules.get(law.strip().lower())
    if not rule:
        raise ValueError(f"no rule for law {law!r}")
    length = rule["extended" if extended else "first"]
    if rule["unit"] == "months":
        return add_months(received, length)
    if rule["unit"] == "days":
        return received + dt.timedelta(days=length)
    raise ValueError("unit must be days or months")


def assess(row, today, rules, warn):
    received = dt.date.fromisoformat(row["received"].strip())
    extended = (row.get("extended") or "").strip().lower()
    if extended not in ("", "yes", "no"):
        raise ValueError("extended must be yes, no or blank")
    due = due_date(received, row["law"], extended == "yes", rules)
    closed = (row.get("closed") or "").strip()
    end = dt.date.fromisoformat(closed) if closed else today
    left = (due - end).days
    if closed:
        state = "closed late" if left < 0 else "closed"
    else:
        state = "LATE" if left < 0 else "due soon" if left <= warn else "open"
    return {"id": row["id"], "law": row["law"], "due": due, "days_left": left, "state": state}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("requests")
    ap.add_argument("--rules")
    ap.add_argument("--today", default=dt.date.today().isoformat())
    ap.add_argument("--warn", type=int, default=7)
    a = ap.parse_args(argv)
    try:
        rules = dict(RULES)
        if a.rules:
            with open(a.rules, encoding="utf-8") as f:
                rules.update({k.lower(): v for k, v in json.load(f).items()})
        today = dt.date.fromisoformat(a.today)
        with open(a.requests, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = {"id", "received", "law"} - set(reader.fieldnames or [])
            if missing:
                raise ValueError("missing column(s): " + ", ".join(sorted(missing)))
            out = []
            for n, row in enumerate(reader, 2):
                try:
                    out.append(assess(row, today, rules, a.warn))
                except (ValueError, KeyError, TypeError, AttributeError) as e:
                    raise ValueError(f"line {n}: {e}") from e
    except (ValueError, TypeError, AttributeError, OSError, csv.Error) as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 2
    for r in sorted(out, key=lambda r: (r["state"].startswith("closed"), r["due"])):
        print(f"{r['state']:<12} {r['id']}  {r['law']}  due {r['due']}" +
              ("" if r["state"].startswith("closed") else f"  ({r['days_left']} days)"))
    late = sum(r["state"] == "LATE" for r in out)
    print(f"{len(out)} request(s), {late} late. Not legal advice.")
    return 1 if late else 0


if __name__ == "__main__":
    sys.exit(main())
