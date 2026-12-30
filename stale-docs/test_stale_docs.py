import datetime as dt
import os
import subprocess
import sys
import tempfile
import unittest

import stale_docs as s

HERE = os.path.dirname(os.path.abspath(__file__))
TODAY = dt.date(2026, 3, 1)


class StaleDocs(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name

    def one(self, text, today=TODAY, **kw):
        with open(os.path.join(self.dir, "d.md"), "w") as f:
            f.write(text)
        return s.check([{"name": "d", "max_age_days": 30, "path": "d.md", **kw}], today, self.dir)[0]

    def test_newest_review_line_counts(self):
        r = self.one("Last reviewed: 2025-01-01\n**Last updated:** 2026-02-19\n")
        self.assertEqual((r["status"], r["age_days"]), ("fresh", 10))

    def test_limit_is_inclusive(self):
        self.assertEqual(self.one("Last reviewed: 2026-01-30")["status"], "fresh")
        self.assertEqual(self.one("Last reviewed: 2026-01-29")["status"], "stale")

    def test_unreadable_dates_are_not_a_pass(self):
        for text in ("no date here", "Last reviewed: 2026-02-30", "Last reviewed: 2027-01-01",
                     "I last reviewed: 2026-02-28 the thing"):
            self.assertEqual(self.one(text)["status"], "unknown", text)
        self.assertEqual(s.check([{"name": "x", "max_age_days": 1, "path": "gone"}], TODAY, self.dir)[0]["status"],
                         "unknown")

    def test_git_date(self):
        env = {**os.environ, "GIT_COMMITTER_DATE": "2026-02-01T12:00:00", "GIT_AUTHOR_DATE": "2026-02-01T12:00:00",
               "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
        self.assertEqual(self.one("x", date_from="git")["status"], "unknown")
        for args in (["init", "-q"], ["add", "d.md"],
                     ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "d"]):
            subprocess.run(["git", *args], cwd=self.dir, env=env, check=True)
        self.assertEqual(self.one("x", date_from="git")["age_days"], 28)

    def test_command_line(self):
        def run(*args):
            return subprocess.run([sys.executable, "stale_docs.py", *args], cwd=HERE, capture_output=True, text=True)
        r = run("docs.example.yaml", "--today", "2026-03-01")
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("2 of 4", r.stdout)
        self.assertEqual(run("missing.yaml").returncode, 2)


if __name__ == "__main__":
    unittest.main()
