# finish-check

A Claude Code hook that requests up to two retries by default when tests fail.

**It catches honest mistakes. It is not a security wall.**

## The problem

An agent says the work is done. Nobody ran the tests, or they failed.

## How it works

You set a test command. When the agent tries to stop, the hook runs it in your project folder. If it fails, the hook reports a status summary. Set `FINISH_CHECK_SHOW_OUTPUT=1` only for trusted, sanitized output. Diagnostics may contain private values or instructions.

It will not loop forever. After 2 failed tries for one prompt, it lets the session stop and shows you a warning.

## Set your test command

Choose the real test directory for your project and confirm it discovers tests. For this repository use `python3 run_tests.py`. Pytest is optional and must be installed separately. Without a command the hook does nothing. Add it to your project's `.claude/settings.json`:

```json
{"env": {"FINISH_CHECK_COMMAND": "python3 -m unittest discover -s tests"}}
```

| Setting | Meaning | Default |
| --- | --- | --- |
| `FINISH_CHECK_COMMAND` | The command to run. Exit code 0 means pass | none (off) |
| `FINISH_CHECK_MAX_BLOCKS` | How many times to send the agent back per prompt | 2 |
| `FINISH_CHECK_TIMEOUT` | Seconds before the command is stopped and counted as failed (570 at most) | 300 |

Claude Code has its own limit on Stop hooks that send it back many times in a row, so a large `FINISH_CHECK_MAX_BLOCKS` may not be reached.

## Install it

**As a plugin.** In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install finish-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). The hook is wired for you.

**By hand.** Copy `finish_check.py` to `.claude/hooks/` in your project and add the block in `settings.example.json` to `.claude/settings.json`.

## What it does not catch

- **Weak or edited tests.** An agent can skip, delete or weaken a test until it passes. Read the diff.
- **A command that passes while testing nothing.**
- **The last failure.** After the limit, the session stops with tests still failing.
- **Subagents.** Only the main session is checked.
- **Other ways a session ends.** An interrupt, an API error, a closed window or a token limit does not run the check.
- **Other folders.** It runs in the project folder. Work done in another folder or worktree is not tested.

It runs on every stop, including after a simple question, so use a fast command. It fails open: if a setting is wrong or the hook breaks, the session stops.

The command runs with your shell and your permissions. Check the settings of a project you did not write.

## Tests

`python3 -m unittest`
