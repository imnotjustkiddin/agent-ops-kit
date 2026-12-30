#!/usr/bin/env python3
"""Claude Code PreToolUse hook: every subagent names its model on purpose.

A subagent started without a model usually inherits the caller's, which is often the biggest one. This hook blocks
that call and tells the caller how to choose. Install steps are in the README. Standard library only.

Settings come from the JSON file named in MODEL_PICK_CONFIG, else model_pick.json next to this script, else DEFAULTS:
  tools    exact names of the tools that must carry a `model`
  exempt   {argument: [values]}: a call with one of these values passes without a model. A plain name or list
           means subagent_type
  message  what the caller sees when it is blocked

Exit 2 blocks the call and shows the message to the model. If the event cannot be read the hook exits 1, which
Claude Code treats as an error that does not block: this hook saves money, so it fails open.
"""
import json
import os
import sys

DEFAULTS = {
    "tools": ["Agent", "Task"],
    "exempt": {"subagent_type": ["fork"]},  # a fork always runs on the caller's model
    "message": ("Pick the model on purpose. Send this call again with `model` set: a small model for lookups and "
                "searches, a mid model for code and routine edits, the largest only for hard judgment calls."),
}


def _as_list(value):
    return value if isinstance(value, list) else [value]


def clean(cfg):
    """Let one name stand for a list of one, so "fork" is never read as a set of letters."""
    exempt = cfg["exempt"]
    if not isinstance(exempt, dict):
        exempt = {"subagent_type": exempt}
    return {**cfg, "tools": _as_list(cfg["tools"]), "exempt": {k: _as_list(v) for k, v in exempt.items()}}


def load_config(path=None):
    path = path or os.environ.get("MODEL_PICK_CONFIG")
    beside = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model_pick.json")
    if not path and os.path.exists(beside):
        path = beside
    if not path:
        return dict(DEFAULTS)
    with open(path, encoding="utf-8") as f:
        user = json.load(f)
    unknown = sorted(set(user) - set(DEFAULTS))
    if unknown:
        raise ValueError("unknown config key(s): " + ", ".join(unknown))
    return clean({**DEFAULTS, **user})


def blocked(tool, args, cfg):
    if tool not in cfg["tools"]:
        return False
    if any(args.get(key) in values for key, values in cfg["exempt"].items()):
        return False
    model = args.get("model")
    return not isinstance(model, str) or model.strip().lower() in {"", "inherit"}


def main():
    try:
        event = json.load(sys.stdin)
        cfg = load_config()
        stop = blocked(event.get("tool_name") or "", event.get("tool_input") or {}, cfg)
    except Exception as exc:
        print(f"model-pick could not check this call, so it was allowed: {exc}", file=sys.stderr)
        return 1
    if stop:
        print(cfg["message"], file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
