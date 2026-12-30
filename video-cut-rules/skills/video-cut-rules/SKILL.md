---
name: video-cut-rules
description: "Check a video cut list against word timings and refuse bad cuts before rendering. Use when making or editing a cut list from a transcript."
---

# video-cut-rules

It needs Python 3.10 or newer and nothing else.

Write the cut list and word timings like `${CLAUDE_PLUGIN_ROOT}/sample/good_cuts.json` and `${CLAUDE_PLUGIN_ROOT}/sample/words.json`, then:

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/video_cut_rules.py" cuts.json words.json
```

Exit 1 means do not render. Move each refused edge to a gap between words and run it again. Do not raise `--max-silence` or
`--tolerance` just to get a pass without asking first. It renders nothing.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
