# site-check

Find broken links and missing titles and tags, in a folder or on a site you own.

## The problem

A renamed page leaves links that go nowhere, and a new page can ship with no title. Visitors find these before you do.

## The choice we made

Point it at your built HTML folder before you publish, or at your live site after. It reports broken links and `#anchors`, a missing title, meta description, viewport tag, `lang` or `h1`, images with no `alt`, and pages that share a title.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install site-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

Live crawls stay on one scheme and host. Redirects count against the page limit. Unreadable or redirected robots policies stop the crawl, except missing files returning 404 or 410.

```console
$ python3 site_check.py sample_site
docs/index.html: no meta description
index.html: 1 image(s) with no alt attribute
index.html: broken link menu.html
index.html: no anchor for docs/#delivery
index.html: broken link bread.png
index.html: same title as docs/index.html
2 page(s), 6 problem(s)
```

For a live site, only one you own or may test:

```
python3 site_check.py https://your-site.example/
```

It stays on the starting origin, checks `robots.txt` once, waits half a second between page requests and stops at 100 page addresses (`--max-pages`). It tells you if it stopped early. It exits 0 on a pass, 1 when something was found and 2 when it can't run.

## What it does not catch

- Links to other sites are not checked.
- It reads the HTML as sent. Links and tags added by JavaScript are not seen.
- Links inside CSS, `srcset` and `<base>` are not read.
- It finds only pages that are linked, on a live site. Forms and logins are not tried.
- In a folder it can't see your host's redirects or rewrite rules.

## Tests

`python3 -m unittest`
