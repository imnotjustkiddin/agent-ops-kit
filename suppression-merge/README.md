# suppression-merge

Merges opt-out exports from several tools into one list.

## The problem

Each tool keeps its own unsubscribe list. Someone who said no in one can still get mail from another.

## The choice we made

Export each list to CSV and merge them. It reads the column named `email`, `email address` or `value` (or the one you name with `--column`), lowercases it, handles `Name <address>`, and keeps whole domains. Each line of the result says which files it came from.

Every row counts as an opt-out. A row it can't read is printed and the exit code is 1, so fix it by hand. A file with no usable column stops the run and nothing is written.

To keep old entries, pass your last list in as one of the files.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install suppression-merge --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

```console
$ python3 suppression_merge.py sample_newsletter.csv sample_helpdesk.csv --out optout.csv
NOT READ sample_helpdesk.csv line 4: 'ann at example'
3 opt-outs written to optout.csv, 1 row(s) not read
```

## What goes wrong without it

An opt-out stays in the tool where it was made, and the next send ignores it.

## What it does not catch

It reads files only. It does not fetch from any service or push the list back, so you still load it into each tool. It does not filter by a status column, so export only the people who opted out. Plus and dot aliases stay separate entries.

## Tests

`python3 -m unittest`
