"""Generic pre-send gate: check a message sequence before anything goes out.

    python3 presend_gate.py sequence.json [--config gate.example.yaml]

sequence.json: {"steps": [{"subject": "...", "body": "..."}, ...]}. Exit 0 when every check passes,
1 when any FAIL line prints. Checks (all set in the config): a blank line between paragraphs, no banned
words in the body, no link in the first message, no unfilled {{variable}}, a subject length cap.
"""
import argparse
import json
import re
import sys

import yaml

DEFAULTS = {"banned_words": [], "first_step_links": False, "max_subject_chars": 60, "blank_line_between_paragraphs": True}


def load_config(path=None):
    cfg = dict(DEFAULTS)
    if path:
        with open(path) as f:
            user = yaml.safe_load(f)
        if not isinstance(user, dict):
            raise ValueError("config must be a mapping")
        for key, value in user.items():
            if key in DEFAULTS and type(value) is not type(DEFAULTS[key]):
                raise ValueError(f"wrong type for {key}")
        if not all(isinstance(w, str) and w.strip() for w in user.get("banned_words", [])):
            raise ValueError("banned_words must contain nonempty strings")
        unknown = sorted(set(user) - set(DEFAULTS))
        if unknown:
            raise ValueError("unknown config key(s): " + ", ".join(unknown))  # a typo must not switch a check off
        cfg.update(user)
    return cfg


def check_step(i, step, cfg):
    fails = []
    body, subject = step.get("body", ""), step.get("subject", "")
    n = i + 1
    if cfg["blank_line_between_paragraphs"]:
        lines = body.strip().splitlines()
        for a, b in zip(lines, lines[1:]):
            if a.strip() and b.strip():
                fails.append(f"step {n}: paragraphs need a blank line between them")
                break
    for w in cfg["banned_words"]:
        banned = re.compile(r"(?<!\w)" + re.escape(w) + r"(?!\w)", re.I)
        if banned.search(subject) or banned.search(body):
            fails.append(f"step {n}: banned word '{w}'")
    link = r"https?://|www\.|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:/|\b)"
    if i == 0 and not cfg["first_step_links"] and re.search(link, subject + "\n" + body, re.I):
        fails.append(f"step {n}: no link in the first message")
    for v in re.findall(r"\{\{\s*([^}]*?)\s*\}\}", subject + body):
        fails.append(f"step {n}: unfilled variable '{v}'")
    if len(subject) > cfg["max_subject_chars"]:
        fails.append(f"step {n}: subject is {len(subject)} characters, cap {cfg['max_subject_chars']}")
    if not body.strip():
        fails.append(f"step {n}: empty body")
    return fails


def run_gate(sequence, cfg):
    steps = sequence.get("steps") if isinstance(sequence, dict) else None
    if not steps:
        return ["sequence has no steps: nothing was checked"]
    fails = []
    for i, step in enumerate(steps):
        fails += check_step(i, step, cfg)
    return fails


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("sequence")
    ap.add_argument("--config")
    a = ap.parse_args(argv)
    try:
        with open(a.sequence, encoding="utf-8") as f:
            fails = run_gate(json.load(f), load_config(a.config))
    except (OSError, ValueError, TypeError, AttributeError, yaml.YAMLError) as exc:
        print(f"bad input: {exc}", file=sys.stderr)
        return 2
    for line in fails:
        print("FAIL " + line)
    print("PASS" if not fails else f"{len(fails)} problem(s): do not send")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
