# voice-bank

Find a person's own real lines, so a draft can quote them word for word.

## The problem

Drafts written in a person's voice drifted into generic prose.

## The choice we made

We keep a bank of lines the person really said or wrote, each with a few tags. The writer searches it, then quotes a line exactly or not at all. If nothing matches, the tool says so and doesn't offer the nearest thing.

It's a CSV file and a word match. No model, no network.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install voice-bank --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

```console
$ python3 voice_bank.py search --tags habits
4: Start smaller than you think you should.
2: Ten calm minutes at the desk beat an hour I dread.
$ python3 voice_bank.py search --brief "a post about reading your draft out loud"
3: Read it out loud. Your ear finds what your eye skips.
$ python3 voice_bank.py search --tags cooking
no matching line: write it plainly, do not invent a quote
```

Line 4 comes first because line 2 has been used before. It exits 1 when nothing matches.

To use your own bank, pass `--bank my_lines.csv`. The columns are `id`, `text`, `tags` (split with semicolons) and `use` (where you used it, or empty). The sample bank is made up.

## What broke for us

Describing the style didn't hold. Real lines did.

## Limits

Brief searches match shared words in any script and ignore capitalization. They keep accents, so "café" and "cafe" are separate words. "Read" and "reading" are separate too. It can't check that a line is real or that its author is happy to be quoted, so ask them first. It doesn't stop a writer from changing a line after finding it.

## Tests

`python3 -m unittest`
