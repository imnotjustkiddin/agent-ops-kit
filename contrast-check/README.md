# contrast-check

Check that text colours can be read on their backgrounds.

## The problem

Light grey text looks fine on a good screen in a dim room. Many people can't read it.

## The choice we made

Work out the WCAG contrast ratio for each CSS rule that sets both `color` and a background, or for pairs you give it. Text needs 4.5:1. Large text and non-text marks need 3:1. What it can't work out, it lists as SKIP instead of guessing.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install contrast-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

```console
$ python3 contrast_check.py sample.css
OK   sample.css body: #1f2430 on #ffffff is 15.51:1, needs 4.5:1
FAIL sample.css .hint: #9aa0a6 on #ffffff is 2.64:1, needs 4.5:1
OK   sample.css .button: white on rgb(0, 90, 180) is 6.72:1, needs 4.5:1
SKIP sample.css .overlay: see-through colour, so the real colour depends on what is behind
OK   sample.css @media (prefers-color-scheme: dark) body: #e8e8e8 on #14161a is 14.78:1, needs 4.5:1
4 checked, 1 failed, 1 skipped
$ python3 contrast_check.py --pair "#767676" "#fff"
OK   pair: #767676 on #fff is 4.54:1, needs 4.5:1
1 checked, 0 failed, 0 skipped
```

It exits 0 on a pass, 1 on a fail and 2 when nothing could be checked. `--large` uses 3:1 for everything in that run.

## What it does not catch

- Only rules that set both colours themselves. It doesn't follow the cascade, so inherited backgrounds are missed. Use `--pair` for those.
- It doesn't know font sizes, so it uses 4.5:1 unless you pass `--large`.
- Gradients, images, see-through colours, most colour names, `oklch` and other newer formats are skipped.
- It reads plain CSS, not Sass, inline styles or utility classes.
- Contrast is one part of accessibility, not all of it.

## Tests

`python3 -m unittest`
