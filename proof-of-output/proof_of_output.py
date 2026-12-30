#!/usr/bin/env python3
"""Check that each scheduled job really made something: a file that exists, is fresh, and is not empty filler.

    python3 proof_of_output.py jobs.yaml

The config lists one entry per job under `jobs`:
  path           file or glob (** works); relative paths start at the config file's folder
  max_age_hours  the newest match must have been written within this many hours
  min_bytes      smallest size that counts (default 1)
  reject         extra regular expressions; a file that matches one is a placeholder
  placeholders   false turns off the built-in placeholder checks

Only the newest matching file is judged. Exit 0: every job passed. 1: at least one failed. 2: bad config.
"""
import argparse
import csv
import datetime as dt
import glob
import json
import math
import os
import re
import sys
import time

import yaml

KEYS = {"min_rows", "required_columns", "path", "max_age_hours", "min_bytes", "reject", "placeholders"}
# The whole file is one of these words.
ONLY_FILLER = re.compile(r"(todo|tbd|placeholder|coming soon|n/?a|none|null|undefined|test)[.!:]*", re.I)
# These count anywhere in the file.
FILLER = (("lorem ipsum", re.compile(r"lorem ipsum", re.I)),
          ("unfilled template field", re.compile(r"\{\{\s*[A-Za-z_][\w.]*\s*\}\}")))
READ_LIMIT = 1_000_000


def load(path):
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    jobs = doc.get("jobs") if isinstance(doc, dict) else None
    if not isinstance(jobs, dict) or not jobs:
        raise ValueError("the config needs a `jobs` map with at least one job")
    for name, job in jobs.items():
        if not isinstance(job, dict):
            raise ValueError(f"{name}: must be a map of settings")
        unknown = sorted(set(job) - KEYS)
        if unknown:
            raise ValueError(f"{name}: unknown key(s): {', '.join(map(str, unknown))}")
        if not isinstance(job.get("path"), str) or not job["path"]:
            raise ValueError(f"{name}: needs a `path`")
        age = job.get("max_age_hours")
        if isinstance(age, bool) or not isinstance(age, (int, float)) or not math.isfinite(age) or age <= 0:
            raise ValueError(f"{name}: needs `max_age_hours` above 0")
        if type(job.get("placeholders", True)) is not bool:
            raise ValueError(f"{name}: placeholders must be a boolean")
        if type(job.get("min_bytes", 1)) is not int or job.get("min_bytes", 1) < 1:
            raise ValueError(f"{name}: `min_bytes` must be a whole number")
        if type(job.get("min_rows", 1)) is not int or job.get("min_rows", 1) < 1:
            raise ValueError(f"{name}: min_rows must be a positive integer")
        required = job.get("required_columns", [])
        if not isinstance(required, list) or any(not isinstance(v, str) or not v.strip() for v in required):
            raise ValueError(f"{name}: required_columns must be a list of column names")
        reject = job.get("reject", [])
        if not isinstance(reject, list):
            raise ValueError(f"{name}: `reject` must be a list")
        for pattern in reject:
            try:
                re.compile(pattern)
            except (re.error, TypeError) as exc:
                raise ValueError(f"{name}: bad `reject` pattern {pattern!r}: {exc}") from exc
    return jobs


def table_problem(path, job):
    delimiter = "\t" if path.lower().endswith(".tsv") else ","
    try:
        with open(path, encoding="utf-8-sig", newline="") as stream:
            rows = csv.reader(stream, delimiter=delimiter, strict=True)
            header = [v.strip() for v in next(rows, [])]
            if not header or len(set(header)) != len(header) or any(not v or "\0" in v for v in header):
                return "broken", "invalid or duplicate column names"
            if set(job.get("required_columns", [])) - set(header):
                return "broken", "missing required columns"
            count = 0
            for row in rows:
                if not row:
                    continue
                if len(row) != len(header) or any("\0" in v for v in row):
                    return "broken", f"invalid record at line {rows.line_num}"
                if any(v.strip() for v in row):
                    count += 1
            if not count:
                return "empty", "a header line and no rows"
            if count < job.get("min_rows", 1):
                return "empty", f"only {count} usable rows"
    except (UnicodeError, csv.Error):
        return "broken", "invalid delimited text"


def content_problem(path, job):
    """(status, reason) when the file's content is not real output, else None."""
    size = os.path.getsize(path)
    least = max(job.get("min_bytes", 1), 1)
    if size < least:
        return "empty", f"{size} bytes, needs {least}"
    if path.lower().endswith((".csv", ".tsv")):
        problem = table_problem(path, job)
        if problem:
            return problem
    elif "required_columns" in job or "min_rows" in job:
        return "broken", "table checks require CSV or TSV"
    with open(path, "rb") as f:
        raw = f.read(READ_LIMIT)
    if b"\0" in raw:  # binary file: size and age are all we can judge
        return None
    text = raw.decode("utf-8", errors="replace").lstrip("\ufeff").strip()
    if not text:
        return "empty", "only blank space"
    lower = path.lower()
    if lower.endswith(".json") and size <= READ_LIMIT:
        try:
            data = json.loads(text)
        except ValueError:
            return "broken", "not valid JSON"
        if data in (None, "", [], {}):
            return "empty", "JSON with nothing in it"
    if job.get("placeholders", True):
        if ONLY_FILLER.fullmatch(text):
            return "placeholder", f"the whole file is {text!r}"
        for label, pattern in FILLER:
            if pattern.search(text):
                return "placeholder", label
    for pattern in job.get("reject", []):
        if re.search(pattern, text):
            return "placeholder", f"matches {pattern!r}"
    return None


def check_job(job, base, now):
    """(status, detail) for one job. status is ok, missing, stale, empty, placeholder or broken."""
    pattern = os.path.expanduser(job["path"])
    if not os.path.isabs(pattern):
        pattern = os.path.join(glob.escape(base), pattern)
    files = [p for p in glob.glob(pattern, recursive=True) if os.path.isfile(p)]
    if not files:
        return "missing", f"nothing matches {job['path']}"
    try:
        newest = max(files, key=os.path.getmtime)
        written = os.path.getmtime(newest)
        shown = os.path.relpath(newest, base)
        if written > now + 60:
            return "broken", f"{shown}: future timestamp"
        if now - written > job["max_age_hours"] * 3600:
            when = dt.datetime.fromtimestamp(written).strftime("%Y-%m-%d %H:%M")
            return "stale", f"{shown}: last written {when}, limit {job['max_age_hours']:g} hours"
        problem = content_problem(newest, job)
    except OSError as exc:
        return "broken", f"cannot read: {exc.strerror}"
    if problem:
        return problem[0], f"{shown}: {problem[1]}"
    return "ok", shown


def main(argv=None):
    ap = argparse.ArgumentParser(description="Check that each job made real output.")
    ap.add_argument("config")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    try:
        jobs = load(args.config)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"proof-of-output: cannot use {args.config}: {exc}", file=sys.stderr)
        return 2
    base = os.path.dirname(os.path.abspath(args.config))
    now = time.time()
    rows = [(name, *check_job(job, base, now)) for name, job in jobs.items()]
    failed = sum(status != "ok" for _, status, _ in rows)
    if args.json:
        print(json.dumps([{"job": n, "status": s, "detail": d} for n, s, d in rows], indent=2))
    else:
        for name, status, detail in rows:
            print(f"{status:<12} {name}: {detail}")
        print(f"{len(rows) - failed} of {len(rows)} jobs passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
