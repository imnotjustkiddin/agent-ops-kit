# jump-cut-audio

Overlap speech across cuts so jump cuts sound smooth, and flag cuts that clip a word.

## The problem

Cutting a recording and butting the parts together can click or dip to silence at every join, and a cut placed a little early eats the end of a word.

## What it does

`check` names every cut edge that falls inside a word. `join` rebuilds the sound from the source with an equal-power overlap centred on each cut. The overlap borrows only the silence around a cut, so it does not bring back a dropped word. The output lasts as long as the parts you kept, so it stays in step with a video cut at the same times.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install jump-cut-audio --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages. ffmpeg is optional, for input that is not a 16-bit WAV.

## Run it

Choose a new output path. Existing files are refused.

```console
$ python3 make_sample.py
sample.wav
$ python3 jump_cut_audio.py join sample.wav sample_cuts.json --words sample_words.json --out joined.wav
joined.wav: 1.35s, 1 joins, 0 with no room to overlap, 0 clipped words
$ python3 jump_cut_audio.py check sample_bad_cuts.json sample_words.json
CLIPPED part 0 cut-out at 0.3s is inside "one"
2 parts, 1 clipped words
```

`CUTS.json` lists the parts to keep, in seconds. `WORDS.json` lists `text`, `start` and `end` for every word in the source, from any transcription tool. `--hard` writes plain cuts so you can compare by ear. The sample is made-up tones, not speech.

## What it does not catch

- It trusts your word times. If the transcript is wrong or misses a word, so is the check.
- It only sees words. A cut through a laugh or a breath is not flagged.
- It does not choose the cuts, remove noise, match loudness or touch the picture.
- It holds the whole file in memory and runs in plain Python, so long recordings are slow.
- A level change between two takes can still be heard.

## Tests

`python3 -m unittest`
