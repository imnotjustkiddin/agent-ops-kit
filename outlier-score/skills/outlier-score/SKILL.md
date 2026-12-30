---
name: outlier-score
description: "Scores each post against its creator's own normal, from a CSV you export. Use when asking which posts did unusually well."
---

# outlier-score

It needs Python 3.10 or newer and no packages.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/outlier_score.py" my_posts.csv --min-score 3
```

The CSV needs `creator`, `post`, `date` and `views` (or `likes` and `comments`). `${CLAUDE_PLUGIN_ROOT}/sample_posts.csv` is made up. The user supplies the data: do not scrape it. A blank score means too few posts to judge.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
