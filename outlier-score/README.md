# outlier-score

Score each post against its creator's own normal, from a CSV you export.

## The problem

Raw view counts favor big accounts. A small account's best post can matter more than a big account's ordinary one.

## What it does

The score is a post's views divided by the median views of the same creator's other recent posts (up to 30). When views are hidden it uses likes plus comments, and never compares the two. With fewer than 10 other posts it gives no score. No scraping, no network.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install outlier-score --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

```console
$ python3 outlier_score.py sample_posts.csv --min-score 3
  6.2x  small-bakery  b10  6,200 views, normal 995 over 10 posts
```

Columns: `creator`, `post`, `date` (YYYY-MM-DD) and `views`, or `likes` and `comments`. Add `platform` if the file mixes them. `12,400` and `12.4k` both work. Change the limits with `--min-posts` and `--window`. The sample is made up: the big kitchen's 120,000-view post scores 1.3, the small bakery's 6,200-view post scores 6.2.

## What it does not catch

- It does not allow for a post's age. A new post is still collecting views, so compare posts old enough to have settled.
- It cannot tell paid reach from free reach, or say why a post did well.
- A creator who has grown fast makes recent posts look like outliers.
- It is only as good as your export. Get the data by means the platform allows.

## Tests

`python3 -m unittest`
