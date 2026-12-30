# planner

Pick which tickets a worker takes next.

## The problem

Work waited for a person to say what comes next.

## The choice we made

A short script reads the open tickets and picks the next few by priority, then age. It's plain code, so the same tickets always give the same plan. It prints a reason for every ticket it skips and lists ready tickets that have to wait.

A ticket is skipped when it:

- doesn't have the candidate label
- has a skip label, such as `human-only`
- has no `done_when` line, which says how you'd know the work is finished
- is on hold until a later date
- has used up its attempts

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install planner --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

```console
$ python3 planner.py sample_tickets.json --config planner.example.yaml
skip T-3: label human-only
skip T-4: no done_when line
skip T-5: attempts used
start T-1
start T-2
start T-6
wait T-7: over the cap of 3
```

Every rule is set in `planner.example.yaml`. Set `require_done_when: false` to drop that one.

## What broke for us

Vague tickets, like "look into X", were picked up and never finished. Asking for a line you can check fixed most of it.

## Limits

It only makes the list. Your own code has to load the tickets, start the work and count the attempts. It checks that a `done_when` line is there, not that it's a good one. A `wait` line means the ticket is eligible and did not fit within this run’s cap.

## Tests

`python3 -m unittest`
