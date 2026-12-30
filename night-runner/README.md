# night-runner

Run a list of jobs overnight without them piling up or hanging.

## The problem

Unattended jobs hang, start on top of each other, run when there is nothing to do, or fail the same way every night.

## The choice we made

Put the jobs in one YAML file and point your scheduler at the runner.

- One run at a time. A lock holds back a second copy.
- Jobs run in order, each with a timeout. A timeout kills that job's own process group and nothing else.
- A job can have a `check`. Exit 0 means there is work, 1 means skip, anything else is a failure.
- After `max_failures` failures in a row (default 3), a job is stopped until you `reset` it.
- Dry run by default. Nothing runs without `--go`.

New state lives under `$XDG_STATE_HOME/agent-ops-kit/night-runner/` (default base `~/.local/state`), keyed by jobs file path. Existing sibling `.night-runner/` folders remain in use. Set `--state-dir` for a stable explicit location.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install night-runner --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

The sample has one job with work and one whose input file is missing:

```console
$ python3 night_runner.py run sample/jobs.yaml --go
START count-orders
OK count-orders
START import-returns
SKIP import-returns: no work
```

`python3 night_runner.py reset jobs.yaml JOB` lets a stopped job run again.

It exits 0 when all is fine, 1 when a job failed or is stopped, 2 for a bad jobs file and 75 when another run holds the lock.

## Limits

- It does not schedule anything. Use cron or your system's scheduler.
- It trusts exit codes. A job that does nothing and exits 0 looks fine.
- A job that starts its own new session escapes the timeout. So does a background process left by a job that exits on time.
- If the runner is killed with `kill -9`, the running job keeps going and the lock is freed.
- The private log holds job output. At 5 MiB the next run rotates it, keeping one previous log. Do not let jobs print secrets.
- It needs macOS or Linux.

## Tests

`python3 -m unittest`

## Combined jobs

When night-runner starts circuit-breaker, set the timeout on night-runner. It sets `AGENT_OPS_NIGHT_RUNNER=1` for its jobs. The breaker then keeps workers in the same process group and refuses a second `--timeout`. A timeout counts against the runner. The killed breaker cannot save a new failure. A detached worker can still escape. Killing a standalone breaker releases its lock but may leave a worker running. Check for unfinished work before retrying.
