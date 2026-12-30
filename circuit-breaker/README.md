# circuit-breaker

Stop a scheduled job that keeps failing for the same reason.

## The problem

A failing job started again on every tick of the schedule, for days. Each run failed the same way.

## The choice we made

Put `breaker.py run` in front of the job. Every failed run gets a named cause, such as `network` or `signed_out`. Two in a row with the same cause open the breaker, and the job stops starting. When the cause is unknown, it takes four.

Every six hours one test run, a probe, is let through. If it works, the breaker closes and the job is back to normal.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install circuit-breaker --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

```console
$ python3 breaker.py run --job demo -- python3 -c "raise SystemExit('connection refused')"
connection refused
FAILED demo: network (1 in a row)
$ python3 breaker.py run --job demo -- python3 -c "raise SystemExit('connection refused')"
connection refused
FAILED demo: network (2 in a row)
BREAKER open demo
$ python3 breaker.py run --job demo -- python3 -c "print('fixed')"
HOLD demo: breaker open: network since ...
$ python3 breaker.py status
demo: open, network since ...
1 open of 1 job(s)
$ python3 breaker.py run --job demo --force -- python3 -c "print('fixed')"
PROBE demo: forced
fixed
BREAKER close demo
```

`--force` runs the job now, once you've fixed it. `--timeout 600` stops a run after 600 seconds and counts it as a failure.

It exits with your command's own code, 75 when the run was held, or 124 on a timeout.

**Causes.** The breaker looks for known phrases in the job's output. To add your own, copy `breaker.example.yaml` and pass it with `--config`. A job that knows why it failed can print a line like `blocked_by: disk_full`, and that wins.

**Alerts.** Alert on the `BREAKER` lines, not on every failed run.

## What broke for us

One job kept failing for the same reason, run after run. Nothing was counting, so nothing stopped it.

## Limits

- It trusts exit codes. A job that fails but exits 0 looks fine.
- Phrase matching is a guess. A wrong match gives you the wrong cause.
- Output prints when the job ends, not as it runs.
- A per-job lock returns HOLD for concurrent runs sharing a state directory. Different state directories are independent.
- It needs macOS or Linux.

State is one small file per job in `.breaker/`. It holds the cause and times, never the job's output.

## Tests

`python3 -m unittest`

## Combined jobs

When night-runner starts circuit-breaker, set the timeout on night-runner. It sets `AGENT_OPS_NIGHT_RUNNER=1` for its jobs. The breaker then keeps workers in the same process group and refuses a second `--timeout`. A timeout counts against the runner. The killed breaker cannot save a new failure. A detached worker can still escape. Killing a standalone breaker releases its lock but may leave a worker running. Check for unfinished work before retrying.
