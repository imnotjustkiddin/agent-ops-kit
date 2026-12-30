#!/usr/bin/env python3
"""Fail when a prompt file grows past its saved baseline.

    python3 prompt_budget.py --write 'prompts/*.md'    save today's sizes (run again to accept growth)
    python3 prompt_budget.py                           compare with the saved sizes

Sizes are estimated tokens: characters divided by 4, rounded up. That is good enough to see growth; it is not a
model's tokenizer. The baseline file (--baseline, default prompt-budget.json) keeps the globs and the sizes, and
paths in it are relative to its own folder. Exit 0: within budget. 1: over. 2: could not check.
"""
import argparse
import glob
import json
import math
import os
import sys


def tokens(path):
    with open(path, encoding="utf-8") as f:
        return math.ceil(len(f.read()) / 4)


def measure(base, patterns):
    """{relative path: tokens} for every file any pattern matches. A pattern with no match is an error."""
    sizes = {}
    for pattern in patterns:
        full = pattern if os.path.isabs(pattern) else os.path.join(glob.escape(base), pattern)
        found = [p for p in glob.glob(full, recursive=True) if os.path.isfile(p)]
        if not found:
            raise ValueError(f"nothing matches {pattern}")
        for path in found:
            sizes[os.path.relpath(path, base).replace(os.sep, "/")] = tokens(path)
    return dict(sorted(sizes.items()))


def compare(sizes, saved, grow_pct, new_limit):
    """Problem lines; an empty list is a pass."""
    problems = []
    for path, now in sizes.items():
        if path not in saved:
            if now > new_limit:
                problems.append(f"{path}: new file of about {now} tokens, limit for a new file is {new_limit}")
        elif now * 100 > saved[path] * (100 + grow_pct):
            extra = f"+{(now - saved[path]) / saved[path] * 100:.1f}%" if saved[path] else "was empty"
            problems.append(f"{path}: about {now} tokens, baseline {saved[path]} ({extra}, limit +{grow_pct:g}%)")
    return problems


def main(argv=None):
    ap = argparse.ArgumentParser(description="Fail when a prompt file grows past its saved baseline.")
    ap.add_argument("patterns", nargs="*", help="files or globs; only used with --write")
    ap.add_argument("--write", action="store_true", help="save the current sizes as the baseline")
    ap.add_argument("--baseline", default="prompt-budget.json")
    ap.add_argument("--grow", type=float, default=2.0, help="allowed growth in percent (default 2)")
    ap.add_argument("--new-limit", type=int, default=4000, help="largest new file, in tokens (default 4000)")
    args = ap.parse_args(argv)
    base = os.path.dirname(os.path.abspath(args.baseline))
    if args.patterns and not args.write:
        ap.error("globs are only used with --write; the check reads them from the baseline")
    try:
        saved = None
        if os.path.exists(args.baseline):
            with open(args.baseline, encoding="utf-8") as f:
                saved = json.load(f)
            globs, files = saved["globs"], saved["files"]
            if not isinstance(globs, list) or not globs or not isinstance(files, dict) or not files:
                raise ValueError("the baseline is not in the expected shape")
        if args.write:
            patterns = args.patterns or (saved and globs)
            if not patterns:
                raise ValueError("give at least one file or glob with --write")
            sizes = measure(base, patterns)
            with open(args.baseline, "w", encoding="utf-8") as f:
                json.dump({"globs": patterns, "files": sizes}, f, indent=2)
                f.write("\n")
            print(f"saved {len(sizes)} files, about {sum(sizes.values())} tokens, to {args.baseline}")
            return 0
        if saved is None:
            raise ValueError("no baseline yet; make one with --write")
        sizes = measure(base, globs)
        problems = compare(sizes, files, args.grow, args.new_limit)
        problems.extend(f"{p}: baseline file missing" for p in sorted(files.keys() - sizes.keys()))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"prompt-budget: could not check: {exc}", file=sys.stderr)
        return 2
    for line in problems:
        print("FAIL " + line)
    state = f"{len(problems)} over budget" if problems else "ok"
    print(f"prompt budget: {state} ({len(sizes)} files, about {sum(sizes.values())} tokens)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
