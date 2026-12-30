"""Video cut rules: check a cut list against word timings and refuse bad cuts. It renders nothing.

    python3 video_cut_rules.py sample/cuts.json sample/words.json

cuts.json: {"cuts": [{"start": 0.0, "end": 4.2}, ...]}, the parts to keep, in seconds of the source.
words.json: [{"word": "Today", "start": 0.3, "end": 0.6}, ...]
Exit codes: 0 every cut passes, 1 a cut is refused, 2 bad input.
"""
import argparse
import json
import math
import sys


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _span(item):
    return (isinstance(item, dict) and _number(item.get("start")) and _number(item.get("end"))
            and 0 <= item["start"] < item["end"])


def check(cuts, words, min_length=1.0, max_silence=1.2, tolerance=0.02):
    """[(cut_number, rule, detail)]. Cut numbers start at 1 and follow the list order."""
    if not isinstance(cuts, list) or not cuts:
        raise ValueError("the cut list is empty or not a list")
    if not isinstance(words, list) or not words or not all(_span(w) and isinstance(w.get("word"), str) for w in words):
        raise ValueError("words must be a list of {word, start, end} with 0 <= start < end")
    words = sorted(words, key=lambda w: w["start"])
    problems, good = [], []
    for i, cut in enumerate(cuts, 1):
        if not _span(cut):
            problems.append((i, "bad-times", "needs numbers with 0 <= start < end"))
            continue
        start, end = cut["start"], cut["end"]
        good.append((start, end, i))
        if end - start < min_length - 1e-9:
            problems.append((i, "too-short", f"{end - start:.2f}s, minimum {min_length:g}s"))
        for edge, at in (("starts", start), ("ends", end)):
            for w in words:
                if w["start"] + tolerance < at < w["end"] - tolerance:
                    problems.append((i, "mid-word", f"{edge} at {at:g}s inside '{w['word']}' "
                                                    f"({w['start']:g} to {w['end']:g})"))
        quiet_from, gaps = start, []
        for w in words:
            if w["end"] <= start or w["start"] >= end:
                continue
            gaps.append((quiet_from, w["start"]))
            quiet_from = max(quiet_from, w["end"])
        gaps.append((quiet_from, end))
        for a, b in gaps:
            if b - a > max_silence + 1e-9:
                problems.append((i, "dead-air", f"{b - a:.2f}s of silence from {a:g}s"))
    reach, owner = 0, None
    for start, end, i in sorted(good):
        if start < reach - 1e-9:
            problems.append((max(i, owner), "overlap", f"cuts {min(i, owner)} and {max(i, owner)} share footage"))
        if end > reach:
            reach, owner = end, i
    return sorted(problems, key=lambda p: p[0])


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cuts")
    ap.add_argument("words")
    ap.add_argument("--min-length", type=float, default=1.0, help="seconds (default 1.0)")
    ap.add_argument("--max-silence", type=float, default=1.2, help="seconds (default 1.2)")
    ap.add_argument("--tolerance", type=float, default=0.02, help="seconds a cut may clip into a word (default 0.02)")
    a = ap.parse_args(argv)
    try:
        with open(a.cuts, encoding="utf-8") as f:
            data = json.load(f)
        with open(a.words, encoding="utf-8") as f:
            words = json.load(f)
        if isinstance(words, dict):
            words = words.get("words")
        if isinstance(words, list):
            words = [{**w, "word": w.get("word", w.get("text"))} if isinstance(w, dict) else w for w in words]
        cuts = data.get("cuts") if isinstance(data, dict) else data
        problems = check(cuts, words, a.min_length, a.max_silence, a.tolerance)
    except (OSError, ValueError) as exc:
        print(f"bad input: {exc}", file=sys.stderr)
        return 2
    for i, rule, detail in problems:
        print(f"REFUSE cut {i} [{rule}]: {detail}")
    if problems:
        print(f"{len(problems)} problem(s): do not render")
        return 1
    print(f"PASS: {len(cuts)} cut(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
