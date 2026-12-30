#!/usr/bin/env python3
"""A read-only one-page HTML board: scheduled jobs, waiting decisions, dates due and spend.

    python3 board.py sample --out board.html

The folder holds up to four files; see the files in sample/. Times are ISO 8601, read as UTC if they have no offset.
  jobs.json       [{"name", "last_run", "every_hours", "result": "ok" or "failed"}]
  decisions.json  [{"question", "since"}]
  dates.json      [{"what", "date"}]
  spend.json      {"as_of", "currency", "budget", "items": [{"name", "amount"}]}
A missing or unreadable file or field shows as UNKNOWN, never as fine. Old data shows as STALE.
The input files are never changed. The page has no scripts, links or outside files.
Exit 0: all known and nothing needs you. 1: something does. 2: the page could not be written.
"""
import argparse
import datetime as dt
import html
import json
import math
import os
import sys

SOON_DAYS = 30
SPEND_STALE_DAYS = 35
FILES = ["jobs.json", "decisions.json", "dates.json", "spend.json"]
CSS = """body{font:15px/1.4 system-ui,sans-serif;max-width:50rem;margin:2rem auto;padding:0 1rem}
table{border-collapse:collapse;width:100%}td{border-top:1px solid #ccc;padding:.35rem .5rem;vertical-align:top;
overflow-wrap:anywhere}td:first-child{width:8rem;font-weight:600}
.bad{background:#fde2e1;color:#7a0c0c}.warn{background:#fff1c2;color:#5c4300}.ok{background:#e3f3e3;color:#14501b}"""
TONE = {"OK": "ok", "LATER": "ok", "FAILED": "bad", "OVERDUE": "bad", "OVER": "bad"}


def when(value):
    """An aware datetime, or None if it is missing or not ISO 8601."""
    try:
        t = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        return None
    return t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)


def number(value):
    ok = isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
    return value if ok else None


def text(value):
    return value.strip() if isinstance(value, str) and value.strip() else "(not given)"


def job_row(job, now):
    name, last, every = text(job.get("name")), when(job.get("last_run")), number(job.get("every_hours"))
    result = job.get("result")
    if result == "failed":
        state = "FAILED"
    elif last is None or last > now or every is None or every <= 0:
        state = "UNKNOWN"
    elif (now - last).total_seconds() > every * 3600:
        state = "STALE"
    else:
        state = "OK" if result == "ok" else "UNKNOWN"
    ran = f"last run {last:%Y-%m-%d %H:%M %Z}" if last else "last run unknown"
    expected = f"expected every {every:g} h" if every and every > 0 else "no schedule given"
    return state, f"{name}: {ran}, {expected}"


def decision_row(item, now):
    since = when(item.get("since"))
    age = f"waiting {(now - since).days} day(s)" if since and since <= now else "waiting an unknown time"
    return "WAITING", f"{text(item.get('question'))} ({age})"


def date_row(item, now):
    due = when(item.get("date"))
    what = text(item.get("what"))
    if due is None:
        return "UNKNOWN", f"{what}: no readable date"
    days = (due.date() - now.date()).days
    state = "OVERDUE" if days < 0 else "DUE" if days <= SOON_DAYS else "LATER"
    return state, f"{what}: {due:%Y-%m-%d}"


def spend_rows(data, now):
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise ValueError("needs an object with an `items` list")
    unit = data.get("currency") if isinstance(data.get("currency"), str) else ""
    money = lambda n: f"{n:,.2f} {unit}".strip()
    total, unknown, rows = 0, 0, []
    for item in data["items"]:
        item = item if isinstance(item, dict) else {}
        amount = number(item.get("amount"))
        if amount is None:
            unknown += 1
            rows.append(("UNKNOWN", f"{text(item.get('name'))}: amount unknown"))
        else:
            total += amount
            rows.append(("", f"{text(item.get('name'))}: {money(amount)}"))
    as_of, budget = when(data.get("as_of")), number(data.get("budget"))
    line = f"Total {'at least ' if unknown else ''}{money(total)}"
    line += f" of {money(budget)} budget" if budget is not None else ", budget unknown"
    line += f", as of {as_of:%Y-%m-%d}" if as_of else ", date unknown"
    if budget is not None and total > budget:
        state = "OVER"
    elif as_of is None or as_of > now or budget is None or unknown or not data["items"]:
        state = "UNKNOWN"
    elif (now - as_of).days > SPEND_STALE_DAYS:
        state = "STALE"
    else:
        state = "OK"
    return [(state, line)] + rows


