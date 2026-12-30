---
name: suppression-merge
description: "Merge unsubscribe and do-not-contact exports into one opt-out list. Use before a send or when syncing tools."
---

# suppression-merge

It needs Python 3.10 or newer and nothing else.

Ask for a CSV export of the opted-out people from each tool, plus the last merged list if there is one. Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/suppression_merge.py" one.csv two.csv --out optout.csv
```

Every row is treated as an opt-out, so do not pass a full contact list. Show the user each `NOT READ` line: it may be a real opt-out. Only exit 0 permits import. On any error preserve the previous list.
Never remove an entry from the list.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
