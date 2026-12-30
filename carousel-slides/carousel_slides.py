"""Check a slide spec, then render it to SVG (and PNG with Chrome). Brand neutral, standard library only.

    python3 carousel_slides.py lint SPEC.json
    python3 carousel_slides.py render SPEC.json --out DIR [--png]

The spec has a list of slides (title, text, footer), and may set size, colors, font, margins and limits.
Text is wrapped by estimated letter width, so look at the pictures before you post them.
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from xml.sax.saxutils import escape, quoteattr

DEFAULTS = {
    "size": [1080, 1350],
    "margins": {"top": 100, "bottom": 140, "left": 80, "right": 80},
    "colors": {"background": "#FFFFFF", "text": "#111111", "accent": "#1F4FD1"},
    "font": "Helvetica, Arial, sans-serif",
    "limits": {"min_slides": 2, "max_slides": 10, "max_words": 30},
}
FIELDS = ("title", "text", "footer")
HOOK_RATIO, BODY_RATIO, FOOT_RATIO, HEAD_RATIO = 0.085, 0.040, 0.028, 0.062  # type size as a share of width
MIN_CONTRAST = 4.5


def load(path):
    with open(path, encoding="utf-8") as f:
        spec = json.load(f)
    if not isinstance(spec, dict) or not isinstance(spec.get("slides"), list) or \
            not all(isinstance(s, dict) for s in spec["slides"]):
        raise ValueError("the spec needs a \"slides\" list of objects")
    unknown = sorted(set(spec) - set(DEFAULTS) - {"slides"})
    if unknown:
        raise ValueError("unknown setting: " + ", ".join(unknown))
    out = {"slides": spec["slides"]}
    for key, value in DEFAULTS.items():
        given = spec.get(key, value)
        out[key] = {**value, **given} if isinstance(value, dict) else given
    w, h = out["size"]
    if not (isinstance(w, int) and isinstance(h, int) and w >= 200 and h >= 200):
        raise ValueError("size must be two whole numbers, 200 or more")
    for name, color in out["colors"].items():
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(color)):
            raise ValueError(f"color {name} must look like #1a2b3c")
    return out


def luminance(color):
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(int(color[i:i + 2], 16) / 255) for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def width_of(text, size, bold):
    """A generous estimate of the drawn width in pixels for a common sans-serif font."""
    units = 0.0
    for ch in text:
        if unicodedata.east_asian_width(ch) in "WF":
            units += 1.05
        elif ch in "MW@%&":
            units += 0.95
        elif ch in " .,:;!|'il1jtfrI()[]-":
            units += 0.36
        elif ch.isupper():
            units += 0.72
        else:
            units += 0.57
    return units * size * (1.06 if bold else 1.0)


def wrap(text, size, bold, room):
    lines = []
    for part in text.split("\n"):
        line = ""
        for word in part.split():
            trial = f"{line} {word}".strip()
            if line and width_of(trial, size, bold) > room:
                lines.append(line)
                line = word
            else:
                line = trial
        lines.append(line)
    return lines


def layout(spec, index):
    """[(field, size, bold, color, lines, y of first baseline)] and a list of fit problems for one slide."""
    w, h = spec["size"]
    m, slide, colors = spec["margins"], spec["slides"][index], spec["colors"]
    room = w - m["left"] - m["right"]
    styles = {"title": (HOOK_RATIO if index == 0 else HEAD_RATIO, True, colors["text"]),
              "text": (BODY_RATIO, False, colors["text"]), "footer": (FOOT_RATIO, True, colors["accent"])}
    blocks, problems = [], []
    for field in FIELDS:
        if not slide.get(field):
            continue
        ratio, bold, color = styles[field]
        size = math.ceil(w * ratio)
        lines = wrap(str(slide[field]), size, bold, room)
        if any(width_of(line, size, bold) > room for line in lines):
            problems.append(f"{field} has a word too long for the slide")
        blocks.append([field, size, bold, color, lines])
    gap = round(w * 0.04)
    height = lambda b: len(b[4]) * round(b[1] * 1.25)
    main = [b for b in blocks if b[0] != "footer"]
    foot = [b for b in blocks if b[0] == "footer"]
    used = sum(map(height, main)) + gap * max(0, len(main) - 1)
    avail = h - m["top"] - m["bottom"] - (height(foot[0]) + gap if foot else 0)
    if used > avail:
        problems.append(f"text is {used}px tall, room for {avail}px")
    placed, y = [], m["top"] + max(0, (avail - used) // 2)
    for b in main:
        placed.append((*b, y + b[1]))
        y += height(b) + gap
    for b in foot:
        placed.append((*b, h - m["bottom"] - height(b) + b[1]))
    return placed, problems


def lint(spec):
    out = []
    slides, limits, colors = spec["slides"], spec["limits"], spec["colors"]
    if not limits["min_slides"] <= len(slides) <= limits["max_slides"]:
        out.append(f"{len(slides)} slides, allowed {limits['min_slides']} to {limits['max_slides']}")
    for name in ("text", "accent"):
        ratio = contrast(colors[name], colors["background"])
        if ratio < MIN_CONTRAST:
            out.append(f"{name} color on background is {ratio:.1f}:1, needs {MIN_CONTRAST}:1")
    seen = {}
    for i, slide in enumerate(slides):
        n = i + 1
        for key in sorted(set(slide) - set(FIELDS)):
            out.append(f"slide {n}: unknown field {key}")
        if not slide.get("title"):
            out.append(f"slide {n}: no title")
        words = sum(len(str(slide.get(f) or "").split()) for f in FIELDS)
        if words > limits["max_words"]:
            out.append(f"slide {n}: {words} words, budget {limits['max_words']}")
        title = str(slide.get("title") or "").strip().lower()
        if title and title in seen:
            out.append(f"slide {n}: same title as slide {seen[title]}")
        seen.setdefault(title, n)
        if any(re.search(r"\b(TODO|TK|lorem ipsum)\b|\[[^\]]*\]", str(slide.get(f) or "")) for f in FIELDS):
            out.append(f"slide {n}: placeholder left in the text")
        out += [f"slide {n}: {p}" for p in layout(spec, i)[1]]
    return out


def svg(spec, index):
    w, h = spec["size"]
    c, m = spec["colors"], spec["margins"]
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
           f'<rect width="{w}" height="{h}" fill="{c["background"]}"/>',
           f'<rect x="{m["left"]}" y="{m["top"] // 2}" width="{w // 10}" height="10" fill="{c["accent"]}"/>']
    for _, size, bold, color, lines, y in layout(spec, index)[0]:
        for k, line in enumerate(lines):
            out.append(f'<text x="{m["left"]}" y="{y + k * round(size * 1.25)}" font-family={quoteattr(spec["font"])} '
                       f'font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{escape(line)}</text>')
    return "\n".join(out) + "\n</svg>\n"


def find_chrome():
    mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    for c in (os.environ.get("CHROME"), shutil.which("google-chrome"), shutil.which("chromium"),
              shutil.which("chromium-browser"), mac):
        if c and os.path.exists(c):
            return c
    return None


def to_png(chrome, svg_path, png_path, size):
    with tempfile.TemporaryDirectory() as profile:
        subprocess.run([chrome, "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                        "--no-first-run", f"--user-data-dir={profile}", f"--window-size={size[0]},{size[1]}",
                        f"--screenshot={os.path.abspath(png_path)}", "file://" + os.path.abspath(svg_path)],
                       check=True, capture_output=True, timeout=60)


def render(spec, out_dir, png=False):
    chrome = find_chrome() if png else None
    if png and not chrome:
        raise ValueError("--png needs Google Chrome or Chromium (set CHROME to its path)")
    os.makedirs(out_dir, exist_ok=True)
    files = []
    for i in range(len(spec["slides"])):
        for suffix in (("svg", "png") if png else ("svg",)):
            name = os.path.join(out_dir, f"{i + 1:02d}.{suffix}")
            if os.path.lexists(name):
                raise ValueError(f"output already exists: {name}")
    for i in range(len(spec["slides"])):
        path = os.path.join(out_dir, f"{i + 1:02d}.svg")
        with open(path, "x", encoding="utf-8") as f:
            f.write(svg(spec, i))
        files.append(path)
        if png:
            with tempfile.TemporaryDirectory(dir=out_dir) as tmp:
                rendered = os.path.join(tmp, "new.png")
                to_png(chrome, path, rendered, spec["size"])
                os.link(rendered, path[:-4] + ".png")
            files.append(path[:-4] + ".png")
    return files


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("cmd", choices=["lint", "render"])
    ap.add_argument("spec")
    ap.add_argument("--out", default="out")
    ap.add_argument("--png", action="store_true")
    a = ap.parse_args(argv)
    try:
        spec = load(a.spec)
        problems = lint(spec)
        for p in problems:
            print("LINT", p)
        if problems:
            return 1
        if a.cmd == "lint":
            print("PASS")
            return 0
        for path in render(spec, a.out, a.png):
            print(path)
        return 0
    except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError) as e:
        print(e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
