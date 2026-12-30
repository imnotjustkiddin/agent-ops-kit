---
name: voice-bank
description: "Search a person's own real lines by tag, so a draft quotes them word for word. Use when writing in someone's voice from their line bank."
---

# voice-bank

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/voice_bank.py" search --bank my_lines.csv --tags habits --brief "what the draft is about"
```

Always pass `--bank` with the user's own CSV. The columns are `id`, `text`, `tags` (split with semicolons) and `use`.
`${CLAUDE_PLUGIN_ROOT}/sample_bank.csv` is made up. Use it only to try the tool, never as anyone's real words.

Quote a returned line exactly or not at all. Exit 1 means nothing matched: write it plainly and do not invent a quote.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