def section(folder, filename, now):
    """Rows of (state, text) for one input file. Any problem becomes an UNKNOWN row."""
    try:
        with open(os.path.join(folder, filename), encoding="utf-8") as f:
            data = json.load(f)
        if filename == "spend.json":
            return spend_rows(data, now)
        if not isinstance(data, list) or not all(isinstance(x, dict) for x in data):
            raise ValueError("needs a list of objects")
        make = {"jobs.json": job_row, "decisions.json": decision_row, "dates.json": date_row}[filename]
        rows = [make(x, now) for x in data]
        if filename == "dates.json":
            rows.sort(key=lambda r: ["UNKNOWN", "OVERDUE", "DUE", "LATER"].index(r[0]))
        elif filename == "jobs.json":
            rows.sort(key=lambda r: ["FAILED", "STALE", "UNKNOWN", "OK"].index(r[0]))
        return rows or [("", "None listed")]
    except FileNotFoundError:
        return [("UNKNOWN", f"{filename} is missing")]
    except (OSError, ValueError, OverflowError, RecursionError, TypeError) as e:
        return [("UNKNOWN", f"{filename} could not be read: {e}")]


def esc(value):
    return html.escape(value.encode("utf-8", "replace").decode("utf-8"))


def build(folder, now):
    """(page, number of rows that need the owner)."""
    titles = ["Jobs", "Waiting on you", "Dates", "Spend"]
    sections = [(title, section(folder, name, now)) for title, name in zip(titles, FILES)]
    need = sum(state not in ("", "OK", "LATER") for _, rows in sections for state, _ in rows)
    out = ['<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
           '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
           '<meta name="viewport" content="width=device-width,initial-scale=1">',
           f"<title>Owner board</title><style>{CSS}</style></head><body><h1>Owner board</h1>",
           f"<p>Built {now:%Y-%m-%d %H:%M %Z}. This page does not update itself. {need} item(s) need a look.</p>"]
    for title, rows in sections:
        out.append(f"<h2>{title}</h2><table>")
        for state, line in rows:
            tone = TONE.get(state, "warn") if state else ""
            out.append(f'<tr><td class="{tone}">{state}</td><td>{esc(line)}</td></tr>')
        out.append("</table>")
    out.append("</body></html>\n")
    return "\n".join(out), need


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("folder")
    ap.add_argument("--out", default="board.html")
    ap.add_argument("--now", help="pretend it is this time")
    a = ap.parse_args(argv)
    now = when(a.now) if a.now else dt.datetime.now(dt.timezone.utc)
    try:
        if now is None:
            raise ValueError(f"--now is not an ISO 8601 time: {a.now}")
        if not os.path.isdir(a.folder):
            raise ValueError(f"not a folder: {a.folder}")
        inputs = {os.path.realpath(os.path.join(a.folder, f)) for f in FILES}
        if os.path.realpath(a.out) in inputs:
            raise ValueError("--out is one of the input files")
        page, need = build(a.folder, now.astimezone(dt.timezone.utc))
        with os.fdopen(os.open(a.out, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w", encoding="utf-8") as f:
            f.write(page)
    except (OSError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    print(f"wrote {a.out}: {need} item(s) need a look")
    return 1 if need else 0


if __name__ == "__main__":
    sys.exit(main())
