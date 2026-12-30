#!/usr/bin/env python3
"""Claude Code hook (PreToolUse and UserPromptSubmit): stop a session that passes your token limit.

Set TOKEN_CAP_LIMIT, for example 2000000 or 2m. Past it, the next tool call is denied and the turn ends, and new
prompts are refused. With no limit set the hook does nothing.

The count comes from the session's transcript and its subagents': input, cache writes and output in full, cache
reads at a tenth, about what they cost next to input. The transcript layout is not a documented interface and can lag a little,
so treat the limit as a backstop, not a bill. It catches honest runaways. It is not a security wall. If it cannot
read the transcript it exits 1, which does not block. Standard library only.
"""
import json
import os
import re
import sys
from pathlib import Path

WEIGHTS = {"input_tokens": 1.0, "cache_creation_input_tokens": 1.0, "output_tokens": 1.0,
           "cache_read_input_tokens": 0.1}


def parse_limit(text):
    """"2000000", "2_000_000", "500k" or "1.5m" as a number of tokens. Empty or 0 is no limit."""
    text = text.strip().lower().replace(",", "").replace("_", "")
    if not text:
        return 0
    m = re.fullmatch(r"(\d+(?:\.\d+)?)([km]?)", text)
    if not m:
        raise ValueError(f"TOKEN_CAP_LIMIT is not a number: {text!r}")
    return int(float(m[1]) * {"": 1, "k": 1_000, "m": 1_000_000}[m[2]])


def weighted(usage):
    return sum(round(w * 10) * v for k, w in WEIGHTS.items() if isinstance(v := usage.get(k), (int, float)) and v > 0)


def used(transcript):
    """Weighted tokens so far. One reply spans several lines that repeat its usage, so each message id counts once."""
    main_file = Path(transcript)
    if not main_file.is_file():
        raise FileNotFoundError(f"no transcript at {transcript}")
    seen = {}
    for path in [main_file, *main_file.with_suffix("").glob("subagents/**/*.jsonl")]:
        with open(path, encoding="utf-8", errors="replace") as f:
            for n, line in enumerate(f):
                try:
                    message = json.loads(line)["message"]
                    tokens = weighted(message["usage"])
                except (ValueError, KeyError, TypeError, AttributeError):
                    continue
                key = message.get("id") or (str(path), n)
                seen[key] = max(seen.get(key, 0), tokens)
    return int(sum(seen.values()) // 10)


def check(event, limit):
    """The JSON to print, or None while the session is under its limit."""
    name = event.get("hook_event_name")
    path = event.get("transcript_path") or ""
    if name == "UserPromptSubmit" and not Path(path).is_file():
        return None  # the first prompt of a session: nothing written yet
    total = used(path)
    if total < limit:
        return None
    why = (f"token-cap: this session has used about {total:,} tokens, at or over your limit of {limit:,}. "
           "Raise TOKEN_CAP_LIMIT or start a new session.")
    if name == "UserPromptSubmit":
        return {"decision": "block", "reason": why}
    # "continue": false ends the turn but does not stop this call by itself, so deny it too.
    return {"continue": False, "stopReason": why,
            "hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                   "permissionDecisionReason": why}}


def main():
    try:
        limit = parse_limit(os.environ.get("TOKEN_CAP_LIMIT", ""))
        result = check(json.load(sys.stdin), limit) if limit else None
    except Exception as exc:
        print(f"token-cap could not check this session, so it was allowed: {exc}", file=sys.stderr)
        return 1
    if result:
        print(json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
