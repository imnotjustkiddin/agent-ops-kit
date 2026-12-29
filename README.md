# agent-ops-kit

Eight small tools that keep agents and scheduled jobs in bounds. Each one does a single job, such as stopping a bad send or picking the next ticket.

Written and maintained by Jake Hay. Each tool is short enough to read in one sitting. All sample data is made up.

## The tools

| Tool | What it does |
| --- | --- |
| [presend-gate](presend-gate/) | Checks an email sequence for format and spam problems before it goes out |
| [planner](planner/) | Picks which tickets a worker takes next, and says why it skipped the rest |
| [budget-ladder](budget-ladder/) | Picks the cheapest option that can do the job, and the budget with the most room |
| [voice-bank](voice-bank/) | Finds a person's own real lines by tag, so a draft can quote them word for word |
| [circuit-breaker](circuit-breaker/) | Stops a scheduled job that keeps failing for the same reason |
| [size-guard](size-guard/) | Fails a change that adds a large file to your git repo |
| [model-pick](model-pick/) | Claude Code hook: blocks a subagent that starts without a named model |
| [injection-guard](injection-guard/) | Claude Code hook: blocks a send to an address or link that came from fetched text |

## Quickstart

You need Python 3.10 or newer. The only package to install is PyYAML. From the folder you cloned:

```console
$ python3 -m venv .venv
$ . .venv/bin/activate
$ pip install -q -r requirements.txt
$ python3 run_tests.py
ok   budget-ladder: 10 tests
ok   circuit-breaker: 16 tests
ok   injection-guard: 22 tests
ok   model-pick: 8 tests
ok   planner: 6 tests
ok   presend-gate: 10 tests
ok   size-guard: 15 tests
ok   voice-bank: 7 tests
```

Then try one:

```console
$ cd presend-gate
$ python3 presend_gate.py sample_sequence.json --config gate.example.yaml
PASS
```

Each folder stands alone. Copy the one you want into your own project and read its README first. The size-guard tests also need `git`. The tools are built for macOS and Linux, not Windows.

## What's next

We'll add more tools as we clean them up. If something here breaks for you, open an issue.

## License

[MIT](LICENSE)
