# writing-check

Find signs of machine writing, and check that a rewrite kept the facts.

## The problem

A draft can read as machine-written without its writer noticing. Fixing it can quietly change a number or a quote.

## What it does

`check` lists signs with the line and what to do. `compare` checks that numbers, links, quotes and names are the same in both files, and warns when negations or hedges changed. No model, no network.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install writing-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

Use `compare ORIGINAL REWRITE --strict` to fail on warnings such as changed negation. Read both texts before relying on meaning.

```console
$ python3 writing_check.py check sample_draft.md
FAIL sample_draft.md:1 ai-words: "testament, showcasing, vibrant, robust" (cluster of AI vocabulary: use plain words or a real detail)
warn sample_draft.md:1 dodging-is: "stands as a" (write is, are or has)
warn sample_draft.md:1 ing-tail: ", showcasing a" (-ing phrase stuck on the end: stop at the fact)
warn sample_draft.md:1 significance: "stands as a testament" (puffed-up importance: say what happened)
warn sample_draft.md:3 not-just-x: "It's not just a shelf, it's" ('not just X, but Y': say Y)
warn sample_draft.md:3 vague-attribution: "Experts say" (nameless source: name it or own the claim)
FAIL sample_draft.md:5 chat-talk: "I hope this helps" (chatbot talking to the person who asked: delete it)
FAIL sample_draft.md:5 chat-talk: "Would you like me to" (chatbot talking to the person who asked: delete it)
FAIL sample_draft.md:5 placeholder: "[your name]" (unfilled blank: fill it in or cut it)
$ python3 writing_check.py compare sample_original.md sample_rewrite.md
FAIL lost number: 40
FAIL added number: 45
FAIL lost quote: people bring back more than they take
FAIL added quote: People often bring back more
warn hedges dropped: may
warn hedges added: often
```

A FAIL exits 1. Warnings do not, unless you pass `--strict`. Code and quoted lines are skipped by `check`. Counts such as groups of three are only judged on 300 words or more, and the limits are our own choice. All sample text is made up.

## Credits

The signs follow Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) (CC BY-SA 4.0), summarized in our own words. Some pattern ideas come from [blader/humanizer](https://github.com/blader/humanizer) (MIT, Copyright (c) 2025 Siqi Chen). The code and regexes here are our own.

## What it does not catch

- It cannot tell who wrote something. People write these ways too, and bland machine text with no stock phrases passes.
- It knows English only, and only part of the Wikipedia list.
- `compare` does not read meaning. It misses a claim reworded into its opposite without a "not", two numbers that swapped places, numbers written as words, and a new name that only starts a sentence.
- `compare` can flag a harmless change, such as "20 percent" written as "20%".

## Tests

`python3 -m unittest`
