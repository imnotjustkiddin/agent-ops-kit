"""Publish desk: one door for scheduled posts. It approves posts into an outbox file and never calls a service.

    python3 publish_desk.py sample/queue.json --config sample/desk.yaml --outbox outbox.jsonl          # dry run
    python3 publish_desk.py sample/queue.json --config sample/desk.yaml --outbox outbox.jsonl --go

The queue is a JSON list of {id, channel, text, when, media (optional)}. The outbox is one JSON line per approved post;
it is also the record the daily cap and the duplicate block read. Point your sender at it.
Exit codes: 0 nothing refused, 1 a post was refused or the desk is paused, 2 bad input.
"""
import argparse
import datetime as dt
import fcntl
import json
import os
import re
import sys

import yaml

CONFIG_KEYS = {"paused", "utc_offset", "banned_words", "channels"}
CHANNEL_KEYS = {"daily_cap", "max_chars"}
POST_KEYS = {"id", "channel", "text", "when", "media"}


def _count(value):
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def load_config(path):
    with open(path, encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    if not isinstance(cfg, dict) or set(cfg) - CONFIG_KEYS or not isinstance(cfg.get("channels"), dict):
        raise ValueError("config needs channels; allowed keys: " + ", ".join(sorted(CONFIG_KEYS)))
    for name, rules in cfg["channels"].items():
        if (not isinstance(rules, dict) or set(rules) - CHANNEL_KEYS or not _count(rules.get("daily_cap"))
                or not _count(rules.get("max_chars", 0))):
            raise ValueError(f"channel {name}: needs daily_cap, may have max_chars, both whole numbers")
    if not isinstance(cfg.get("paused", False), bool):
        raise ValueError("paused must be true or false")
    offset = re.fullmatch(r"([+-])(\d\d):(\d\d)", str(cfg.get("utc_offset", "+00:00")))
    if not offset:
        raise ValueError('utc_offset looks like "+00:00", in quotes')
    delta = dt.timedelta(hours=int(offset[2]), minutes=int(offset[3]))
    cfg["zone"] = dt.timezone(-delta if offset[1] == "-" else delta)
    words = cfg.get("banned_words") or []
    if not isinstance(words, list):
        raise ValueError("banned_words must be a list")
    cfg["banned_words"] = [str(w) for w in words]
    return cfg


def parse_time(value):
    when = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if when.tzinfo is None:
        raise ValueError("time has no offset")
    return when


def same_text(post):
    return post["channel"], " ".join(post["text"].casefold().split())


def preflight(post, cfg, now, base):
    """Every problem with one post on its own. An empty list means it may go on to the duplicate and cap checks."""
    if not isinstance(post, dict):
        return ["not an object"]
    unknown = sorted(set(post) - POST_KEYS)
    bad = [k for k in ("id", "channel", "text", "when") if not isinstance(post.get(k), str) or not post[k].strip()]
    if unknown or bad:
        return [f"unknown field '{k}'" for k in unknown] + [f"missing '{k}'" for k in bad]
    problems, rules, text = [], cfg["channels"].get(post["channel"]), post["text"]
    if rules is None:
        problems.append(f"unknown channel '{post['channel']}'")
    elif rules.get("max_chars") and len(text) > rules["max_chars"]:
        problems.append(f"{len(text)} characters, limit {rules['max_chars']}")
    if re.search(r"\{\{.*?\}\}|\b(TODO|TBD)\b", text):
        problems.append("unfinished placeholder")
    for word in cfg["banned_words"]:
        if re.search(rf"(?<!\w){re.escape(word)}(?!\w)", text, re.I):
            problems.append(f"banned word '{word}'")
    try:
        if parse_time(post["when"]) < now:
            problems.append("time has passed")
    except ValueError:
        problems.append("when needs a date, time and offset, such as 2030-05-01T09:00:00+00:00")
    media = post.get("media")
    if media is not None and (not isinstance(media, str) or not os.path.isfile(os.path.join(base, media))):
        problems.append("media file not found")
    return problems


def review(queue, approved, cfg, now, base):
    """[(post, verdict, problems)] in queue order. verdict is "approve", "done" (already in the outbox) or "refuse"."""
    seen = {same_text(p) for p in approved}
    ids = {p["id"]: p for p in approved}
    per_day = {}

    def day(post):
        return post["channel"], parse_time(post["when"]).astimezone(cfg["zone"]).date()

    for p in approved:
        per_day[day(p)] = per_day.get(day(p), 0) + 1
    results = []
    for post in queue:
        if isinstance(post, dict) and isinstance(post.get("id"), str) and ids.get(post["id"]) == post:
            results.append((post, "done", []))
            continue
        problems = preflight(post, cfg, now, base)
        if not problems:
            if post["id"] in ids:
                problems.append("id already used by another approved post")
            elif same_text(post) in seen:
                problems.append("duplicate text on this channel")
            elif per_day.get(day(post), 0) >= cfg["channels"][post["channel"]]["daily_cap"]:
                problems.append(f"daily cap reached for {day(post)[1]}")
        if not problems:
            ids[post["id"]] = post
            seen.add(same_text(post))
            per_day[day(post)] = per_day.get(day(post), 0) + 1
        results.append((post, "refuse" if problems else "approve", problems))
    return results


def read_outbox(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("queue")
    ap.add_argument("--config", required=True)
    ap.add_argument("--outbox", required=True)
    ap.add_argument("--go", action="store_true", help="write the outbox (the default is a dry run)")
    ap.add_argument("--now", help="pretend it is this time, for tests and samples")
    a = ap.parse_args(argv)
    lock = None
    try:
        cfg = load_config(a.config)
        pause_file = a.outbox + ".pause"
        if cfg.get("paused") or os.path.exists(pause_file):
            print("PAUSED: nothing approved")
            return 1
        with open(a.queue, encoding="utf-8") as f:
            queue = json.load(f)
        if not isinstance(queue, list):
            raise ValueError("the queue must be a list")
        now = parse_time(a.now) if a.now else dt.datetime.now(dt.timezone.utc)
        if a.go:  # held from reading the outbox to writing it, so two runs cannot both pass the cap
            lock = open(a.outbox + ".lock", "w")
            fcntl.flock(lock, fcntl.LOCK_EX)
        results = review(queue, read_outbox(a.outbox), cfg, now, os.path.dirname(os.path.abspath(a.queue)))
        new = [post for post, verdict, _ in results if verdict == "approve"]
        if a.go and new:
            with open(a.outbox, "a", encoding="utf-8") as f:
                f.write("".join(json.dumps(p) + "\n" for p in new))
    except (OSError, ValueError, KeyError, TypeError, yaml.YAMLError) as exc:
        print(f"bad input: {exc}", file=sys.stderr)
        return 2
    finally:
        if lock:
            lock.close()
    refused = 0
    for i, (post, verdict, problems) in enumerate(results, 1):
        name = post.get("id") if isinstance(post, dict) else None
        label = {"approve": "APPROVE" if a.go else "WOULD APPROVE", "done": "ALREADY", "refuse": "REFUSE"}[verdict]
        refused += verdict == "refuse"
        print(f"{label} {name or f'post {i}'}" + (": " + "; ".join(problems) if problems else ""))
    print(f"{len(new)} {'written' if a.go else 'would be written'}, {refused} refused")
    return 1 if refused else 0


if __name__ == "__main__":
    sys.exit(main())
