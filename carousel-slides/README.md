# carousel-slides

Check a slide spec, then render it to slide images.

## The problem

Slides made by hand or by an agent often carry too many words, faint text or a line that runs off the edge. It is cheaper to catch that before looking.

## What it does

`lint` checks the slide count, words per slide, color contrast (4.5 to 1), fit inside the margins, repeated titles, unknown fields and placeholders. `render` runs the same checks, then writes one SVG per slide, and a PNG too with `--png`. No brand, logo or bundled font.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install carousel-slides --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages. `--png` also needs Google Chrome or Chromium; set `CHROME` to its path if it is not found.

## Run it

Choose a new output path. Existing files are refused.

```console
$ python3 carousel_slides.py lint sample_spec.json
PASS
$ python3 carousel_slides.py render sample_spec.json --out out
out/01.svg
out/02.svg
out/03.svg
out/04.svg
```

A spec is a `slides` list of `title`, `text` and `footer`. You can also set `size` (default 1080 by 1350), `margins`, `colors` (`background`, `text`, `accent`), `font` and `limits` (`min_slides`, `max_slides`, `max_words`). The sample is made up.

## What it does not catch

- Fit is estimated from letter widths, not measured. A wide font can still overflow, so look at the pictures.
- It does not check that the words are true or good.
- Text only: no photos or logos. Long words are not hyphenated, and right-to-left text is not handled.
- The default margins are a starting point. Check them against the app you post to.

## Tests

`python3 -m unittest`
