# follow-up-timing

Gives each contact's next touch date, counting only the days you send on.

## The problem

Follow-up dates done in your head drift. Notes land on a Sunday or a holiday, or two days after the last one.

## The choice we made

The dates are worked out in code from two facts: when you last wrote, and how many notes went unanswered. `gaps` counts send days, so weekends and the dates you list are not counted.

| Key | Default | What it means |
| --- | --- | --- |
| `gaps` | `[3, 5, 10]` | send days to wait after unanswered note 1, 2, 3. After the last one the status is `stop` |
| `skip_weekdays` | `["sat", "sun"]` | weekdays you never send on |
| `skip_dates` | none | single dates, or ranges such as `2026-12-24..2027-01-01` |

The status is `wait`, `due`, `overdue` or `stop`. An unknown key is an error, so a typo can't drop your holidays.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install follow-up-timing --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

```console
$ python3 follow_up.py sample_contacts.csv --config timing.example.json --today 2026-12-14
name,last_touch,touches,next_touch,status
Ana,2026-12-18,1,2026-12-23,wait
Bo,2026-12-01,2,2026-12-08,overdue
Cy,2026-11-02,4,,stop
Dee,2027-01-06,1,2027-01-11,wait
```

## What goes wrong without it

People chase too soon, forget to chase, or never stop.

## What it does not catch

It knows no holidays until you list them. It does not know whether someone replied or opted out, so remove those people first. It works in whole dates with no time zones.

## Tests

`python3 -m unittest`
