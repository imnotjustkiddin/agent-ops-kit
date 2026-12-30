import contextlib
import io
import unittest
from pathlib import Path

import site_check as s

SITE = str(Path(__file__).parent / "sample_site")
GOOD = ('<html lang="en"><head><title>{}</title><meta name="description" content="d">'
        '<meta name="viewport" content="w"></head><body><h1>h</h1>{}</body></html>')


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = s.main(list(argv))
    return code, out.getvalue()


class Folder(unittest.TestCase):
    def test_sample(self):
        code, out = run(SITE)
        self.assertEqual(code, 1)
        for part in ("broken link menu.html", "broken link bread.png", "no anchor for docs/#delivery",
                     "no meta description", "same title", "no alt"):
            self.assertIn(part, out)

    def test_link_out_of_the_folder_is_broken(self):
        root = Path(SITE).resolve()
        self.assertIsNone(s.local_target(root, root / "index.html", "../../test_site_check.py"))

    def test_not_a_folder(self):
        self.assertEqual(run("no-such-folder")[0], 2)

    def test_svg_title_is_not_the_page_title(self):
        self.assertEqual(s.Page("<svg><title>icon</title></svg>").title, "")


class Live(unittest.TestCase):
    """A made-up site served by a function, so no network is used."""
    WEB = {"https://a.example/": GOOD.format("one", '<a href="/two#x">2</a><a href="/gone">g</a>'
                                             '<a href="https://other.example/">o</a>'),
           "https://a.example/two": GOOD.format("two", '<a href="/">1</a>')}

    def get(self, url):
        self.asked.append(url)
        return (200, url, "text/html", self.WEB[url]) if url in self.WEB else (404, url, "", "")

    def setUp(self):
        self.asked = []

    def test_crawl(self):
        pages, broken, left = s.check_site("https://a.example", self.get, delay=0)
        self.assertEqual(s.report(pages, broken), ["https://a.example/: broken link https://a.example/gone (404)",
                                                   "https://a.example/: no anchor for /two#x"])
        self.assertEqual(left, 0)
        self.assertNotIn("https://other.example/", self.asked)

    def test_index_html_is_the_same_page_as_its_folder(self):
        self.WEB = {"https://a.example/": GOOD.format("one", '<a href="index.html">home</a>')}
        pages, broken, _ = s.check_site("https://a.example/", self.get, delay=0)
        self.assertEqual((list(pages), s.report(pages, broken)), (["https://a.example/"], []))

    def test_page_limit_is_reported(self):
        self.assertEqual(s.check_site("https://a.example/", self.get, max_pages=1, delay=0)[2], 2)

    def test_blocked_by_robots(self):
        s.check_site("https://a.example/", self.get, allowed=lambda u: not u.endswith("/gone"), delay=0)
        self.assertNotIn("https://a.example/gone", self.asked)


if __name__ == "__main__":
    unittest.main()
