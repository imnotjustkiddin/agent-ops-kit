"""Score each post against its creator's own normal, from a CSV you export. No scraping, no network.

    python3 outlier_score.py posts.csv [--min-score 3] [--min-posts 10] [--window 30]

Columns: creator, post, date (YYYY-MM-DD), and views, or likes and comments when views are hidden.
A platform column is optional. Score = this post / the median of the creator's other recent posts.
"""
import argparse
import csv
import datetime as dt
import statistics
import sys


def number(text):
    """"12,400", "12.4k" or "1.2M" to a float; blank or unreadable to None."""
    s = str(text or "").strip().replace(",", "").lower()
    mult = {"k": 1e3, "m": 1e6, "b": 1e9}.get(s[-1:], 1)
    try:
        return float(s[:-1] if mult != 1 else s) * mult
    except ValueError:
        return None


def measure(row):
    """(value, basis). Views when given, else likes plus comments. Never estimated."""
    views = number(row.get("views"))
    if views is not None and views > 0:
        return views, "views"
    parts = [number(row.get(k)) for k in ("likes", "comments")]
    total = sum(p for p in parts if p is not None)
    return (total, "likes+comments") if total > 0 else (None, "")


def score(rows, min_posts=10, window=30):
    """Each row plus score (or None), baseline, compared (how many posts) and basis. Highest score first."""
    out, groups = [], {}
    for n, row in enumerate(rows, 2):
        row = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        missing = [k for k in ("creator", "post", "date") if not row.get(k)]
        if missing:
            raise ValueError(f"line {n}: no {', '.join(missing)}")
        try:
            row["_date"] = dt.date.fromisoformat(row["date"])
        except ValueError:
            raise ValueError(f"line {n}: date must be YYYY-MM-DD, got {row['date']}") from None
        value, basis = measure(row)
        row.update(value=value, basis=basis, score=None, baseline=None, compared=0)
        out.append(row)
    latest = {(r.get("platform", ""), r["post"]): r for r in out}  # a repeated post: the last line wins
    for r in latest.values():
        if r["value"] is not None:  # views are never compared with likes, nor one platform with another
            key = (r.get("platform", "").lower(), r["creator"].lower().lstrip("@"), r["basis"])
            groups.setdefault(key, []).append(r)
    for items in groups.values():
        items.sort(key=lambda r: r["_date"], reverse=True)
        for r in items:
            others = [o["value"] for o in items if o is not r][:window]
            r["compared"] = len(others)
            if len(others) >= min_posts:
                r["baseline"] = statistics.median(others)
                r["score"] = round(r["value"] / r["baseline"], 2)
    return sorted(latest.values(), key=lambda r: (r["score"] is None, -(r["score"] or 0), r["creator"], r["post"]))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("csv")
    ap.add_argument("--min-score", type=float, help="only show posts at or above this score")
    ap.add_argument("--min-posts", type=int, default=10, help="other posts needed before a score (default 10)")
    ap.add_argument("--window", type=int, default=30, help="most recent other posts to compare with (default 30)")
    a = ap.parse_args(argv)
    if a.min_posts < 1 or a.window < a.min_posts:
        ap.error("--min-posts must be 1 or more and --window at least --min-posts")
    try:
        with open(a.csv, newline="", encoding="utf-8-sig") as f:
            rows = score(list(csv.DictReader(f)), a.min_posts, a.window)
    except (OSError, ValueError) as e:
        print(e, file=sys.stderr)
        return 2
    for r in rows:
        if r["score"] is None:
            if a.min_score is None:
                why = f"only {r['compared']} other posts" if r["value"] is not None else "no numbers"
                print(f"    -  {r['creator']}  {r['post']}  ({why})")
        elif a.min_score is None or r["score"] >= a.min_score:
            print(f"{r['score']:5.1f}x  {r['creator']}  {r['post']}  "
                  f"{r['value']:,.0f} {r['basis']}, normal {r['baseline']:,.0f} over {r['compared']} posts")
    return 0


if __name__ == "__main__":
    sys.exit(main())
