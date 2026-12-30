---
name: writing-check
description: "Finds signs of machine writing and checks that a rewrite kept the facts. Use before sending a draft, or after rewriting one."
---

# writing-check

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/writing_check.py" check draft.md
python3 "${CLAUDE_PLUGIN_ROOT}/writing_check.py" compare original.md rewrite.md
```

Exit 1 means something must be fixed. Fix every FAIL. Read each warn in place and keep it if the writer would say it. Rewrite only flagged passages and never invent a detail. Save the original first, then run `compare`. A clean result does not prove a person wrote it, so never say it does.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
