---
name: privacy-request-clock
description: "Work out due dates for data access and deletion requests. Use when logging or checking privacy requests. Not legal advice."
---

# privacy-request-clock

It needs Python 3.10 or newer and nothing else.

Keep a CSV with `id`, `received` (YYYY-MM-DD), `law`, and optional `extended` and `closed`. Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/privacy_clock.py" requests.csv
```

Exit 1 means something is late. Always tell the user this is not legal advice and that the dates need checking against the law that applies to them. Set `extended` only when the user says the requester was told.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
