# token-cap

A Claude Code hook that checks estimated usage at prompt and tool boundaries.

**It is a backstop against honest runaways. It is not a security wall or an exact budget.**

## The problem

An agent gets stuck retrying, or starts many subagents, and uses tokens for hours while nobody is watching.

## How it works

Before each tool call, the hook adds up the tokens in the session's transcript and its subagents'. At the limit, it denies the call and ends the turn. New prompts in that session are refused too.

Input, cache writes and output count in full. Cache reads count at a tenth, which is about what they cost. So the number is lower than the raw total.

## Set your limit

Without this the hook does nothing. Add it to `.claude/settings.json`:

```json
{"env": {"TOKEN_CAP_LIMIT": "2m"}}
```

`2000000`, `2m` and `500k` all work. To carry on after a stop, raise the limit and resume the session, or start a new one.

## Run it

The sample session has used 450 tokens by this count.

```console
$ TOKEN_CAP_LIMIT=1000 python3 token_cap.py < sample_event.json
$ TOKEN_CAP_LIMIT=400 python3 token_cap.py < sample_event.json
{"continue": false, "stopReason": "token-cap: this session has used about 450 tokens, at or over your limit of 400. Raise TOKEN_CAP_LIMIT or start a new session.", "hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": "token-cap: this session has used about 450 tokens, at or over your limit of 400. Raise TOKEN_CAP_LIMIT or start a new session."}}
```

## Install it

**As a plugin.** In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install token-cap --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). The hook is wired for you.

**By hand.** Copy `token_cap.py` to `.claude/hooks/` in your project and add the block in `settings.example.json` to `.claude/settings.json`.

## What it does not catch

- **The overshoot.** It checks between steps, so one long reply can pass the limit before anything stops it. The transcript can also lag.
- **Replies with no tool calls.** These are only checked at your next prompt.
- **Other sessions.** Each session has its own count. An agent that starts new `claude` processes gets a new count for each.
- **Usage that isn't in the transcript**, such as background calls Claude Code makes itself.
- **Format changes.** The transcript layout is not a documented interface. If it changes, the count can come out low or zero without an error.

It fails open: with a missing transcript or a limit it can't read, it prints an error and lets the session go on.

## Tests

`python3 -m unittest`
