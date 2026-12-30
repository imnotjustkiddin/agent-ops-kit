# video-cut-rules

Refuse a bad video cut before you spend time rendering it, and say why.

## The problem

A cut list made by a script or a model can clip a word, repeat footage, flash by too fast or sit in silence. You find out after the render.

## The choice we made

Check the cut list against word timings with plain code. Each cut is a part of the source to keep, in seconds.

| Rule | Refused when | Flag |
| --- | --- | --- |
| `mid-word` | a cut starts or ends inside a word | `--tolerance` (0.02) |
| `too-short` | a cut is shorter than the minimum | `--min-length` (1.0) |
| `overlap` | two cuts use the same footage | |
| `dead-air` | a cut holds a longer stretch with no words | `--max-silence` (1.2) |
| `bad-times` | a cut has no valid start and end | |

It renders nothing.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install video-cut-rules --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

```console
$ python3 video_cut_rules.py sample/good_cuts.json sample/words.json
PASS: 2 cut(s)
$ python3 video_cut_rules.py sample/bad_cuts.json sample/words.json
REFUSE cut 1 [mid-word]: ends at 1.2s inside 'plant' (0.9 to 1.4)
REFUSE cut 2 [mid-word]: starts at 1s inside 'plant' (0.9 to 1.4)
REFUSE cut 2 [dead-air]: 1.90s of silence from 2.1s
REFUSE cut 2 [overlap]: cuts 1 and 2 share footage
REFUSE cut 3 [too-short]: 0.40s, minimum 1s
5 problem(s): do not render
```

Exit 0 means every cut passes, 1 means a cut is refused, 2 means bad input.

## Limits

- It is only as good as your word timings. Wrong timings give wrong answers.
- It never listens to the audio. Music, laughter or a demonstration with no words counts as dead air.
- A clean pause between words can still cut a sentence or an idea in half.
- It does not check the picture: jumps, blinks or framing.
- A repeated take passes if the two cuts use different footage.

## Tests

`python3 -m unittest`
