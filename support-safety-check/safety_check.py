"""Screen a support reply draft before a person sends it.

    python3 safety_check.py draft.txt [--allow their@address] [--words words.json]

Flags private data, risk words and promises. Exit 0 PASS (still read it), 1 HOLD, 2 bad input.
"""
import argparse
import json
import re
import sys

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
CARD = re.compile(r"(?<![\w-])\d(?:[ -]?\d){12,18}(?![\w-])")
PATTERNS = [
    ("private data", "US social security number", re.compile(r"(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])")),
    ("private data", "phone number", re.compile(r"(?<![\w-])(?:\d{10}|\+\d[\d ().-]{7,16}\d|(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]\d{4})(?![\w-])")),
    ("private data", "key or token", re.compile(r"\b(?:sk_(?:live|test)_\w{8,}|gh[pousr]_\w{20,}|AKIA[0-9A-Z]{16}|xox[abp]-[\w-]{10,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})")),
    ("private data", "password in the text", re.compile(r"\bpassword(?: is|\s*[:=])\s*\S+", re.I)),
    ("promise", "promise of money back or free time", re.compile(r"\b(?:(?:we|i)(?: will|'ll| can|'ve| have)|you(?: will|'ll) (?:get|receive))\s+(?:\w+\s){0,3}?(?:refund|credit|reimburse|compensat|free (?:month|year))\w*", re.I)),
    ("promise", "promise about time or outcome", re.compile(r"\b(?:guarantee[ds]?|i promise|we promise|(?:will|'ll) (?:be )?(?:fixed|resolved|shipped|released|delivered|ready) (?:by|within|in|today|tomorrow|soon|next)|never happen again)\b", re.I)),
]
RISK_WORDS = {
    "legal": ["lawyer", "attorney", "lawsuit", "liable", "liability", "our fault", "negligence", "data breach", "leaked"],
    "health and safety": ["injury", "injured", "diagnose", "safe for you", "medical advice", "emergency", "self-harm"],
}


def luhn(digits):
    total = 0
    for i, ch in enumerate(reversed(digits)):
        n = int(ch) * (2 if i % 2 else 1)
        total += n - 9 if n > 9 else n
    return total % 10 == 0


def mask(text):
    """Keep the last four characters, so a report never repeats the private value."""
    return "..." + text[-4:]


def check(draft, allow=(), words=None):
    """[(line number, group, what, shown text)]."""
    words = RISK_WORDS if words is None else words
    allowed = {a.lower() for a in allow}
    hits = []
    for n, line in enumerate(draft.replace("\u2019", "'").splitlines(), 1):
        rest = line
        for m in CARD.finditer(line):
            if luhn(re.sub(r"\D", "", m.group())):
                hits.append((n, "private data", "card number", mask(m.group())))
                rest = rest.replace(m.group(), " ")
        for m in EMAIL.finditer(rest):
            if m.group().lower() not in allowed:
                hits.append((n, "private data", "email address", mask(m.group())))
        for group, what, pattern in PATTERNS:
            for m in pattern.finditer(rest):
                hits.append((n, group, what, mask(m.group()) if group == "private data" else m.group()))
        for group, terms in words.items():
            for term in terms:
                if re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", line, re.I):
                    hits.append((n, "risk words", group, term))
    return hits


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("draft")
    ap.add_argument("--allow", action="append", default=[], help="an address that may appear, such as your support inbox")
    ap.add_argument("--words", help="JSON of extra risk words: {group: [word, ...]}")
    a = ap.parse_args(argv)
    try:
        with open(a.draft, encoding="utf-8") as f:
            draft = f.read()
        words = {k: list(v) for k, v in RISK_WORDS.items()}
        if a.words:
            with open(a.words, encoding="utf-8") as f:
                for group, terms in json.load(f).items():
                    if not isinstance(terms, list):
                        raise ValueError(f"{group}: give a list of words")
                    words.setdefault(group, []).extend(terms)
        if not draft.strip():
            raise ValueError("the draft is empty: nothing was checked")
    except (OSError, ValueError, AttributeError, TypeError) as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 2
    hits = check(draft, a.allow, words)
    for n, group, what, shown in hits:
        print(f"line {n}: {group}: {what}: {shown}")
    print(f"HOLD: {len(hits)} thing(s) to check" if hits else "PASS: nothing flagged. A person still reads it.")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main())
