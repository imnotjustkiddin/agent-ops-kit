#!/usr/bin/env python3
"""Check colour contrast in CSS files or colour pairs against WCAG 2 AA.

    python3 contrast_check.py styles.css
    python3 contrast_check.py --pair "#767676" "#fff"

Exit 0 pass, 1 a pair is too faint, 2 could not run or there was nothing to check.
"""
import argparse
import colorsys
import re
import sys
from pathlib import Path

NAMED = {"black": "#000", "white": "#fff", "red": "#f00", "green": "#008000", "blue": "#00f", "yellow": "#ff0",
         "gray": "#808080", "grey": "#808080", "silver": "#c0c0c0", "navy": "#000080", "orange": "#ffa500"}


def parse_colour(value):
    """(r, g, b, alpha) with r, g, b from 0 to 255, or None if it cannot be read."""
    v = value.strip().lower()
    v = NAMED.get(v, v)
    m = re.fullmatch(r"#([0-9a-f]{3,8})", v)
    if m and len(m[1]) in (3, 4, 6, 8):
        h = m[1] if len(m[1]) > 4 else "".join(c * 2 for c in m[1])
        parts = [int(h[i:i + 2], 16) for i in range(0, len(h), 2)]
        return (*parts[:3], parts[3] / 255 if len(parts) == 4 else 1)
    m = re.fullmatch(r"(rgb|hsl)a?\(([^()]*)\)", v)
    if not m:
        return None
    parts = [p for p in re.split(r"[\s,/]+", m[2].strip()) if p]
    try:
        alpha = 1
        if len(parts) == 4:
            alpha = float(parts[3].rstrip("%")) / (100 if parts[3].endswith("%") else 1)
        elif len(parts) != 3:
            return None
        if m[1] == "rgb":
            rgb = [float(p[:-1]) * 2.55 if p.endswith("%") else float(p) for p in parts[:3]]
        else:
            hue, sat, light = float(parts[0].removesuffix("deg")), *(float(p.rstrip("%")) / 100 for p in parts[1:3])
            rgb = [c * 255 for c in colorsys.hls_to_rgb(hue / 360 % 1, light, sat)]
    except ValueError:
        return None
    return (*(min(255, max(0, c)) for c in rgb), alpha)


def luminance(colour):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in colour[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(one, two):
    low, high = sorted((luminance(one), luminance(two)))
    return (high + 0.05) / (low + 0.05)


def css_rules(text):
    """[(at-rule path, selector, {property: value})] for every block of declarations."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    rules, stack, buffer = [], [], ""
    for char in text:
        if char == "{":
            head = buffer.split(";")[-1].strip()
            stack.append([head, ""])
            if len(stack) > 1:
                stack[-2][1] += buffer[:buffer.rfind(";") + 1]
            buffer = ""
        elif char == "}" and stack:
            head, body = stack.pop()
            decls = {}
            for part in (body + buffer).split(";"):
                name, colon, value = part.partition(":")
                if colon:
                    name = name.strip()
                    name = name if name.startswith("--") else name.lower()
                    decls[name] = re.sub(r"\s*!important\s*$", "", value.strip())
            if decls:
                rules.append((tuple(s[0] for s in stack), " ".join(head.split()), decls))
            buffer = ""
        else:
            buffer += char
    return rules


def resolve(value, variables, depth=0):
    """Replace var(--x, fallback) with its value."""
    if depth > 8:
        return value
    new = re.sub(r"var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)",
                 lambda m: variables.get(m[1], m[2] or m[0]), value)
    return new if new == value else resolve(new, variables, depth + 1)


def css_pairs(text):
    """Rules that set both a text colour and a background: [(label, fg, bg)]."""
    rules = css_rules(text)
    variables = {}
    for path, selector, decls in rules:
        if selector in (":root", "html"):
            variables.setdefault(path, {}).update({k: v for k, v in decls.items() if k.startswith("--")})
    pairs = []
    for path, selector, decls in rules:
        background = decls.get("background-color", decls.get("background"))
        if "color" not in decls or background is None:
            continue
        scope = {**variables.get((), {}), **variables.get(path, {}),
                 **{k: v for k, v in decls.items() if k.startswith("--")}}
        label = " ".join([*path, selector])
        pairs.append((label, resolve(decls["color"], scope), resolve(background, scope)))
    return pairs


def check(pairs, need):
    """(lines to print, number failed, number checked)."""
    lines, failed, checked = [], 0, 0
    for label, fg, bg in pairs:
        one, two = parse_colour(fg), parse_colour(bg)
        if not one or not two:
            lines.append(f"SKIP {label}: cannot read {fg if not one else bg}")
        elif one[3] < 1 or two[3] < 1:
            lines.append(f"SKIP {label}: see-through colour, so the real colour depends on what is behind")
        else:
            checked += 1
            got = ratio(one, two)
            bad = got < need
            failed += bad
            shown = int(got * 100) / 100  # round down, so 4.499 never prints as 4.50
            lines.append(f"{'FAIL' if bad else 'OK':<5}{label}: {fg} on {bg} is {shown:.2f}:1, needs {need}:1")
    return lines, failed, checked


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("css", nargs="*", help="CSS files")
    ap.add_argument("--pair", nargs=2, action="append", default=[], metavar=("TEXT", "BACKGROUND"))
    ap.add_argument("--large", action="store_true", help="large text or non-text marks: need 3:1, not 4.5:1")
    args = ap.parse_args(argv)
    pairs = [("pair", fg, bg) for fg, bg in args.pair]
    try:
        for name in args.css:
            pairs += [(f"{name} {label}", fg, bg) for label, fg, bg in css_pairs(Path(name).read_text(encoding="utf-8"))]
    except (OSError, UnicodeDecodeError) as error:
        print(f"contrast-check: {error}", file=sys.stderr)
        return 2
    lines, failed, checked = check(pairs, 3 if args.large else 4.5)
    print("\n".join([*lines, f"{checked} checked, {failed} failed, {len(pairs) - checked} skipped"]))
    return 1 if failed else (0 if checked else 2)


if __name__ == "__main__":
    sys.exit(main())
