---
name: lead-intake
description: "Check a lead list for duplicates and opt-outs. Use before importing or adding leads to any send tool."
---

# lead-intake

It needs Python 3.10 or newer and nothing else.

Get the lead CSV (needs an `email` column; `name` or `first_name`/`last_name` and `company` help) and the opt-out CSV (`email` or `value` column). Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/lead_intake.py" leads.csv --optout optout.csv --existing crm.csv --out result
```

Import only `result/accepted.csv`. Exit 2 means nothing was checked, so import nothing. Never edit the opt-out file to get a lead through.
It misses nicknames and email aliases.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
