---
name: jump-cut-audio
description: "Overlaps speech across cuts so jump cuts sound smooth, and flags clipped words. Use when cutting a talking recording."
---

# jump-cut-audio

It needs Python 3.10 or newer. ffmpeg is needed only for input that is not 16-bit WAV.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/jump_cut_audio.py" check cuts.json words.json
python3 "${CLAUDE_PLUGIN_ROOT}/jump_cut_audio.py" join talk.wav cuts.json --words words.json --out joined.wav
```

`cuts.json` lists the parts to keep, in seconds. `words.json` holds word times from a transcript. Without word times the overlap can bring back cut words, so pass them. Exit 1 means a cut lands inside a word. Listen to the result.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
