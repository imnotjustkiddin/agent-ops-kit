# mp3-chapters

Write chapter marks into an MP3 without re-encoding it.

## The problem

Many podcast apps read a chapter list from the file itself. Adding one should not mean encoding the audio again.

## What it does

It writes ID3v2 `CHAP` and `CTOC` frames from a JSON list, keeps your other tags, replaces old chapters and checks that the audio bytes did not change. Use `--out` for a new file. Omitting it rewrites the original through a temporary file.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install mp3-chapters --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

```console
$ python3 make_sample.py
sample.mp3
$ python3 mp3_chapters.py write sample.mp3 sample_chapters.json --out tagged.mp3
tagged.mp3: 3 chapters written, audio unchanged
$ python3 mp3_chapters.py show tagged.mp3
    0.00     1.20  Hello
    1.20     2.40  Seed shelf
    2.40     3.00  Goodbye
```

The JSON is `{"chapters": [{"startTime": 0, "title": "Intro"}]}` with times in seconds, the same two fields as the podcast namespace chapters file. The sample is silence.

## What it does not catch

- It does not check that a time matches what is said there.
- It refuses ID3v2.2, and tags with unsynchronisation, an extended header or a footer.
- It works on MP3 (Layer III) only. Length is read from the frame headers, so a damaged file can give a wrong last end time.
- Some players ignore chapters or cache the old file. Try the apps you care about.

## Tests

`python3 -m unittest`
