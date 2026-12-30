---
name: contrast-check
description: "Check colour contrast of CSS or colour pairs against WCAG AA. Use after writing or changing colours in a page, app theme or design."
---

# contrast-check

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/contrast_check.py" path/to/styles.css
python3 "${CLAUDE_PLUGIN_ROOT}/contrast_check.py" --pair "#777777" "#ffffff"
```

Read the SKIP lines and check those pairs with `--pair`, using the colour actually behind the text. A pass covers only what was checked, so say how many were skipped.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
