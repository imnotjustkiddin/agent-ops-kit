#!/usr/bin/env python3
"""Raise an alarm when a living document is too old.

    python3 stale_docs.py docs.yaml
    python3 stale_docs.py docs.yaml --owner sam --today 2026-03-01

Each entry under `docs`:
  name           what the document is
  owner          who keeps it current
  max_age_days   how old its last change may be
  path           a file, from the config's folder
  date_from      line (default): the newest "Last reviewed: YYYY-MM-DD" line in the file
                 git: the date of the file's last commit
  updated        instead of path, for a page that lives elsewhere: its last change, YYYY-MM-DD

A file's write time is never used: a fresh checkout or a copy makes every file look new.
A date that can't be read is a failure, not a pass. Exit 0: all fresh. 1: at least one is not. 2: bad config.
"""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys

import yaml

KEYS = {"name", "owner", "max_age_days", "path", "date_from", "updated"}
REVIEWED = re.compile(r"^\W*last (?:reviewed|updated)\W*(\d{4}-\d{2}-\d{2})\b", re.I | re.M)


def load(path):
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    docs = doc.get("docs") if isinstance(doc, dict) else None
    if not isinstance(docs, list) or not docs:
        raise ValueError("the config needs a `docs` list")
    for n, d in enumerate(docs, 1):
        name = d.get("name") if isinstance(d, dict) else None
        if not name:
            raise ValueError(f"doc {n}: needs `name`")
        unknown = sorted(set(d) - KEYS)
        if unknown:
            raise ValueError(f"{name}: unknown key(s): {', '.join(map(str, unknown))}")
        if type(d.get("max_age_days")) is not int or d["max_age_days"] < 1:
            raise ValueError(f"{name}: needs `max_age_days`, 1 or more")
        if ("path" in d) == ("updated" in d):
            raise ValueError(f"{name}: needs `path` or `updated`, not both")
        if d.get("date_from", "line") not in ("line", "git"):
            raise ValueError(f"{name}: `date_from` is line or git")
    return docs


def last_change(doc, root):
    """(date, None) or (None, why it is unknown)."""
    if "updated" in doc:
        if type(doc["updated"]) is dt.date:
            return doc["updated"], None
        return None, "`updated` is not a date"
    path = os.path.join(root, doc["path"])
    if not os.path.isfile(path):
        return None, "file not found"
    if doc.get("date_from") == "git":
        r = subprocess.run(["git", "log", "-1", "--format=%cs", "--", os.path.basename(path)],
                           cwd=os.path.dirname(path), capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip():
            return None, "no commit found for it"
        return dt.date.fromisoformat(r.stdout.strip()), None
    with open(path, encoding="utf-8", errors="replace") as f:
        found = []
        fence = None
        for line in f:
            marker = re.match(r"^\s*(`{3,}|~{3,})", line)
            if marker:
                if fence is None:
                    fence = marker[1]
                elif marker[1].startswith(fence):
                    fence = None
            elif not fence and not line.startswith(("    ", "\t", ">")):
                found.extend(REVIEWED.findall(line))
    days = []
    for text in found:
        try:
            days.append(dt.date.fromisoformat(text))
        except ValueError:
            return None, f"not a real date: {text}"
    return (max(days), None) if days else (None, "no `Last reviewed: YYYY-MM-DD` line")


def check(docs, today, root):
    rows = []
    for d in docs:
        day, why = last_change(d, root)
        if day and day > today:
            day, why = None, f"dated in the future: {day}"
        age = (today - day).days if day else None
        status = "unknown" if day is None else "stale" if age > d["max_age_days"] else "fresh"
        rows.append({"name": d["name"], "owner": str(d.get("owner") or "NO OWNER"), "status": status,
                     "age_days": age, "max_age_days": d["max_age_days"], "why": why})
    return rows


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("config")
    ap.add_argument("--owner")
    ap.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today())
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    try:
        rows = check(load(a.config), a.today, os.path.dirname(os.path.abspath(a.config)))
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"stale docs: {exc}", file=sys.stderr)
        return 2
    if a.owner:
        rows = [r for r in rows if r["owner"] == a.owner]
    bad = [r for r in rows if r["status"] != "fresh"]
    if a.json:
        print(json.dumps(rows, indent=2))
    else:
        for r in rows:
            detail = r["why"] or f"{r['age_days']} days old, limit {r['max_age_days']}"
            print(f"{r['status']:<8}{r['name']} ({r['owner']}): {detail}")
        print(f"{len(rows) - len(bad)} of {len(rows)} document(s) fresh")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
