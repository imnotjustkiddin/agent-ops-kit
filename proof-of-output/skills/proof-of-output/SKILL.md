---
name: proof-of-output
description: "Check that scheduled jobs really made output: the file exists, is fresh, and is not empty or a placeholder. Use when a job reports success but nothing seems to arrive, or when adding a new scheduled job."
---

# proof-of-output

It needs Python 3.10 or newer and PyYAML.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/proof_of_output.py" jobs.yaml
```

Write `jobs.yaml` in the user's project, one entry per job with `path` and `max_age_hours`
(see `${CLAUDE_PLUGIN_ROOT}/examples/jobs.yaml`). Point `path` at what the job makes, not at its log
of having run. Do not raise an age limit or turn off a check to get a pass without asking.

Exit 0 means every job passed, 1 means at least one failed, 2 means the config could not be used.
A pass says a file is there and is not obvious filler. It does not say the content is right.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
