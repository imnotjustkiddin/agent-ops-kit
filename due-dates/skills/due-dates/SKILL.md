---
name: due-dates
description: "Check which obligations, filings and renewals are due or overdue, by owner. Use when asked what is coming up or late, or when adding a renewal or deadline."
---

# due-dates

It needs Python 3.10 or newer and PyYAML. The user's dates live in their own YAML file; copy `${CLAUDE_PLUGIN_ROOT}/dates.example.yaml` to start one.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/due_dates.py" dates.yaml
```

Exit 0 means nothing needs attention, 1 means something does, 2 means the file is bad.
Never invent a due date or a proof. Set `done_through` only when the user gives you the proof.
It is a reminder, not tax or legal advice.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
