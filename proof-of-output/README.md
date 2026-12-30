# proof-of-output

Check that a scheduled job really made something.

## The problem

A job can finish without an error and leave nothing behind, or leave an empty file or a template.

## The choice we made

Judge the output, not the run. For each job you name the file it should make and how old it may be. The newest match must exist, be fresh, and not be empty or filler.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install proof-of-output --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Files dated more than 60 seconds ahead of the local clock fail. For per-run evidence, include a unique run ID in the expected filename.

One entry per job. See `examples/jobs.yaml`. The `touch` lines give the sample files the dates the example needs.

```console
$ cd examples
$ touch out/*
$ touch -t 202601010900 out/backup.log
$ python3 ../proof_of_output.py jobs.yaml
ok           daily-report: out/report-monday.md
empty        order-export: out/orders.csv: a header line and no rows
placeholder  welcome-draft: out/welcome.txt: unfilled template field
stale        weekly-backup: out/backup.log: last written 2026-01-01 09:00, limit 170 hours
missing      nightly-summary: nothing matches out/summary.json
1 of 5 jobs passed
```

It exits 0 when every job passes, 1 when one fails and 2 when the config can't be used. Add `--json` for data. Run it from cron or CI, after the jobs.

**What counts as filler:** a file that is only a word such as `TODO`, `TBD` or `coming soon`, any "lorem ipsum", and unfilled `{{fields}}`. Add your own patterns with `reject`, raise the smallest size with `min_bytes`, or set `placeholders: false` for files that are meant to hold `{{fields}}`.

## What it does not catch

- Wrong content that looks real: old numbers, a wrong date, an error message saved as the report. Add a `reject` pattern for errors you have seen.
- A tool that rewrites or copies a file refreshes its age.
- Only the newest match is judged. If a job should make five files, list five entries.
- Binary files are checked for size and age only. Only the first 1 MB of a text file is searched.
- It reads local files. It can't see a sent message or a database row unless the job writes a file for it.

## Tests

`python3 -m unittest`

## CSV and TSV checks

The whole table is streamed as UTF-8 with a header. Field counts must match, header names must be unique and nonempty, and at least one row must have a nonblank cell. Set `min_rows: 2` or `required_columns: [id, total]` on a job to tighten these checks. Column names are case sensitive. Quoted multiline cells count as one record. Python’s CSV field size limit applies. These settings require a CSV or TSV path.
