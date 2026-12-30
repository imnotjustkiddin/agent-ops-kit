"""A small voice bank: your own verbatim lines, searched by tag and brief, so drafts quote you or say nothing.

    python3 voice_bank.py search --tags habits,intro --brief "intro for a writing class" [--bank sample_bank.csv]

CSV columns: id, text, tags (semicolon separated), use (where it was used, may be empty).
Ranking is plain word overlap plus a tag bonus; a line never used before gets a small boost. A line that matches
neither a tag nor a word of the brief is never returned. No model call.
"""
import argparse
import csv
import sys
import unicodedata
from itertools import groupby


STOP = set("the and for you your with that this are was not but they have has about from who what when how".split())


def word_character(char):
    return char.isalpha() or char == "'" or unicodedata.category(char).startswith("M")


def words(s):
    text = unicodedata.normalize("NFC", s.casefold()).replace("’", "'")
    tokens = set()
    for is_word, group in groupby(text, key=word_character):
        if is_word:
            token = "".join(group)
            if any(char.isalpha() for char in token) and sum(
                char.isalpha() or char == "'" for char in token
            ) >= 3:
                tokens.add(token)
    return tokens - STOP


def load(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def search(rows, tags=(), brief="", limit=5):
    want_tags = {t.strip().lower() for t in tags if t.strip()}
    bw = words(brief)
    scored = []
    for r in rows:
        rt = {t.strip().lower() for t in (r.get("tags") or "").split(";") if t.strip()}
        if want_tags and not (want_tags & rt):
            continue
        score = len(bw & words(r["text"])) + 2 * len(want_tags & rt)
        if (want_tags or bw) and not score:
            continue  # no match: say nothing rather than offer an unrelated line
        if not (r.get("use") or "").strip():
            score += 1
        scored.append((score, r))
    scored.sort(key=lambda x: (-x[0], x[1]["id"]))
    return [r for _, r in scored[:limit]]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["search"])
    ap.add_argument("--bank", default="sample_bank.csv")
    ap.add_argument("--tags", default="")
    ap.add_argument("--brief", default="")
    ap.add_argument("--limit", type=int, default=5)
    a = ap.parse_args(argv)
    found = search(load(a.bank), a.tags.split(","), a.brief, a.limit)
    for r in found:
        print(f"{r['id']}: {r['text']}")
    if not found:
        print("no matching line: write it plainly, do not invent a quote")
    return 0 if found else 1


if __name__ == "__main__":
    sys.exit(main())
