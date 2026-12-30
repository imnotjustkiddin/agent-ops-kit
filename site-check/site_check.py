#!/usr/bin/env python3
"""Find broken links and missing titles and tags on a local folder, or on a site you own.

    python3 site_check.py public/
    python3 site_check.py https://your-site.example/

Exit 0 pass, 1 something was found, 2 could not run.
"""
import argparse
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urldefrag, urljoin, urlsplit

AGENT = "site-check"
MAX_BYTES = 3_000_000


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.title, self.lang, self.h1 = "", "", 0
        self.meta, self.links, self.ids, self.no_alt = {}, [], set(), 0
        self._in_title, self._svg = False, 0
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        self.ids.update(x for x in (a.get("id"), a.get("name") if tag == "a" else None) if x)
        if tag == "html":
            self.lang = a.get("lang", "")
        elif tag == "svg":
            self._svg += 1
        elif tag == "title" and not self._svg:
            self._in_title = True
        elif tag == "h1":
            self.h1 += 1
        elif tag == "meta" and a.get("name"):
            self.meta[a["name"].lower()] = a.get("content", "").strip()
        elif tag == "img" and "alt" not in a:
            self.no_alt += 1
        if tag in ("a", "area", "link") and a.get("href"):
            if not (tag == "link" and a.get("rel", "").lower() in ("preconnect", "dns-prefetch", "canonical")):
                self.links.append(a["href"].strip())
        if tag in ("img", "script", "source", "iframe") and a.get("src"):
            self.links.append(a["src"].strip())

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag == "svg" and self._svg:
            self._svg -= 1

    def handle_data(self, data):
        if self._in_title:
            self.title += data


def tag_problems(page):
    checks = (("title", page.title.strip()), ("meta description", page.meta.get("description")),
              ("viewport tag", page.meta.get("viewport")), ("html lang", page.lang), ("h1", page.h1))
    out = [f"no {name}" for name, value in checks if not value]
    if page.no_alt:
        out.append(f"{page.no_alt} image(s) with no alt attribute")
    return out


def report(pages, broken):
    """pages: {name: Page}; broken: {name: [messages]}. Returns lines 'name: problem'."""
    found = {name: tag_problems(page) + broken.get(name, []) for name, page in pages.items()}
    titles = defaultdict(list)
    for name, page in pages.items():
        if page.title.strip():
            titles[page.title.strip()].append(name)
    for title, names in titles.items():
        for name in names[1:]:
            found[name].append(f"same title as {names[0]}")
    for name, messages in broken.items():
        found.setdefault(name, messages)
    return [f"{name}: {m}" for name in sorted(found) for m in found[name]]


def local_target(root, source, link):
    """The file a link points to inside the folder, or None."""
    path = unquote(urlsplit(link).path)
    if not path:
        return source
    target = (root / path.lstrip("/")) if path.startswith("/") else source.parent / path
    target = target.resolve()
    if target != root and root not in target.parents:
        return None
    options = [target / "index.html"] if target.is_dir() else [target, target.with_name(target.name + ".html")]
    return next((o for o in options if o.is_file()), None)


def check_folder(folder):
    root = Path(folder).resolve()
    files = sorted(p for p in root.rglob("*.htm*") if p.suffix in (".html", ".htm") and p.is_file())
    parsed = {p: Page(p.read_text(encoding="utf-8", errors="replace")) for p in files}
    broken = defaultdict(list)
    for path, page in parsed.items():
        name = path.relative_to(root).as_posix()
        for link in dict.fromkeys(page.links):
            parts = urlsplit(link)
            if parts.scheme or parts.netloc:
                continue  # other sites, mail, phone and data links are not checked
            target = local_target(root, path, link)
            if target is None:
                broken[name].append(f"broken link {link}")
            elif parts.fragment and target in parsed and parts.fragment != "top" \
                    and unquote(parts.fragment) not in parsed[target].ids:
                broken[name].append(f"no anchor for {link}")
    return {p.relative_to(root).as_posix(): page for p, page in parsed.items()}, broken


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url):
    """(status, final url, content type, text). Status 0 means no answer."""
    request = urllib.request.Request(quote(url, safe=":/?&=%#+,;@!$'()*[]~-._"), headers={"User-Agent": AGENT})
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=15) as r:
            kind = r.headers.get_content_type()
            body = r.read(MAX_BYTES) if kind == "text/html" or urlsplit(url).path == "/robots.txt" else b""
            return r.status, r.geturl(), kind, body.decode(r.headers.get_content_charset() or "utf-8", "replace")
    except urllib.error.HTTPError as error:
        with error:
            target = error.headers.get("Location")
            return error.code, urljoin(url, target) if target else url, "", ""
    except (OSError, ValueError, LookupError):
        return 0, url, "", ""


