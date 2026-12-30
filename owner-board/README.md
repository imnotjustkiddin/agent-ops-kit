# owner-board

A read-only local page of jobs, decisions, dates and spend that shows what is stale.

## The problem

A dashboard that shows the last good number looks healthy after the job behind it has stopped.

## The choice we made

A few plain JSON files go in and one HTML page comes out. Nothing shows as fine without evidence: a missing file or field is UNKNOWN, and a job that has not run in time is STALE. There is no server, no network and no script, and all text from your files is escaped.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install owner-board --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

Choose a new output path. Existing files are refused.

```console
$ python3 board.py sample --out board.html --now 2026-03-02T09:00:00Z
wrote board.html: 8 item(s) need a look
```

On the sample, the Jobs table reads:

| State | Line |
| --- | --- |
| FAILED | Feed check: last run 2026-03-02 08:00 UTC, expected every 4 h |
| STALE | Weekly report: last run 2026-02-16 09:00 UTC, expected every 170 h |
| UNKNOWN | Invoice sync: last run unknown, expected every 24 h |
| OK | Nightly backup: last run 2026-03-02 02:00 UTC, expected every 26 h |

| File | Holds |
| --- | --- |
| `jobs.json` | `name`, `last_run`, `every_hours`, `result` (`ok` or `failed`) |
| `decisions.json` | `question`, `since` |
| `dates.json` | `what`, `date`. Marked DUE within 30 days, then OVERDUE |
| `spend.json` | `as_of`, `currency`, `budget`, and `items` of `name` and `amount`. STALE after 35 days |

Times are ISO 8601 and read as UTC if they have no offset. Exit 0: nothing needs you. 1: something does. 2: no page was written.

## What it does not catch

- A wrong value. If a file says a job ran, the page believes it.
- A job, date or cost you never listed.
- Time passing after the build. The page does not refresh, so check the built time and rebuild on a schedule.
- If a rebuild fails, the old page stays.
- Spend is one total in one currency. It converts nothing.
- The page is a plain file. Anyone who can read it sees what you put in.

## Tests

`python3 -m unittest`
