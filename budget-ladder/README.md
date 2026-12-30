# budget-ladder

Pick the cheapest option that can do the job, and the budget with the most room.

## The problem

Every job ran on the most expensive option by habit.

## The choice we made

**A ladder.** List your options from cheapest to dearest: a plain script first, the largest model last. Then name the lowest rung each kind of work needs. A job takes that rung. If it's out, the job moves up, never down.

**A pace line.** You can split your spending into weekly budgets, such as one per project. The pace line is the share of the week that's gone, plus a small margin. The budget furthest under its line goes next. If they're all over, nothing starts.

A budget with no usage reading is skipped. Not knowing isn't the same as empty.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install budget-ladder --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

```console
$ python3 budget_ladder.py pick-model --config ladder.example.yaml --need lookup
small-model
$ python3 budget_ladder.py pick-model --config ladder.example.yaml --need bulk-check --unavailable local-model
small-model
$ python3 budget_ladder.py pick-budget --config ladder.example.yaml --usage sample_usage.json --week-elapsed 0.5
budget-b
$ python3 budget_ladder.py pick-budget --config ladder.example.yaml --usage sample_usage.json --week-elapsed 0.05
none: every budget is over its pace line or has no usage reading
```

It exits 1 when there's nothing to pick.

## What goes wrong without it

With no pace line, a weekly budget can be gone by midweek and you find out when work stops.

## Limits

You decide which rung each kind of work needs. The tool doesn't judge quality, and it doesn't fetch usage for you.

## Tests

`python3 -m unittest`
