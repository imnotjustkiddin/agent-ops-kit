# work-gate

Checks with plain code whether there is work before you pay for a model to look.

## The problem

A job that wakes a model every hour pays for every hour, including the ones with nothing to do.

## The choice we made

A short script answers "is there work?" first. It looks for new or changed files, new lines in a log, output from a command, or a set day. The model runs only on a yes. If the run fails, the work stays marked as waiting. If the check itself can't run, it says so and exits 2, so a broken gate never looks like a quiet day.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install work-gate --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

A configured command is executable code. Supply `--allow-command` only after reviewing it, including for `check` and `mark`. Prefer an argument list such as `[cat, inbox.txt]`. Here the command must exit 0 and print output to signal work. No shell expansion occurs.

Gates live in a YAML file. See `gates.example.yaml`.

```console
$ demo=$(mktemp -d)
$ python3 work_gate.py run gates.example.yaml inbox --state "$demo/state.json" --today 2026-03-03 -- echo "model would run now"
WORK inbox: 1 new or changed file(s): sample/drop/note.txt; 2 new line(s) in sample/leads.csv
model would run now
$ python3 work_gate.py run gates.example.yaml inbox --state "$demo/state.json" --today 2026-03-03 -- echo "model would run now"
SKIP inbox: nothing to do
```

`--today` is only there so the example reads the same on any day. In real use, leave it off:

```
*/30 * * * * cd /path/to/project && python3 work_gate.py run gates.yaml inbox -- ./triage.sh
```

It remembers what it saw in `gates.yaml.state.json`. Keep that file out of git.

## What it does not catch

- Work you did not describe. A gate only knows its own checks.
- A deleted file, or a line edited in place. `new_lines` counts non-blank lines.
- A file rewritten with the same size and write time.
- Two runs of one gate at the same moment. Both can see the same work. Use a lock such as `flock` if that matters.
- A command that exits 0 after failing. The work is then marked as done.
- `check` alone never remembers anything. Use `run`, or call `mark` yourself after the work.
- `weekdays` and `month_days` say yes on every call that day, so schedule those jobs once a day.

## Tests

`python3 -m unittest`
