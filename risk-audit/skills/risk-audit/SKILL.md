---
name: risk-audit
description: "Check a list of agent jobs for the risky mix of private data, outside text and the power to send. Use when adding or changing a scheduled agent job, or when asked whether an agent setup can leak data."
---

# risk-audit

It needs Python 3.10 or newer and PyYAML.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/risk_audit.py" jobs.yaml
```

Write `jobs.yaml` in the user's project (format: `${CLAUDE_PLUGIN_ROOT}/jobs.example.yaml`). Fill each
job from what it can really do: read its tools, permissions, scripts and prompt. A web request or a
shared file counts as a way to send. When unsure, list it.

Never mark a guard that does not exist in code or settings. A line in a prompt is not a guard.
Exit 0 is a pass, 1 means a job failed, 2 means the file could not be used.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
