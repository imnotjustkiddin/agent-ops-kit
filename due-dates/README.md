# due-dates

A calendar of obligations and renewals that warns by owner.

## The problem

Renewals and filings sit in heads and inboxes. The reminder arrives after the date to cancel has passed, or nobody knows whose job it was.

## The choice we made

One plain file holds every date with an owner. A renewal you might cancel counts down to the last day you can act, not the renewal day. Nothing is done until there is proof, and a missed date keeps showing until it is.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install due-dates --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

See `dates.example.yaml`.

```console
$ python3 due_dates.py dates.example.yaml --today 2026-03-01
rui
  DUE     Design tool yearly renewal: act by 2026-03-16 (in 15 day(s)), renews 2026-04-15
sam
  OVERDUE Sales tax return: act by 2026-02-20 (9 day(s) late)
2 of 3 item(s) need attention on 2026-03-01
```

To close one, set `done_through` to its due date and `proof` to a link or a saved file. The tool never edits your file. Add `--owner sam` for one person, or `--json` for data. Run it daily from cron or CI and send the output where people will see it.

## What it does not catch

- A date you never wrote down, or wrote down wrong. It checks no authority.
- Proof that proves nothing. It only checks that a file exists or that the text is a web link. Links are not opened.
- Weekends and holidays. It does not move a date to a working day.
- Rules such as "the third Friday". Repeats are monthly, quarterly or annual from the first date.
- It sends no messages.
- It is a reminder, not tax or legal advice.

## Tests

`python3 -m unittest`
