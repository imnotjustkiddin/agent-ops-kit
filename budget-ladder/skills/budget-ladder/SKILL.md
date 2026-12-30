---
name: budget-ladder
description: "Pick the cheapest model or tool that can do a job, or the budget with the most room. Use when choosing what to run a job on."
---

# budget-ladder

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`.

It needs a config file. Copy `${CLAUDE_PLUGIN_ROOT}/ladder.example.yaml` and edit it with the user's own options.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/budget_ladder.py" pick-model --config ladder.yaml --need lookup
python3 "${CLAUDE_PLUGIN_ROOT}/budget_ladder.py" pick-model --config ladder.yaml --need bulk-check --unavailable local-model
python3 "${CLAUDE_PLUGIN_ROOT}/budget_ladder.py" pick-budget --config ladder.yaml --usage usage.json --week-elapsed 0.5
```

`usage.json` is the share of the week each budget has used, such as `{"budget-a": 0.4}`. Get real readings; do not make them up.
Exit 1 means there is nothing to pick, so do not start the job.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
