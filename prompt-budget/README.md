# prompt-budget

Fail a change that makes a prompt file longer than you agreed to.

## The problem

Prompts grow one helpful line at a time, and every run pays for every line.

## The choice we made

Save each file's size. Later, fail any file that grew more than 2 percent. Growth is allowed, but someone has to accept it by saving a new baseline, which shows in the diff.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install prompt-budget --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Protect the baseline and check script in CI. Empty scopes and missing tracked prompts fail. Use a new copy of the examples each time.

```console
$ demo=$(mktemp -d) && cp -R examples "$demo/" && cp prompt_budget.py "$demo/"
$ cd "$demo/examples"
$ python3 ../prompt_budget.py --write 'prompts/*.md'
saved 2 files, about 42 tokens, to prompt-budget.json
$ echo 'Also greet the customer by name and thank them for writing in.' >> prompts/support.md
$ python3 ../prompt_budget.py
FAIL prompts/support.md: about 42 tokens, baseline 26 (+61.5%, limit +2%)
prompt budget: 1 over budget (2 files, about 58 tokens)
```

Commit `prompt-budget.json`. It exits 0 within budget, 1 over, and 2 when it can't check (no baseline, or a saved glob matches nothing). `--grow 5` allows 5 percent. A new file that matches a glob may be up to 4000 tokens (`--new-limit`).

**In CI,** copy `prompt_budget.py` into your repo and run it with no arguments from the folder that holds the baseline.

## What it does not catch

- The token count is characters divided by 4. It shows growth; it is not your model's real count, and it is far off for some languages.
- Files outside your globs, and text added when a prompt is built at run time.
- A longer file that is split in two new files, each under the new file limit.
- Anyone who can edit the prompt can also save a new baseline. Review that diff.
- Whether the prompt is any good.

## Tests

`python3 -m unittest`
