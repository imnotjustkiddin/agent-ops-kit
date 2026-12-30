---
name: planner
description: "Pick which tickets to work on next from a list, with a reason for each skip. Use when choosing the next tickets."
---

# planner

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`.

Write the open tickets to a JSON list. Each one looks like
`{"key": "T-1", "priority": "High", "labels": ["candidate"], "age_days": 3, "attempts": 0, "done_when": "The page loads"}`,
with an optional `"hold_until": "2030-01-01"`. Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/planner.py" tickets.json --config planner.yaml
```

`--config` is optional. `${CLAUDE_PLUGIN_ROOT}/planner.example.yaml` shows the keys.

Start only the tickets on `start` lines, and report the `skip` reasons. The script makes the list only. It does not load tickets or count attempts.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
