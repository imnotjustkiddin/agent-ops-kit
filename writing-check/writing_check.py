"""Find signs of machine writing, and check that a rewrite kept the facts. No model, no network.

    python3 writing_check.py check FILE [FILE ...] [--strict]
    python3 writing_check.py compare ORIGINAL REWRITE

The signs follow Wikipedia's "Signs of AI writing" (CC BY-SA 4.0, summarized in our own words). Some patterns take
ideas from blader/humanizer (MIT, Copyright (c) 2025 Siqi Chen). The regexes here are our own.
Exit 1 on a FAIL (or, with --strict, on any finding). Exit 2 on bad input.
"""
import argparse
import re
import statistics
import sys
from collections import Counter

SIGNS = [  # id, level, what to do, pattern
    ("chat-talk", "FAIL", "chatbot talking to the person who asked: delete it",
     r"\bi hope this helps\b|\byou'?re absolutely right\b|\b(would|do) you (like|want) me to\b|"
     r"\bhere(?:'s| is) (a|the|your) (revised|rewritten|polished|improved|updated) (version|draft|post|email)\b|^(certainly|absolutely)!"),
    ("model-disclaimer", "FAIL", "model disclaimer: delete it",
     r"\bas an? (ai|large language)( language)? model\b|\bas of my (last|latest) (knowledge |training )?(update|cutoff)\b"),
    ("placeholder", "FAIL", "unfilled blank: fill it in or cut it",
     r"\[(your|insert|add|company|recipient)\b[^\]\n]{0,60}\](?!\()|\bINSERT_[A-Z_]+\b|\b20\d\d-XX-XX\b"),
    ("chat-markup", "FAIL", "leftover chatbot citation or tracking code",
     r"\boaicite\b|\bcontentReference\b|\bturn\d+(search|view|news)\d+\b|utm_source=(chatgpt\.com|openai|perplexity)"),
    ("significance", "warn", "puffed-up importance: say what happened",
     r"\b(stands?|serves?) as an? (testament|reminder|symbol|beacon)\b|\bis a testament to\b|"
     r"\bplay(s|ed)? an? (crucial|pivotal|vital|key|significant) role\b|\b(enduring|lasting) (legacy|impact)\b|"
     r"\b(marks?|marked) an? (pivotal|significant|defining|historic) (moment|shift|step)\b|\bevolving landscape\b"),
    ("ing-tail", "warn", "-ing phrase stuck on the end: stop at the fact",
     r", (highlighting|underscoring|emphasi[sz]ing|reflecting|showcasing|solidifying|cementing|fostering|demonstrating|ensuring) \w+"),
    ("vague-attribution", "warn", "nameless source: name it or own the claim",
     r"\b(experts|critics|observers|researchers) (argue|say|agree|believe|suggest)\b|\bstudies (show|suggest)\b|\bindustry reports\b"),
    ("not-just-x", "warn", "'not just X, but Y': say Y",
     r"\bnot (just|only|merely) [^.!?\n]{2,80}?\bbut\b|\b(it'?s|it is) not (just |only )?[^.!?\n]{2,60}[,;.] ?(it'?s|it is)\b"),
    ("important-to-note", "warn", "just say it",
     r"\b(it'?s|it is) (also )?(important|worth|crucial|essential) (to )?(note|noting|remember|mentioning)\b"),
    ("dodging-is", "warn", "write is, are or has", r"\b(serves?|stands?|functions?) as (a|an|the)\b|\bboasts\b"),
    ("sales-talk", "warn", "brochure language: give the thing itself",
     r"\bnestled\b|\bin the heart of\b|\bbreathtaking\b|\bgroundbreaking\b|\bcutting[- ]edge\b|\bunparallel+ed\b|\bgame[- ]?changer\b"),
    ("summary-ending", "warn", "stop when the point is made", r"(?:^|[.!?]\s+)(in summary|in conclusion|overall|ultimately),"),
    ("run-up", "warn", "drumroll before the point: start with the point",
     r"\bhere'?s (the thing|the kicker|what you need to know)\b|\blet'?s (dive|unpack|break (it|this) down)\b"),
    ("stacked-hedge", "warn", "two hedges doing one job: keep one", r"\b(could|might|may) (potentially|possibly|arguably|perhaps)\b"),
    ("emoji-bullet", "warn", "emoji used as a bullet or heading mark",
     r"^\s*(?:#{1,6} |[-*] )?[\U0001F300-\U0001FAFF\u2600-\u27BF]\ufe0f? ?\S"),
]
AI_WORDS = re.compile(
    r"\b(delv(?:e|es|ed|ing)|tapestry|testament|pivotal|crucial|showcas(?:e|es|ed|ing)|foster(?:s|ed|ing)?|garner(?:s|ed|ing)?|"
    r"intricate|intricacies|interplay|meticulous(?:ly)?|vibrant|robust|seamless(?:ly)?|leverag(?:e|es|ed|ing)|bolster(?:s|ed|ing)?|"
    r"underscor(?:e|es|ed|ing)|enhanc(?:e|es|ed|ing)|holistic|multifaceted|nuanced|transformative|moreover|furthermore)\b", re.I)
RATES = [  # id, limit per 1,000 words, what to do, pattern
    ("triad", 6.0, "many groups of three", r"\b[\w'-]+, [\w'-]+(?: [\w'-]+)?,? (?:and|or) [\w'-]+"),
    ("rather-than", 1.0, "'rather than' used often", r"\brather than\b"),
    ("em-dash", 5.0, "many em dashes", "\u2014"),
]
MIN_RATE_WORDS = 300


