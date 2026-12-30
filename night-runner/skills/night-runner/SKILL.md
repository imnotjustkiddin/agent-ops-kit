---
name: night-runner
description: "Run a list of unattended jobs from one file, with a lock, timeouts, a log and a stop after repeated failures. Use when setting up or checking jobs that run overnight or on a schedule."
---

# night-runner

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`. It runs on macOS and Linux.

Write a jobs file (start from `${CLAUDE_PLUGIN_ROOT}/sample/jobs.yaml`), then:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/night_runner.py" run jobs.yaml          # dry run
python3 "${CLAUDE_PLUGIN_ROOT}/night_runner.py" run jobs.yaml --go     # run
python3 "${CLAUDE_PLUGIN_ROOT}/night_runner.py" reset jobs.yaml JOB    # after a fix
```

Show the dry run and get a yes before the first `--go`. Exit 75 means a run is already going.

The path above changes when the plugin updates. For cron or another scheduler, copy `night_runner.py` into the project and point the scheduler at the copy.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
