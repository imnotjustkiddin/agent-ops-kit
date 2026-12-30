# Agent Ops Kit

Catch a scheduled job that exits successfully but produces nothing. [Run the job](night-runner/), [validate the report](proof-of-output/) before marking the input complete, and retry the same batch if the report is missing.

[Release notes](CHANGES.md) · [Workflow guide](WORKFLOWS.md) · [Tool directory](CATALOG.md)

## See a silent failure and recovery

If you already have this checkout, skip the clone and start in the repository root. Use Python 3.10 or newer on macOS or Linux. This example uses a temporary folder, deletes its own demo files and contacts no services after installation.

```sh
git clone --branch v0.1.0 --depth 1 https://github.com/imnotjustkiddin/agent-ops-kit
cd agent-ops-kit
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -q -r requirements.txt
python3 demo.py
```

1. Expect `FAIL report` and **missing**. The worker exits 0 without writing a file. Validation fails inside the job, so the three orders stay pending.
2. The repaired worker retries those same orders. The report passes and the gate records completion.
3. The third run skips the completed batch. The demo checks the attempt log and the count of three, then prints **Verified recovery** and exits 0.

The demo uses one private directory per batch. For real jobs, add checks for your business rules. A structurally valid CSV can still contain wrong numbers.

## Choose a starting point

- **Schedule a job.** [Combine the checks](WORKFLOWS.md) to skip empty queues, limit retries and verify the result. Only run trusted job definitions.
- **Review a commit.** [size-guard](size-guard/) and [test-tamper-guard](test-tamper-guard/) can check the exact staged snapshot. They cannot prove tests are meaningful.
- **Understand token use.** [session-cost](session-cost/) reads local logs. Its sample works without a Claude account.
- **Catch common agent mistakes.** [kill-guard](kill-guard/) catches recognized Bash patterns. [finish-check](finish-check/) asks for two retries by default. Use required CI for enforcement.

There are 43 tools. Browse the [full tool directory](CATALOG.md) for individual limits and the [ten Node kits](kits/) for working examples. The tools can be used independently. Maintained by Jake Hay.

## Install in Claude Code

This repo is a plugin marketplace. In Claude Code, add it once, then install the tools you want by name:

```
/plugin marketplace add imnotjustkiddin/agent-ops-kit
/plugin install kill-guard@agent-ops-kit
```

Then run `/reload-plugins`, or start a new session. To remove one, run `/plugin uninstall kill-guard@agent-ops-kit`.

- **Hooks** run on their own once installed, and they block tool calls or keep a session going, so read the README first. finish-check needs your test command and token-cap needs your limit; both do nothing until set. injection-guard needs a config for your own tools, and its `onFailure` setting needs Claude Code v2.1.295 or later.
- **The hooks catch honest mistakes. They are not a security wall.** Each README lists what gets past it.
- **The others** add a skill that tells the agent how to run the tool, such as `/presend-gate:presend-gate`.

## What you need

- Python 3.10 or newer, as `python3` on your PATH. The Python that comes with macOS is older.
- macOS or Linux, not Windows.
- PyYAML for these tools only: backup-check, budget-ladder, circuit-breaker, due-dates, night-runner, planner, presend-gate, proof-of-output, publish-desk, release-check, risk-audit, stale-docs, vendor-register-check and work-gate. The rest need no packages.
- `git`, `dig`, ffmpeg or Chrome for a few tools. Their READMEs say so.

Run the Python suite from the checkout. The kit suites and output safety tests use Node 20.11 or newer.

```console
$ python3 -m venv .venv
$ . .venv/bin/activate
$ pip install -q -r requirements.txt
$ python3 run_tests.py
```

```sh
node --test kits/output-safety.test.mjs
for kit in kits/*/; do (cd "$kit" && node --test) || exit 1; done
```

Read [upgrade notes](CHANGES.md) before switching existing jobs to these defaults.

## Kits

[kits/](kits/) is a separate set: ten whole working systems on made-up data, from sales to bookkeeping. They need Node 20.11 or newer, and no Python. Each has its own guide, `START-HERE.md`.

## Help and changes

If something breaks for you, open an issue. To send a fix, see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