def clean(text):
    """Blank out code and quoted lines (they are not the writer's prose) but keep line numbers."""
    text = text.replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    blank = lambda m: "\n" * m.group(0).count("\n")
    text = re.sub(r"^```.*?^```", blank, text, flags=re.M | re.S)
    return re.sub(r"`[^`\n]*`|^>.*$", "", text, flags=re.M)


def check(text):
    """[(level, id, line, matched text, advice)]"""
    body = clean(text)
    line = lambda i: body.count("\n", 0, i) + 1
    found = []
    for sid, level, advice, pattern in SIGNS:
        for m in re.finditer(pattern, body, re.I | re.M):
            found.append((level, sid, line(m.start()), m.group(0).strip(), advice))
    # AI vocabulary: the most distinct words inside any 200-word window
    spans = [m.start() for m in re.finditer(r"\S+", body)]
    hits = [(sum(1 for s in spans if s <= m.start()), m.group(0).lower(), m.start()) for m in AI_WORDS.finditer(body)]
    best = []
    for n, _, _ in hits:
        window = {w: at for p, w, at in hits if n <= p < n + 200}
        if len(window) > len(best):
            best = sorted(window.items(), key=lambda x: x[1])
    if len(best) >= 2:
        found.append(("FAIL" if len(best) >= 4 else "warn", "ai-words", line(best[0][1]), ", ".join(w for w, _ in best),
                      "cluster of AI vocabulary: use plain words or a real detail"))
    n_words = len(spans)
    if n_words >= MIN_RATE_WORDS:
        for sid, limit, advice, pattern in RATES:
            ms = list(re.finditer(pattern, body, re.I))
            rate = 1000 * len(ms) / n_words
            if rate > limit:
                found.append(("warn", sid, line(ms[0].start()), f"{rate:.1f} per 1,000 words, limit {limit}", advice))
    sizes = [len(s.split()) for s in re.split(r"[.!?]+\s+", body) if len(s.split()) > 2]
    if len(sizes) >= 8 and statistics.pstdev(sizes) / statistics.mean(sizes) < 0.2:
        found.append(("warn", "even-rhythm", 1, f"{len(sizes)} sentences near {statistics.mean(sizes):.0f} words",
                      "vary sentence length"))
    return sorted(found, key=lambda f: (f[2], f[1]))


URL = re.compile(r"https?://[^\s)\]>\"']+")
NEG = re.compile(r"\b(not|no|never|none|without|cannot)\b|n't\b", re.I)
HEDGE = re.compile(r"\b(may|might|could|probably|possibly|about|around|roughly|some|often|usually|estimated)\b", re.I)
NOT_NAMES = {"I", "I'm", "I've", "I'll", "I'd"}


def facts(text):
    t = text.replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    urls = {u.rstrip(".,;:") for u in URL.findall(t)}
    t = URL.sub(" ", t)
    quotes = {q.strip(" .,;:!?") for q in re.findall(r'"([^"\n]{2,300})"', t)}
    numbers = {n.replace(",", "") for n in re.findall(r"\d+(?:[.,:]\d+)*%?", t)}
    names = set()
    for line in t.split("\n"):
        if line.lstrip().startswith("#"):
            continue
        # a capital inside a sentence, or a CamelCase or ALL CAPS word anywhere
        names |= set(re.findall(r"(?<=[a-z0-9,;:] )[A-Z][\w'-]*", line))
        names |= set(re.findall(r"\b(?:[A-Z]{2,}|[A-Z]?[a-z]+[A-Z])\w*\b", line))
    names = {re.sub(r"'s$", "", n) for n in names} - NOT_NAMES
    return {"number": numbers, "link": urls, "quote": quotes, "name": names}


def compare(old, new):
    """(problems, warnings): facts lost or added, then shifts in negations and hedges."""
    a, b = facts(old), facts(new)
    has = lambda name, text: re.search(r"\b%s\b" % re.escape(name), text, re.I)
    problems = []
    for kind in a:
        lost, added = a[kind] - b[kind], b[kind] - a[kind]
        if kind == "name":  # a name moved to the start of a sentence is not lost
            lost, added = {n for n in lost if not has(n, new)}, {n for n in added if not has(n, old)}
        problems += [f"lost {kind}: {v}" for v in sorted(lost)] + [f"added {kind}: {v}" for v in sorted(added)]
    warnings = []
    x, y = len(NEG.findall(old)), len(NEG.findall(new))
    if x != y:
        warnings.append(f"negations went from {x} to {y}: check the meaning did not change")
    hedges = lambda t: Counter(h.lower() for h in HEDGE.findall(t))
    before, after = hedges(old), hedges(new)
    for label, diff in (("dropped", before - after), ("added", after - before)):
        if diff:
            warnings.append(f"hedges {label}: {', '.join(sorted(diff))}")
    return problems, warnings


def read(path):
    if path == "-":
        return sys.stdin.read()
    with open(path, encoding="utf-8") as f:
        return f.read()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check")
    c.add_argument("files", nargs="+")
    c.add_argument("--strict", action="store_true", help="exit 1 on warnings too")
    d = sub.add_parser("compare")
    d.add_argument("original")
    d.add_argument("rewrite")
    d.add_argument("--strict", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "compare":
            problems, warnings = compare(read(a.original), read(a.rewrite))
            for p in problems:
                print("FAIL", p)
            for w in warnings:
                print("warn", w)
            if not problems:
                print("numbers, links, quotes and names match")
            return 1 if problems or (a.strict and warnings) else 0
        bad = 0
        for path in a.files:
            found = check(read(path))
            for level, sid, line, text, advice in found:
                print(f"{level} {path}:{line} {sid}: \"{text[:70]}\" ({advice})")
            if not found:
                print(f"{path}: no signs found")
            bad += any(f[0] == "FAIL" or a.strict for f in found)
        return 1 if bad else 0
    except (OSError, UnicodeDecodeError) as e:
        print(e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
