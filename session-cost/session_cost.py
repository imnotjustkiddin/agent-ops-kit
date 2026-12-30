#!/usr/bin/env python3
"""Show where tokens went, from the Claude Code session logs on this machine.

    python3 session_cost.py                 the last 7 days
    python3 session_cost.py --days 30 --top 5
    python3 session_cost.py --logs DIR      read another log folder

Logs are read from $CLAUDE_CONFIG_DIR/projects, else ~/.claude/projects. Only counts, model names, tool names,
folder names and session ids are printed, never message text. Nothing is sent anywhere.

One reply from the model is often written to the log as several lines that repeat its usage, and a resumed session
can copy old lines into a new file. Each reply is counted once, by its message id.
"""
import argparse
import datetime as dt
import glob
import json
import os
import sys
from collections import defaultdict

FIELDS = (("input", "input_tokens"), ("cache write", "cache_creation_input_tokens"),
          ("cache read", "cache_read_input_tokens"), ("output", "output_tokens"))


def default_logs():
    home = os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude")
    return os.path.join(home, "projects")


def count(value):
    return value if isinstance(value, int) and value > 0 else 0


def size_of(content):
    """Characters of text in a tool result. Images and other blocks are not counted."""
    if isinstance(content, str):
        return len(content)
    if isinstance(content, list):
        return sum(len(b.get("text") or "") for b in content if isinstance(b, dict))
    return 0


def after(stamp, since):
    try:
        when = dt.datetime.fromisoformat(str(stamp).replace("Z", "+00:00"))
        return when >= since
    except (ValueError, TypeError):  # no time zone or no time at all
        return False


def read_logs(root, since):
    """(calls, results, bad): calls {reply id: call}, results {tool use id: (tool id, chars)}, unreadable lines."""
    calls, names, results, bad = {}, {}, {}, 0
    pattern = os.path.join(glob.escape(root), "**", "*.jsonl")
    for path in sorted(glob.glob(pattern, recursive=True)):
        if os.path.getmtime(path) < since.timestamp():
            continue
        rel = os.path.relpath(path, root).split(os.sep)
        project = rel[0] if len(rel) > 1 else "."
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    row = json.loads(line)
                    message = row.get("message")
                    kind = row.get("type")
                except (ValueError, AttributeError):
                    bad += 1
                    continue
                if not isinstance(message, dict) or kind not in ("assistant", "user"):
                    continue
                content = message.get("content")
                blocks = [b for b in content if isinstance(b, dict)] if isinstance(content, list) else []
                if kind == "assistant":
                    for b in blocks:
                        if b.get("type") == "tool_use":
                            names[b.get("id")] = b.get("name") or "unknown"
                usage = message.get("usage")
                if not after(row.get("timestamp"), since):
                    continue
                if kind == "user":
                    for b in blocks:
                        if b.get("type") == "tool_result":
                            results[b.get("tool_use_id")] = size_of(b.get("content"))
                elif isinstance(usage, dict):
                    key = message.get("id") or row.get("requestId") or row.get("uuid")
                    call = calls.get(key)
                    if call is None:
                        call = calls[key] = {
                            "project": project, "model": message.get("model") or "unknown",
                            "session": row.get("sessionId") or os.path.splitext(rel[-1])[0],
                            "who": "subagents" if row.get("isSidechain") else "main thread",
                            **{label: 0 for label, _ in FIELDS}}
                    for label, field in FIELDS:  # repeated lines: keep the largest, never add
                        call[label] = max(call[label], count(usage.get(field)))
    calls = {k: c for k, c in calls.items() if c["model"] != "<synthetic>"}
    return calls, {i: (names.get(i, "unknown"), n) for i, n in results.items()}, bad


def total(call):
    return sum(call[label] for label, _ in FIELDS)


def grouped(calls, key):
    out = defaultdict(int)
    for call in calls.values():
        out[call[key]] += total(call)
    return sorted(out.items(), key=lambda kv: (-kv[1], kv[0]))


def report(calls, results, top):
    kinds = {label: sum(c[label] for c in calls.values()) for label, _ in FIELDS}
    tools = defaultdict(lambda: [0, 0])
    for name, chars in results.values():
        tools[name][0] += 1
        tools[name][1] += chars
    return {
        "replies": len(calls), "tokens": sum(kinds.values()), "by_kind": kinds,
        "by_model": grouped(calls, "model"), "by_thread": grouped(calls, "who"),
        "by_project": grouped(calls, "project")[:top], "by_session": grouped(calls, "session")[:top],
        "tool_results": [{"tool": n, "results": c, "est_tokens": chars // 4} for n, (c, chars)
                         in sorted(tools.items(), key=lambda kv: (-kv[1][1], kv[0]))[:top]],
    }


def show(r, days):
    whole = r["tokens"] or 1
    print(f"{r['tokens']:,} tokens in {r['replies']:,} model replies, last {days:g} days")
    for title, rows in (("By kind", list(r["by_kind"].items())), ("By model", r["by_model"]),
                        ("Main thread and subagents", r["by_thread"]), ("Top projects", r["by_project"]),
                        ("Top sessions", r["by_session"])):
        print(f"\n{title}")
        for name, n in rows:
            print(f"  {n:>14,}  {n * 100 / whole:5.1f}%  {name}")
    print("\nLargest tool results (tokens estimated as characters / 4, added once each)")
    for t in r["tool_results"]:
        print(f"  {t['est_tokens']:>14,}  {t['results']:>5} results  {t['tool']}")


def main(argv=None):
    ap = argparse.ArgumentParser(description="Show where tokens went in local Claude Code sessions.")
    ap.add_argument("--logs", default=default_logs())
    ap.add_argument("--days", type=float, default=7)
    ap.add_argument("--top", type=int, default=10)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    if not os.path.isdir(args.logs):
        print(f"session-cost: no log folder at {args.logs}", file=sys.stderr)
        return 2
    try:
        since = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=args.days)
        calls, results, bad = read_logs(args.logs, since)
    except (OSError, OverflowError, ValueError) as exc:
        print(f"session-cost: cannot read the logs: {exc}", file=sys.stderr)
        return 2
    if bad:
        print(f"session-cost: skipped {bad} unreadable lines", file=sys.stderr)
    r = report(calls, results, args.top)
    if args.json:
        print(json.dumps(r, indent=2))
    else:
        show(r, args.days)
    return 0


if __name__ == "__main__":
    sys.exit(main())
