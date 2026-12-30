#!/usr/bin/env python3
"""A go or no-go sheet from a checklist, where unknown means no.

    python3 release_check.py new checklist.yaml 2.4.0 sheet.yaml     # a blank sheet, everything unknown
    python3 release_check.py check checklist.yaml sheet.yaml --commit "$(git rev-parse HEAD)"

Checklist: `items`, each with `id`, `what`, and optionally
  proof_is_file: true    the proof must be a file that exists (from the sheet's folder)
  max_age_days: 3        a pass needs a `checked` date no older than this
  may_skip: true         `status: skip` is allowed, with a `reason`
Sheet: `version`, `commit`, `decided_by`, and `items`: {id: {status, proof, checked, reason}}.

GO needs every item on the checklist to pass with proof (or be a permitted skip).
Anything missing, misspelled or unreadable is NO-GO. Exit 0: GO. 1: NO-GO. 2: a file can't be used.
"""
import argparse
import datetime as dt
import os
import sys

import yaml

HEADER = ("version", "commit", "decided_by")
ITEM_KEYS = {"id", "what", "proof_is_file", "max_age_days", "may_skip"}


class UniqueLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        self.flatten_mapping(node)
        seen = set()
        for key, _ in node.value:
            name = self.construct_object(key, deep=deep)
            if not isinstance(name, str) or name in seen:
                raise ValueError(f"invalid or duplicate key at line {key.start_mark.line + 1}")
            seen.add(name)
        return super().construct_mapping(node, deep=deep)


def read(path):
    with open(path, encoding="utf-8") as f:
        return yaml.load(f, Loader=UniqueLoader)


def load_checklist(path):
    doc = read(path)
    items = doc.get("items") if isinstance(doc, dict) else None
    if not isinstance(items, list) or not items:
        raise ValueError("the checklist needs an `items` list")
    seen = set()
    for item in items:
        if not isinstance(item, dict) or not item.get("id") or not item.get("what"):
            raise ValueError("each checklist item needs `id` and `what`")
        unknown = sorted(set(item) - ITEM_KEYS)
        if unknown:
            raise ValueError(f"{item['id']}: unknown key(s): {', '.join(map(str, unknown))}")
        if item["id"] in seen:
            raise ValueError(f"{item['id']}: listed twice")
        if type(item.get("max_age_days", 0)) is not int:
            raise ValueError(f"{item['id']}: `max_age_days` must be a whole number")
        for flag in ("may_skip", "proof_is_file"):
            if flag in item and type(item[flag]) is not bool:
                raise ValueError(f"{flag} must be true or false")
        seen.add(item["id"])
    return items


def blockers(checklist, sheet, root, today, commit=None):
    """Every reason this is not a GO."""
    out = [f"{k} is not filled in" for k in HEADER if not str(sheet.get(k) or "").strip()]
    written = str(sheet.get("commit") or "").strip()
    if commit and written and not (len(written) >= 7 and commit.startswith(written)):
        out.append(f"the sheet is for commit {written}, not {commit[:12]}")
    answers = sheet.get("items")
    answers = answers if isinstance(answers, dict) else {}
    out += [f"{k}: not on the checklist" for k in answers if k not in {i["id"] for i in checklist}]
    for item in checklist:
        key = item["id"]
        a = answers.get(key)
        a = a if isinstance(a, dict) else {}
        status, proof = a.get("status"), str(a.get("proof") or "").strip()
        if status == "skip":
            if not item.get("may_skip"):
                out.append(f"{key}: may not be skipped")
            elif not str(a.get("reason") or "").strip():
                out.append(f"{key}: skipped with no reason")
        elif status != "pass":
            out.append(f"{key}: {status or 'unknown'} ({item['what']})")
        elif not proof:
            out.append(f"{key}: pass with no proof")
        elif item.get("proof_is_file") and not os.path.isfile(os.path.join(root, proof)):
            out.append(f"{key}: proof file not found: {proof}")
        elif "max_age_days" in item:
            day = a.get("checked")
            if type(day) is not dt.date or day > today:
                out.append(f"{key}: needs a `checked` date, today or earlier")
            elif (today - day).days > item["max_age_days"]:
                out.append(f"{key}: checked {(today - day).days} days ago, limit {item['max_age_days']}")
    return out


def blank(checklist, version):
    return {"version": version, "commit": "", "decided_by": "",
            "items": {i["id"]: {"status": "unknown", "proof": "", **({"checked": ""} if "max_age_days" in i else {})}
                      for i in checklist}}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="action", required=True)
    new = sub.add_parser("new")
    for name in ("checklist", "version", "sheet"):
        new.add_argument(name)
    chk = sub.add_parser("check")
    chk.add_argument("checklist")
    chk.add_argument("sheet")
    chk.add_argument("--commit", help="the commit about to ship; the sheet must name it")
    chk.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today())
    a = ap.parse_args(argv)
    try:
        checklist = load_checklist(a.checklist)
        if a.action == "new":
            with open(a.sheet, "x", encoding="utf-8") as f:  # never writes over a filled sheet
                yaml.safe_dump(blank(checklist, a.version), f, sort_keys=False)
            print(f"wrote {a.sheet}: {len(checklist)} item(s), all unknown")
            return 0
        sheet = read(a.sheet)
        if not isinstance(sheet, dict):
            raise ValueError(f"{a.sheet} is not a sheet")
        found = blockers(checklist, sheet, os.path.dirname(os.path.abspath(a.sheet)), a.today, a.commit)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"release check: {exc}", file=sys.stderr)
        return 2
    for reason in found:
        print(f"  {reason}")
    print(f"NO-GO {sheet.get('version')}: {len(found)} blocker(s)" if found else f"GO {sheet.get('version')}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
