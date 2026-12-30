---
name: publish-desk
description: "Check scheduled posts for errors, duplicates and daily caps before anything is sent. Use when queueing or approving posts."
---

# publish-desk

It needs Python 3.10 or newer and PyYAML. If `import yaml` fails, ask before installing: `python3 -m pip install "PyYAML>=6.0,<7"`. It runs on macOS and Linux.

Copy `${CLAUDE_PLUGIN_ROOT}/sample/desk.yaml`, set the channels, and write the queue like `${CLAUDE_PLUGIN_ROOT}/sample/queue.json`. Then:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/publish_desk.py" queue.json --config desk.yaml --outbox outbox.jsonl        # dry run
python3 "${CLAUDE_PLUGIN_ROOT}/publish_desk.py" queue.json --config desk.yaml --outbox outbox.jsonl --go   # write the outbox
```

Before any handoff, verify media paths stay under the queue folder and the sender checks media_sha256. Show the dry run first. Fix refused posts in the queue; do not edit the outbox to get around a refusal. It sends nothing itself.
To pause, set `paused: true` or create `outbox.jsonl.pause`.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
