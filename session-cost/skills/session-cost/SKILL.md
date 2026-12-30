---
name: session-cost
description: "Show where tokens went in local Claude Code sessions: by kind, model, project, session and large tool results. Use when the user asks what used their tokens or why they hit a limit."
---

# session-cost

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/session_cost.py" --days 7
```

`--top 20` shows longer lists and `--json` gives data. It reads logs on this machine only and prints
counts, never message text. Folder names can hold the user's name, so check before sharing the output.

Token counts are not money and not a plan limit. Do not turn them into a price from memory.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
