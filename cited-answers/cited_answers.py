#!/usr/bin/env python3
"""Answer a question with a line from a folder of pages, with page and line, or say it does not know.

    python3 cited_answers.py PAGES_FOLDER "what is the refund limit"

Word matching only. No model, no network. Exit 0 answered, 1 does not know, 2 could not run.
"""
import argparse
import re
import sys
from pathlib import Path

STOP = set("""a about am an and any are as at be been but by can could did do does for from get give had has have how
anything i if in is it its long many may me much my need of on or our out should so some someone something tell that the their them then there
they this to us was we were what when where which who why will with would you your""".split())


def stem(word):
    for end in ("ing", "ed", "es", "s"):
        if word.endswith(end) and len(word) - len(end) >= 3 and not word.endswith("ss"):
            word = word[:-len(end)]
            break
    return word[:-1] if word.endswith("e") and len(word) > 3 else word


def words(text):
    return {stem(w) for w in re.findall(r"[a-z0-9]+", text.lower().replace("'", "")) if w not in STOP}


def lines(folder):
    """Yield (page, line number, text, words of the line, words of its headings and page name)."""
    for path in sorted(folder.rglob("*")):
        if path.suffix.lower() not in (".md", ".txt") or not path.is_file():
            continue
        page = path.relative_to(folder).as_posix()
        title, heads, fenced = words(path.stem), {}, False
        rows = path.read_text(encoding="utf-8", errors="replace").splitlines()
        # A block between --- marks at the top is page settings, not an answer. Its words still count as headings.
        skip = next((n for n, r in enumerate(rows[1:], 2) if r.strip() == "---"), 0) if rows[:1] == ["---"] else 0
        title |= words(" ".join(r.partition(":")[2] for r in rows[:skip] if r.startswith("title:")))
        for number, raw in enumerate(rows[skip:], skip + 1):
            text = raw.strip()
            if text.startswith("```"):
                fenced = not fenced
                continue
            heading = None if fenced else re.match(r"(#{1,6})\s+(.*)", text)
            if heading:
                level = len(heading.group(1))
                heads = {k: v for k, v in heads.items() if k < level}
                heads[level] = words(heading.group(2))
            elif text:
                yield page, number, text, words(text), title.union(*heads.values())


def search(folder, question, need=0.75, top=3):
    """Lines that cover at least `need` of the question's words, best first: [(score, page, line, text)]."""
    asked = words(question)
    if not asked:
        return []
    numbers = {w for w in asked if w.isdigit()}
    hits = []
    for page, number, text, own, context in lines(Path(folder)):
        seen = own | context
        score = len(asked & seen) / len(asked)
        # The line must carry a question word itself, and every number asked about.
        if score >= need and asked & own and numbers <= seen:
            hits.append((score, len(asked & own), -len(own), page, -number, text))
    hits.sort(reverse=True)
    return [(score, page, -number, text) for score, _, _, page, number, text in hits[:top]]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("folder")
    ap.add_argument("question")
    ap.add_argument("--need", type=float, default=0.75, help="share of question words that must match (0 to 1)")
    ap.add_argument("--top", type=int, default=3, help="most lines to show")
    args = ap.parse_args(argv)
    folder = Path(args.folder)
    if not folder.is_dir() or not any(lines(folder)):
        print(f"cited-answers: no .md or .txt text in {args.folder}", file=sys.stderr)
        return 2
    if not 0 < args.need <= 1 or args.top < 1:
        print("cited-answers: --need is above 0 and at most 1, --top at least 1", file=sys.stderr)
        return 2
    hits = search(folder, args.question, args.need, args.top)
    if not hits:
        print("I don't know. No line in these pages covers the question.")
        return 1
    for _, page, number, text in hits:
        print(f"{page}:{number}: {text}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
