---
name: follow-up-timing
description: "Work out when to follow up with each contact, skipping weekends and holidays. Use when planning or checking follow-ups."
---

# follow-up-timing

It needs Python 3.10 or newer and nothing else.

Write a CSV with `name`, `last_touch` (YYYY-MM-DD) and `touches` (unanswered so far). Leave out anyone who replied or opted out. Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/follow_up.py" contacts.csv --config timing.json
```

`--config` is optional; `${CLAUDE_PLUGIN_ROOT}/timing.example.json` shows the keys. Without it no holidays are skipped, so say so.
Write only to `due` and `overdue`. Never write to `stop`.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
