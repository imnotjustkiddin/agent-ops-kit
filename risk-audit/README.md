# risk-audit

Fail an agent job that reads private data, reads text from strangers and can send, with no guard.

## The problem

A job with all three can be told, by an email or a web page it reads, to send your data somewhere. Simon Willison named this mix [the lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/). The idea is his.

## The choice we made

Write down each job's three answers in one file and check it in CI. A missing answer fails. A job with all three passes only with a named guard: `approval`, `recipients`, `split` or `sandbox`, plus a note. "The prompt says be careful" is not one of them.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install risk-audit --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

See `jobs.example.yaml` for the format.

```console
$ python3 risk_audit.py jobs.example.yaml
ok       weekly-numbers: no outside_text
guarded  inbox-reply-drafts: approval: saves drafts only; a person sends each one
FAIL     review-answers: has private data, outside text and can send, with no guard
FAIL     news-digest: say what these are, with [] for none: private_data
2 of 4 jobs failed
```

It exits 0 when no job fails, 1 when one does and 2 when the file can't be used.

## What it does not catch

- Anything you leave out or get wrong. It reads your list, not your code, prompts or permissions.
- Whether a guard exists or works.
- Jobs missing from the file.
- Two jobs that pass data to each other, where no single one has all three.
- Harm that needs no sending, such as deleting or changing records.

## Tests

`python3 -m unittest`
