---
name: presend-gate
description: "Check an email sequence for format and spam problems. Use before sending or scheduling an email sequence."
---

# presend-gate

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`.

Write the sequence to a JSON file: `{"steps": [{"subject": "...", "body": "..."}]}`. Then run:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/presend_gate.py" sequence.json --config gate.yaml
```

`--config` is optional. `${CLAUDE_PLUGIN_ROOT}/gate.example.yaml` shows the keys.

Exit 0 and `PASS` means the format checks passed. Any `FAIL` line means do not send. Fix the step and run it again.
The subject and body both count for banned words and the first-message link rule. Check separately that the message is true, wanted and legal to send.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
