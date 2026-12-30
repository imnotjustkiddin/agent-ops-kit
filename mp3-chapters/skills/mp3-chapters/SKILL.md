---
name: mp3-chapters
description: "Writes chapter marks into an MP3 without re-encoding it. Use when adding chapters to a podcast episode."
---

# mp3-chapters

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/mp3_chapters.py" write episode.mp3 chapters.json --out tagged.mp3
python3 "${CLAUDE_PLUGIN_ROOT}/mp3_chapters.py" show tagged.mp3
```

Use a new output filename. Omitting --out changes the original. Chapter times must come from the real episode; do not guess them.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