def tidy(url):
    """Drop the fragment, and treat /folder/index.html as /folder/."""
    url = urldefrag(url)[0]
    return url[:-len("index.html")] if url.endswith("/index.html") else url


def check_site(start, get=fetch, allowed=lambda url: True, max_pages=100, delay=0.5):
    """Crawl one host from `start`. Returns (pages, broken, urls left unchecked)."""
    host = urlsplit(start).netloc
    scheme = urlsplit(start).scheme
    start = tidy(start)
    if not urlsplit(start).path:
        start += "/"
    queue, sources, pages, broken, anchors = [start], {start: []}, {}, defaultdict(list), []
    done, alias = set(), {}
    while queue and len(done) < max_pages:
        url = queue.pop(0)
        if not allowed(url):
            continue
        if done:
            time.sleep(delay)
        done.add(url)
        status, final, kind, text = get(url)
        if 300 <= status < 400:
            target = tidy(final)
            parts = urlsplit(target)
            if (parts.scheme, parts.netloc) != (scheme, host) or not allowed(target) or target == url:
                broken[url].append(f"redirect refused {target}")
                continue
            alias[url] = target
            cursor = target
            for _ in range(len(alias) + 1):
                if cursor == url:
                    broken[url].append("redirect loop")
                    break
                if cursor not in alias or alias[cursor] == cursor:
                    break
                cursor = alias[cursor]
            if target not in sources:
                sources[target] = [url]
                queue.append(target)
            continue
        if status == 0 or status >= 400:
            for source in sources[url] or [url]:
                broken[source].append(f"broken link {url} ({status or 'no answer'})")
            continue
        if kind != "text/html" or urlsplit(final).netloc != host:
            continue
        name = alias[url] = tidy(final)  # two addresses that lead to one page are read once
        if name in pages:
            continue
        page = pages[name] = Page(text)
        for link in dict.fromkeys(page.links):
            target, fragment = urldefrag(urljoin(final, link))
            target = tidy(target)
            parts = urlsplit(target)
            if parts.scheme != scheme or parts.netloc != host:
                continue
            if fragment and fragment != "top":
                anchors.append((name, target, unquote(fragment), link))
            if target not in sources:
                sources[target] = []
                queue.append(target)
            sources[target].append(name)
    for source, target, fragment, link in anchors:
        target = alias.get(target, target)
        if target in pages and fragment not in pages[target].ids:
            broken[source].append(f"no anchor for {link}")
    return pages, broken, len([u for u in queue if allowed(u)])


def robots(start):
    parser = urllib.robotparser.RobotFileParser()
    status, _, _, body = fetch(urljoin(start, "/robots.txt"))
    if status == 200:
        parser.set_url(urljoin(start, "/robots.txt"))
        parser.parse(body.splitlines())
        return lambda url: parser.can_fetch(AGENT, url)
    return lambda url: status in (404, 410)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("where", help="a folder, or an http(s) address of a site you own")
    ap.add_argument("--max-pages", type=int, default=100, help="most addresses to fetch from a live site")
    ap.add_argument("--delay", type=float, default=0.5, help="seconds between requests to a live site")
    args = ap.parse_args(argv)
    left = 0
    if args.where.startswith(("http://", "https://")):
        pages, broken, left = check_site(args.where, allowed=robots(args.where), max_pages=args.max_pages,
                                         delay=args.delay)
    elif Path(args.where).is_dir():
        pages, broken = check_folder(args.where)
    else:
        print(f"site-check: {args.where} is not a folder or an http address", file=sys.stderr)
        return 2
    lines = report(pages, broken)
    for line in lines:
        print(line)
    if not pages:
        print("site-check: no HTML page could be read", file=sys.stderr)
        return 2
    note = f", {left} address(es) not checked (raise --max-pages)" if left else ""
    print(f"{len(pages)} page(s), {len(lines)} problem(s){note}")
    return 1 if lines or left else 0


if __name__ == "__main__":
    sys.exit(main())
