# agent-habits

Two skills and two agents for habits that agents skip.

## What is in it

| Part | What it does |
| --- | --- |
| `verify-output` skill | Before "done", check the finished thing the way its reader will see it |
| `process-first` skill | Before the work, find the rules and read the live system |
| `reviewer` agent | Reviews with no tools that can change anything. Each finding quotes `file:line` |
| `explorer` agent | A small model that looks things up and returns the answer, not the files |

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install agent-habits --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Use it

The skills load when they fit, or call them: `/agent-habits:verify-output`, `/agent-habits:process-first`. Ask for the agents by name.

A real run on `examples/discount.py`, asking: "Start the agent-habits:reviewer agent on examples/discount.py. Done means: the function does what its docstring says." Part of the answer, with the path shortened. Your words will differ:

```text
FIX

**file:line** `examples/discount.py:3`

**quoted text** `return price - price * percent`

**fix** Change line 3 to `return price - price * percent / 100` or change the docstring to "percent is 0 to 1" to match the actual implementation.
```

## Credit

The rule that success claims need fresh proof also appears in `verification-before-completion` in [obra/superpowers](https://github.com/obra/superpowers) (MIT). The text here is written separately.

## What it does not catch

- Skills are advice. An agent can skip them or follow them badly. Use a hook or CI for what must always happen.
- The reviewer can't run code or tests, or see a diff you don't give it. It can miss bugs and can be wrong.
- The explorer can miss files. "Not found" means not found where it looked.
- A project or user setting can override the model each agent asks for.

## Tests

`python3 -m unittest`
