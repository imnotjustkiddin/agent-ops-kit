# Contributing

Bug reports and small fixes are welcome.

1. Open an issue first for anything bigger than a small fix.
2. Keep Python tools standalone with Python 3.10+ and PyYAML. The ten kits use Node 20.11+ and have their own guides.
3. Add a failing regression first. Run the checks below for each affected runtime. Changes to shared behavior need a test that runs the commands together.
4. If you change what a command prints, run it and update the README to match.
5. Use made-up sample data and `example.com` addresses. Never commit a real name, address or key.

Found a way past injection-guard? If it's on the list in its README, we know. If it isn't, please report it with GitHub's private vulnerability reporting, not a public issue.

## Test from the repository root

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 run_tests.py
python3 demo.py
node --test kits/output-safety.test.mjs
for kit in kits/*/; do (cd "$kit" && node --test) || exit 1; done
```

## Publishing an existing tool

- Record the source revision and reuse rights. Keep private paths, customer material and internal identifiers out of public history. Credit third-party sources and include required license terms.
- Replay equivalent synthetic inputs against the original and exported versions. Compare exit status, outputs, persistent state and side effects. Document missing dependencies, intentionally removed capabilities and any behavior you could not compare.
- Exercise malformed inputs, manual edits, interrupted runs, overlapping processes and retries on unchanged input wherever relevant. Check what survives a failed operation.
- Test from a clean public checkout with an isolated home directory. Publish from the tested commit after both Python versions, kit tests and history scans pass. Record upgrade steps and known limitations.
