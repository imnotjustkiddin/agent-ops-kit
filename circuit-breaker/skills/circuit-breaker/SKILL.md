---
name: circuit-breaker
description: "Run a scheduled job behind a circuit breaker that stops repeat failures. Use when setting up or checking a scheduled job that may keep failing."
---

# circuit-breaker

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`. It runs on macOS and Linux.

Put it in front of the job's command:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/breaker.py" run --job my-job --state-dir /path/to/state -- <command>
python3 "${CLAUDE_PLUGIN_ROOT}/breaker.py" status --state-dir /path/to/state
```

Add `--timeout 600` to stop a long run, `--config breaker.yaml` for your own causes (see `${CLAUDE_PLUGIN_ROOT}/breaker.example.yaml`),
and `--force` to run once after a fix. Exit 75 means the run was held.

The path above changes when the plugin updates. For cron or another scheduler, copy `breaker.py` into the project and point the job at the copy.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
