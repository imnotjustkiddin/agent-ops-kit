# release-check

Gives a go or no-go from a release checklist, where unknown means no.

## The problem

Release checklists get ticked from memory. A blank line reads as fine, and last week's answers get reused for this week's build.

## The choice we made

Every item starts as unknown, and unknown is a no. A pass needs proof. The sheet names one commit, so it can't be reused for another, and some checks expire after a few days.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install release-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

See `checklist.example.yaml` and `sample/sheet.yaml`.

```console
$ python3 release_check.py check checklist.example.yaml sample/sheet.yaml --today 2026-03-01
  restore: checked 28 days ago, limit 7
  undo: unknown (We know how to roll back)
NO-GO 2.4.0: 2 blocker(s)
```

In CI, run `check` with `--commit` before the deploy step. A sheet kept in git can't name its own commit, so keep the sheet outside the commit it describes, such as a CI artifact or a file filled in during the pipeline.

## What it does not catch

- False proof. Any text counts, unless the item sets `proof_is_file`, and then only the file's existence is checked.
- A check that is missing from your checklist.
- It does not run your tests or look at the build.
- Without `--commit`, a sheet from an older build passes.
- It does not stop a deploy. Your pipeline has to act on the exit code.

## Tests

`python3 -m unittest`

Use unique string mapping keys in both YAML files. Conflicting entries, including duplicate nested status fields, stop the check with exit 2. Only exit 0 is approval.
