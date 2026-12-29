# model-pick

A Claude Code hook that blocks a subagent until it names its model.

## The problem

Every agent defaulted to the biggest model. When a call doesn't name one, a subagent often gets the same model as the session that started it.

## The choice we made

A hook checks each subagent call before it runs. With no `model` set, the call is blocked and the agent is told how to choose: small for lookups, mid for code, largest for hard judgment calls. It then sends the call again with a model.

The hook doesn't judge the choice. It only makes sure there was one.

## Run it

Claude Code passes each call to the hook as JSON. You can do the same by hand:

```console
$ python3 model_pick.py < sample_no_model.json
Pick the model on purpose. Send this call again with `model` set: a small model for lookups and searches, a mid model for code and routine edits, the largest only for hard judgment calls.
$ echo $?
2
$ python3 model_pick.py < sample_with_model.json
$ echo $?
0
```

Exit code 2 tells Claude Code to block the call.

## Install it

1. Copy `model_pick.py` to `.claude/hooks/` in your project.
2. Add the block in `settings.example.json` to `.claude/settings.json`.
3. To change the message or the tools it checks, copy `model_pick.example.json` to `.claude/hooks/model_pick.json` and edit it.

If you have agents with a model already set in their own file, add their names under `exempt`, or they'll be asked too.

## What broke for us

We tried this as a rule in a prompt first, and it was ignored. The hook wasn't.

## Limits

It fails open. If the hook can't read the call or its config, it prints an error and the call goes ahead. An agent can also name the largest model every time, and the hook will let it.

## Tests

`python3 -m unittest`
