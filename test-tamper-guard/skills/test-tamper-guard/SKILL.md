---
name: test-tamper-guard
description: "Check that a change did not delete or weaken tests or checks. Use before committing or merging code an agent wrote, or when adding the check to CI."
---

# test-tamper-guard

It needs Python 3.10 or newer and no packages. It also needs git.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/tamper_guard.py" --repo . --committed --base origin/main
```

Omit both options to use automatic local selection. Add `--protect 'scripts/check_*'` for check files that must not change.

On a FAIL, put the test or check back and fix the code. If the removal is truly right, say which and why, and let the user decide.
For pre-commit use `--staged` without a base. For CI, copy `tamper_guard.py` into the repo, since the path above exists only on this machine.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
