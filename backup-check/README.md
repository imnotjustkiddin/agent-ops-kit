# backup-check

Makes a backup of named files and proves a restore works.

## The problem

A backup job can report success for months and leave a file that will not open, or one that stopped including the database long ago.

## The choice we made

Name the files. Every run makes an archive, unpacks it into a temp folder, and checks each file against a checksum taken at backup time. SQLite files are copied safely while in use and get an integrity check. JSON and CSV files must parse. Old archives are removed only after a new one passes.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install backup-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Retention records live in the destination and are keyed by configuration path. Keep them with the archives. Old untracked or altered archives are left alone. A future archive name stops pruning. Use a dedicated private destination.

Copy `backup.example.yaml` and `sample/` into a temporary directory before running. The following commands use the copy.

```console
$ demo=$(mktemp -d) && cp -R backup.example.yaml sample "$demo/"
$ python3 backup_check.py run "$demo/backup.example.yaml"
PASS backup-20261229-183510-308235.tar.gz: 2 file(s) restored and checked
$ python3 backup_check.py restore "$demo/backup.example.yaml" "$demo/restored"
RESTORED 2 file(s) from backup-20261229-183510-308235.tar.gz into /temporary/path/restored
```

A pattern that matches nothing fails the run. `max_age_hours` makes `verify` fail when the newest archive is old, so run `verify` from a second schedule to notice that backups stopped.

## What it does not catch

- Losing the machine. Copy `dest` somewhere else yourself; this tool only writes a local folder.
- Data that was already wrong when it was backed up.
- A file you did not list. `*` and `**` skip names that start with a dot, such as `.env`, so list those by name.
- Two configurations can still select each other’s newest archive for verification. Use one destination per configuration.
- Tampering. The checksums live inside the archive, so they catch damage, not an attacker.
- Database servers such as Postgres. Dump them to a file first, then list the dump.
- A set of files that must agree with each other, if they change during the run.
- SQLite side files (`-wal`, `-journal`). List the database only, not its side files.
- File permissions and owners are not restored. Archives are not encrypted.
- It needs room in the temp folder for a full copy.

## Tests

`python3 -m unittest`

## Protecting the previous backup

Set these optional keys at the top level of the configuration. Each applies to all selected files of the relevant type.

- `min_bytes: 1` rejects empty files. Set 0 only if intentional.
- `min_rows: 1` requires a CSV header followed by at least one nonblank data row. Set 0 for intentionally empty tables. CSV row widths must match the header.
- `max_shrink_percent: 50` rejects missing files and any file whose size falls by more than half since the previous recorded snapshot. The default 100 disables the comparison. The first backup establishes the baseline.

On a failed check, inspect the `.failed` archive. It is excluded from pruning and normal restore selection. Restore skips the size and count minimums so legacy snapshots remain accessible. Keep separate off-machine copies.
