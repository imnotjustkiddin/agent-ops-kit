# cited-answers

Ask a folder of pages a question. You get the line, with its page and line number, or "I don't know".

## The problem

An assistant that answers from memory can sound sure and be wrong, and you can't tell where the answer came from.

## The choice we made

Search only, with no model call. A line is shown when it, plus its headings and page name, covers most of the question's words. Otherwise the answer is "I don't know". The line is printed as written.

For a whole knowledge base, with owners, review dates and an exam, see [the knowledge-base kit](../kits/knowledge-base/). This is only the lookup.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install cited-answers --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

```console
$ python3 cited_answers.py sample_pages "Can staff refund without a manager?"
returns.md:5: Staff can refund up to $40 without asking a manager.
$ python3 cited_answers.py sample_pages "Do you sell gift cards?"
I don't know. No line in these pages covers the question.
```

It reads `.md` and `.txt` files. It exits 0 with an answer, 1 when it doesn't know and 2 when it can't run. `--need 1` asks for every word to match. `--top 1` shows one line.

## What it does not catch

- It matches words, not meaning. "Money back" won't find "refund".
- A matching line can still miss the point. "Not" and "except" are not understood, so read the line.
- It can't tell that a page is old or that two pages disagree.
- It reads one line at a time, so an answer split over two lines can be missed.
- It only knows simple English word endings.

## Tests

`python3 -m unittest`
