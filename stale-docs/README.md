# stale-docs

Raises an alarm when a living document is too old.

## The problem

A page of answers or prices keeps being quoted long after it stopped being true. Nothing about the page shows its age.

## The choice we made

Each document gets an owner and an age limit. The age comes from a review line in the page, or from its last git commit, never from the file's write time. A page with no readable date fails, the same as an old one.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install stale-docs --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

See `docs.example.yaml`.

```console
$ python3 stale_docs.py docs.example.yaml --today 2026-03-01
fresh   Refund answers (sam): 9 days old, limit 30
stale   Price list (rui): 151 days old, limit 90
unknown Onboarding steps (sam): no `Last reviewed: YYYY-MM-DD` line
fresh   Team wiki home (rui): 45 days old, limit 60
2 of 4 document(s) fresh
```

For a page kept outside the repo, write its last change as `updated:`, or have a script of yours fill it in. With `date_from: git` in CI, fetch the full history, or every file can look new.

## What it does not catch

- A fresh date on a wrong page. It checks age, not truth.
- A review date bumped without a review.
- With `date_from: git`, any commit counts, even a spelling fix.
- It does not fetch web or wiki pages, and it sends no messages.

## Tests

`python3 -m unittest`
