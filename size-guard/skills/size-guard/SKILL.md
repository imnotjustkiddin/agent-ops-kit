---
name: size-guard
description: "Check a git repo for newly added or changed large files. Use before committing or pushing, or when adding a size check to CI."
---

# size-guard

It needs Python 3.10 or newer and no packages. It also needs git.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/size_guard.py" --repo . --committed --base origin/main
```

`--limit-mb 5` changes the 2 MB limit. A `.size-allowlist` file at the repo root allows chosen paths
(see `${CLAUDE_PLUGIN_ROOT}/size-allowlist.example`). Do not add a path to it without asking.

Exit 0 is a pass, 1 means a file is blocked, 2 means the check could not run.
For pre-commit use `--staged` without a base. For CI, copy `size_guard.py` into the repo, since the path above exists only on this machine.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
