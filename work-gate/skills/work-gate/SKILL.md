---
name: work-gate
description: "Check for new work with plain code before calling a model. Use when a scheduled or looping agent job often wakes up to nothing, or when adding a gate to a cron job."
---

# work-gate

It needs Python 3.10 or newer and PyYAML. Copy `${CLAUDE_PLUGIN_ROOT}/gates.example.yaml`, name your gates, then:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/work_gate.py" run gates.yaml inbox -- your-command
```

`run` starts the command only when there is work. `check` exits 0 for work, 1 for none and 2 when it could not look.
Treat 2 as a fault to report, not as "no work". Executable checks require explicit `--allow-command` and trusted config. They run as argument lists without a shell.
For cron or CI, copy `work_gate.py` into your project, since the path above exists only on this machine.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
