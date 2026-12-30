# privacy-request-clock

Due dates for data requests from a simple file.

**This is not legal advice.** It is a reminder. Ask a lawyer which laws and dates apply to you.

## The problem

A request to see or delete data arrives in an inbox, the clock starts, and nobody writes the date down.

## The choice we made

Keep one CSV with `id`, `received`, `law`, and optionally `extended` (yes) and `closed` (a date). The script works out each due date and sorts open requests by it.

| Law | First deadline | With an extension |
| --- | --- | --- |
| `gdpr` | 1 calendar month | 3 months from receipt |
| `ccpa` | 45 days | 90 days from receipt |

Change these or add a law with `--rules rules.json`, in the form `{"name": {"unit": "days", "first": 30, "extended": 60}}`. A law with no rule is an error. Use ids, not names, so the file holds no personal data.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install privacy-request-clock --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

```console
$ python3 privacy_clock.py sample_requests.csv --today 2026-03-02
LATE         R-1  gdpr  due 2026-02-28  (-2 days)
open         R-2  ccpa  due 2026-03-27  (25 days)
open         R-3  gdpr  due 2026-04-05  (34 days)
closed       R-4  ccpa  due 2026-02-16
4 request(s), 1 late. Not legal advice.
```

## What goes wrong without it

The date is found after it has passed.

## What it does not catch

It does not move a date that lands on a weekend or holiday, so it may show a date earlier than the one the law allows. It does not track the confirmation some laws require soon after receipt, pauses while you check identity, or the notice you must send to take an extension. It trusts the dates you type.

## Tests

`python3 -m unittest`
