---
name: prompt-budget
description: "Check that prompt files have not grown past their saved size. Use after editing prompts, CLAUDE.md, skills or agent files, or when adding a size check to CI."
---

# prompt-budget

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/prompt_budget.py"
```

With no baseline yet, save one in the user's project: `--write 'prompts/*.md'` (quote the glob).
When a file fails, shorten it first. Only run `--write` to accept the growth if the user agrees.

Exit 0 is within budget, 1 is over, 2 means the check could not run.
For CI, copy `prompt_budget.py` into the repo, since the path above exists only on this machine.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
