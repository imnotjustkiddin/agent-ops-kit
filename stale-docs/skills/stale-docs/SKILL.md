---
name: stale-docs
description: "Check whether living documents such as runbooks, FAQs and price lists are past their age limit. Use before relying on such a page, or when adding a freshness check to CI."
---

# stale-docs

It needs Python 3.10 or newer and PyYAML. Copy `${CLAUDE_PLUGIN_ROOT}/docs.example.yaml` and list the documents with an owner and `max_age_days`.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/stale_docs.py" docs.yaml
```

Exit 0 means all fresh, 1 means at least one is stale or its age is unknown, 2 means a bad config.
Do not bump a `Last reviewed` date unless the page was really reviewed against its source.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
