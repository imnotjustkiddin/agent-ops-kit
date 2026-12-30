---
name: grade-to-a-plus
description: "Grade a piece of work against a score sheet with two separate graders and pick the next fix. Use when asked to grade something or get it to A+."
---

# grade-to-a-plus

It needs Python 3.10 or newer and no packages.

1. Before grading, write `sheet.json` like `${CLAUDE_PLUGIN_ROOT}/sample_sheet.json`: `builder`, then rows with `id`, `weight`, `bad`, `baseline`, `great`.
2. Start two new agents that did not build the work and can't see each other's file. Each writes a file like `${CLAUDE_PLUGIN_ROOT}/sample_grader_one.json`. Name a model for each.
3. Run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/grade.py" sheet.json one.json two.json
```

4. Fix the named row, then grade again with new graders.

Never write a grade for your own work, and never change the sheet to raise a grade without saying so.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
