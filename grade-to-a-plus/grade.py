#!/usr/bin/env python3
"""Turn a score sheet and two graders' files into one grade and one next fix.

    python3 grade.py sheet.json grader_one.json grader_two.json [--third third.json] [--target A+]

Exit 0 the target is met, 1 it is not (or a third read is needed), 2 the files are wrong.
"""
import argparse
import json
import sys

LETTERS = ["F", "D", "C", "B", "A", "A+"]  # the index is the score


class Problem(Exception):
    pass


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as error:
        raise Problem(f"{path}: {error}")
    if not isinstance(data, dict):
        raise Problem(f"{path}: expected a JSON object")
    return data


def check_sheet(sheet):
    rows = sheet.get("rows")
    if not sheet.get("builder") or not isinstance(rows, list) or not rows:
        raise Problem("the sheet needs a builder and at least one row")
    ids = set()
    for row in rows:
        missing = [k for k in ("id", "bad", "baseline", "great") if not str(row.get(k, "")).strip()]
        if missing:
            raise Problem(f"row {row.get('id', '?')}: missing {', '.join(missing)}")
        weight = row.get("weight", 1)
        if not isinstance(weight, (int, float)) or weight <= 0:
            raise Problem(f"row {row['id']}: weight must be above 0")
        if row["id"] in ids:
            raise Problem(f"row {row['id']} is listed twice")
        ids.add(row["id"])
    return rows


def read_grades(data, ids):
    """{row id: score}. A grade with nothing written under 'seen' is left out, so it counts as unknown."""
    out = {}
    for row_id, entry in data.get("grades", {}).items():
        if row_id not in ids:
            raise Problem(f"{data.get('grader')}: unknown row {row_id}")
        if entry.get("grade") not in LETTERS:
            raise Problem(f"{data.get('grader')}, {row_id}: grade must be one of {' '.join(LETTERS)}")
        if str(entry.get("seen", "")).strip():
            out[row_id] = LETTERS.index(entry["grade"])
    return out


def grade(sheet, first, second, third=None):
    rows = check_sheet(sheet)
    ids = {r["id"] for r in rows}
    graders = [first, second] + ([third] if third else [])
    names = [str(g.get("grader", "")).strip().lower() for g in graders]
    if not all(names) or len(set(names)) != len(names):
        raise Problem("each grader file needs its own grader name")
    if str(sheet["builder"]).strip().lower() in names:
        raise Problem("the builder cannot grade their own work")
    a, b = read_grades(first, ids), read_grades(second, ids)
    c = read_grades(third, ids) if third else {}
    result = []
    for row in rows:
        one, two = a.get(row["id"], 0), b.get(row["id"], 0)  # unknown is F, never a pass
        score, split = min(one, two), abs(one - two) >= 2
        if split and row["id"] in c:
            score, split = c[row["id"]], False
        result.append({"id": row["id"], "weight": row.get("weight", 1), "score": score, "split": split,
                       "great": row["great"]})
    return result


def overall(result):
    """Weighted average, rounded down, and never more than one letter above the worst row."""
    average = sum(r["score"] * r["weight"] for r in result) / sum(r["weight"] for r in result)
    return min(int(average), min(r["score"] for r in result) + 1)


def next_fix(result):
    """The row where weight times distance from A+ is largest; the first listed wins a tie."""
    top = len(LETTERS) - 1
    worst = max(result, key=lambda r: r["weight"] * (top - r["score"]))
    return worst if worst["score"] < top else None


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("sheet")
    ap.add_argument("grader_one")
    ap.add_argument("grader_two")
    ap.add_argument("--third", help="a third grader's file, used only where the first two are far apart")
    ap.add_argument("--target", choices=LETTERS, default="A+")
    args = ap.parse_args(argv)
    try:
        result = grade(load(args.sheet), load(args.grader_one), load(args.grader_two),
                       load(args.third) if args.third else None)
    except (Problem, AttributeError, TypeError, KeyError) as error:
        print(f"grade: {error}", file=sys.stderr)
        return 2
    for r in result:
        note = "  graders two or more letters apart" if r["split"] else ""
        print(f"{LETTERS[r['score']]:<3}{r['id']}{note}")
    split = [r["id"] for r in result if r["split"]]
    if split:
        print(f"no overall grade: get a third read on {', '.join(split)}")
        return 1
    total = overall(result)
    print(f"overall: {LETTERS[total]} (target {args.target})")
    fix = next_fix(result)
    if fix:
        print(f"next fix: {fix['id']}. Great looks like: {fix['great']}")
    return 0 if total >= LETTERS.index(args.target) else 1


if __name__ == "__main__":
    sys.exit(main())
