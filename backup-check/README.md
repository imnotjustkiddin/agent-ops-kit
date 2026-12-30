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

See `backup.example.yaml` and `sample/`.

```console
$ python3 backup_check.py run backup.example.yaml
PASS backup-20261229-183510-308235.tar.gz: 2 file(s) restored and checked
$ python3 backup_check.py restore backup.example.yaml restored
RESTORED 2 file(s) from backup-20261229-183510-308235.tar.gz into restored
$ rm -rf backups restored
```

A pattern that matches nothing fails the run. `max_age_hours` makes `verify` fail when the newest archive is old, so run `verify` from a second schedule to notice that backups stopped.

## What it does not catch

- Losing the machine. Copy `dest` somewhere else yourself; this tool only writes a local folder.
- Data that was already wrong when it was backed up.
- A file you did not list. `*` and `**` skip names that start with a dot, such as `.env`, so list those by name.
- Two configs that share one `dest`. Each would prune the other's archives, so give each its own folder.
- Tampering. The checksums live inside the archive, so they catch damage, not an attacker.
- Database servers such as Postgres. Dump them to a file first, then list the dump.
- A set of files that must agree with each other, if they change during the run.
- SQLite side files (`-wal`, `-journal`). List the database only, not its side files.
- File permissions and owners are not restored. Archives are not encrypted.
- It needs room in the temp folder for a full copy.

## Tests

`python3 -m unittest`
