---
name: support-safety-check
description: "Screen a customer support reply draft for private data, risk words and promises. Use before a person sends a reply."
---

# support-safety-check

It needs Python 3.10 or newer and nothing else.

Write the draft to a text file, then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/safety_check.py" draft.txt --allow help@yourshop.example
```

`HOLD` means show the user each flagged line and let them decide. Do not reword a draft only to get past the check. `PASS` means nothing matched; a person still reads it.
It does not send anything.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
