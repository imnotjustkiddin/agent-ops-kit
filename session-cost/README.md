# session-cost

Show where tokens went in your Claude Code sessions.

## The problem

You hit a limit and can't tell what used it.

## The choice we made

Read the logs Claude Code already keeps on your machine and add up the counts. One reply is often written as several lines that repeat its usage, so each reply is counted once. It prints tokens, not money, so it never goes stale on price.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install session-cost --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

On the made-up logs in `examples/logs` (the large `--days` keeps their fixed dates in range):

```console
$ python3 session_cost.py --logs examples/logs --days 36500
113,200 tokens in 5 model replies, last 36500 days

By kind
           3,800    3.4%  input
          45,000   39.8%  cache write
          62,000   54.8%  cache read
           2,400    2.1%  output

By model
          90,100   79.6%  claude-opus-example
          23,100   20.4%  claude-haiku-example

Main thread and subagents
          90,100   79.6%  main thread
          23,100   20.4%  subagents

Top projects
         113,200  100.0%  demo-shop

Top sessions
         113,200  100.0%  s1

Largest tool results (tokens estimated as characters / 4, added once each)
          12,000      1 results  Read
           3,000      1 results  Grep
           1,500      1 results  Bash
```

Once you have local logs, run these commands.

```sh
python3 session_cost.py                # the last 7 days
python3 session_cost.py --days 30 --top 5
```

It reads `$CLAUDE_CONFIG_DIR/projects`, or `~/.claude/projects`. Nothing leaves your machine and no message text is printed. Project names come from folder paths, so check for your user name before you share the output.

For daily tables and cost estimates, see [ccusage](https://github.com/ryoppippi/ccusage).

## What it does not catch

- Money, plan limits or usage on other machines and on the web.
- Sessions whose logs were deleted, turned off or moved elsewhere.
- What a tool result cost after it was added. Later replies read it again from the cache; that shows in "cache read" but is not split by tool.
- Images in tool results.
- The log format is not a public promise. If a new Claude Code version changes it, the totals can drop without an error.

## Tests

`python3 -m unittest`
