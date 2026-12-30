# Workflows

## A scheduled job with independent evidence

Run `python3 demo.py` from the repository root. The demo joins four standalone commands on local fixtures. It does not install a scheduler.

| Step | Decision | What to do in production |
|---|---|---|
| [night-runner](night-runner/) | A lock prevents overlapping batches. Each job gets a timeout. | Give each schedule its own persistent state directory and alert on nonzero exits. |
| [work-gate](work-gate/) | New lines trigger the command. | Use a trusted configuration. Prefer declarative file checks. |
| [circuit-breaker](circuit-breaker/) | Repeated errors of one kind pause a job. | Keep state between runs. Treat a hold as an alert. |
| [proof-of-output](proof-of-output/) | Check the expected CSV independently of the exit code. | Use a run-specific path. Verify contents before the worker returns success, then monitor independently for missed schedules. |

The [runnable example](demo.py) keeps one input and one batch directory across all three attempts. The worker wrapper runs the producer, then runs proof-of-output and propagates its exit status through the breaker to the gate. Only a successful check advances the gate. The independent check runs outside the scheduler too. Its job is to notice missed schedules. It cannot undo an earlier checkpoint.

Use one timeout on night-runner. The breaker keeps its child in the runner’s process group. Keep your workers in that group too. Timeouts cannot reverse external effects already performed. Make writes idempotent using a stable batch identifier, and keep each new batch separate from old output.

## Opt-outs before lead import

Run from the repository root with a fresh temporary destination.

```sh
demo=$(mktemp -d) &&
python3 suppression-merge/suppression_merge.py suppression-merge/sample_newsletter.csv --out "$demo/blocked.csv" &&
python3 lead-intake/lead_intake.py lead-intake/sample_leads.csv --optout "$demo/blocked.csv" --out "$demo/results"
```

For real data, supply the previous list and all current exports to the merge. Chain with `&&` so even an unreadable row stops intake. Keep the last verified file until the complete replacement passes. Review both CSVs before importing. These tools do not send mail.

## Media checks

[Video cut rules](video-cut-rules/) and [jump-cut audio](jump-cut-audio/) accept the same timing lists with `text` or `word` labels. Validate a shared cut list before rendering. Inspect the final result by ear and eye.

## Examples and optional tools

The [eval kit](kits/eval-harness/) pairs with [grade-to-a-plus](grade-to-a-plus/) for scoring supplied reviews. The [agent team](kits/agent-team/) can use [risk-audit](risk-audit/) to document controls. Verify reviewer independence and actual permissions separately.

For customer work, see [SDR](kits/sdr/) and [pocket CRM](pocket-crm/). For creative work, see [brand voice](kits/brand-voice/), [voice bank](voice-bank/), [content engine](kits/content-engine/), [outlier score](outlier-score/) and [publish desk](publish-desk/). The marketplace keeps existing install names so upgrades do not remove commands.
