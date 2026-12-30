---
name: release-check
description: "Make or check a go or no-go sheet for a release. Use before shipping, deploying or publishing a version."
---

# release-check

It needs Python 3.10 or newer and PyYAML. Copy `${CLAUDE_PLUGIN_ROOT}/checklist.example.yaml` into the project and edit it with the user.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/release_check.py" new checklist.yaml 2.4.0 sheet.yaml
python3 "${CLAUDE_PLUGIN_ROOT}/release_check.py" check checklist.yaml sheet.yaml --commit "$(git rev-parse HEAD)"
```

Exit 0 is GO, 1 is NO-GO, 2 means a file can't be used.
Mark an item `pass` only when you ran the check or the user told you the result, and put what shows it in `proof`.
Leave everything else `unknown`. Never edit the checklist to turn a NO-GO into a GO.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
