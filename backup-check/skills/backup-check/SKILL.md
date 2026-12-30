---
name: backup-check
description: "Back up named files and prove the backup restores. Use when setting up or checking a backup of local data files or SQLite databases."
---

# backup-check

It needs Python 3.10 or newer and PyYAML. Copy `${CLAUDE_PLUGIN_ROOT}/backup.example.yaml` next to the user's data and edit `root`, `dest` and `files`.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/backup_check.py" run backup.yaml      # back up, test the restore, prune
python3 "${CLAUDE_PLUGIN_ROOT}/backup_check.py" verify backup.yaml   # test the newest backup again
python3 "${CLAUDE_PLUGIN_ROOT}/backup_check.py" restore backup.yaml ./restored
```

Exit 0 is a pass, 1 a failure, 2 a bad config. Archives are not encrypted. Ask before putting secrets in one.
For cron, copy `backup_check.py` into the project.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
