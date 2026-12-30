---
name: cited-answers
description: "Find the answer to a question in a folder of pages, with page and line. Use when an answer must come from the pages, not from memory."
---

# cited-answers

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/cited_answers.py" PATH_TO_PAGES "the question"
```

Exit 0 gives lines as `page:line: text`. Quote the page and line in your answer, and open the page to check the text around it.
Exit 1 means it does not know: say so, or try once with other words. Do not answer from memory. Exit 2 means it could not run.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
