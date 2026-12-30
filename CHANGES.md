# v0.1.0

First tagged release. Pin the checkout with `git clone --branch v0.1.0 --depth 1 https://github.com/imnotjustkiddin/agent-ops-kit`.

## Changes since the public review of 5f3e0d3

- The demo now recovers on unchanged input and verifies the third run skips. Set timeouts on night-runner alone when nesting circuit-breaker.
- SDR refuses legacy output manifests because they may record manual edits as generated content. Preserve existing folders. Start with a fresh `--out` path and review your state and opt-outs before resuming. Individual commands now record only their own writes.
- Suppression and intake reject malformed CSV. Replacing a list with fewer opt-outs requires explicit review and `--allow-removals`.
- Backups reject empty files and CSVs without data by default. Review minimum sizes and shrink limits before upgrading. Failed snapshots are set aside.
- CSV and TSV reports must contain usable records. Release evidence and checklists reject duplicate YAML keys.
- New regression tests exercise the combined workflow, interruption, overlapping jobs, restore after truncation, opt-outs, ambiguous release evidence and edited SDR output.

## Before upgrading

- Back up your state. Seven demos now compare generated paths and hashes with a local manifest before clearing output. Extra files, edited files, links and old output without a matching manifest can block a reset. Use a fresh directory instead of removing the check. Keep each standalone kit’s output-safety.mjs next to its launcher. Use private folders, avoid concurrent writers and do not trust a manifest supplied by another person.
- Support-triage redacts messages in memory on unread and tick. Only explicit clean rewrites input CSVs. Run clean on a copy.
- New CRM databases and runner state use private data directories. Old local paths remain usable. Set explicit locations when moving a project. Check permissions on existing data. Runner logs rotate at the start of a run after reaching 5 MiB.
- Existing outputs are refused for lead CSVs, CRM exports, boards, slide images and joined audio. Use fresh names. MP3 edits remain in place unless you specify `--out`. New suppression exports require a clean parse. Partial diagnostics are opt-in. Lead exports neutralize formula prefixes unless `--raw` is set.
- Backup retention only prunes previously recorded, unchanged archives belonging to the current configuration. Preserve earlier archives manually. Unexpected clock order stops the run. Investigate the archive directory and clock before retrying.
- Publish desk checks local media signatures and adds a digest. Reapprove old attachments. Verify the exact bytes at send time. No external provider is bundled.
- Use `--staged` before a commit and `--committed --base origin/main` in pull requests. Fetch full history. Keep the policy and baseline outside contributor control.
- Work-gate executable checks require `--allow-command` and run without shell expansion. Finish-check hides command output by default. The strict mail hook can block incomplete sessions. Test your local connector mappings before enabling it.
- Use the [workflow examples](WORKFLOWS.md) and [tool directory](CATALOG.md) for details. The root Python suite includes disposable policy regressions. Run the Node output tests and individual kit tests separately.

## Credits

[Agent habits](agent-habits/README.md#credit) records the Superpowers reference. [Writing check](writing-check/README.md#credits) records Wikipedia and humanizer. Keep source, license and adaptation information alongside future imports. The [kit license](kits/LICENSE) covers the distributed kit material. The external courses are separate.
