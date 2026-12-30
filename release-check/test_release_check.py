import datetime as dt
import os
import subprocess
import sys
import tempfile
import unittest

import release_check as r

HERE = os.path.dirname(os.path.abspath(__file__))
TODAY = dt.date(2026, 3, 1)
LIST = [{"id": "a", "what": "A"}]


def sheet(**answer):
    return {"version": "1", "commit": "abc1234", "decided_by": "sam", "items": {"a": answer}}


class Release(unittest.TestCase):
    def why(self, s, checklist=LIST, commit=None):
        return r.blockers(checklist, s, HERE, TODAY, commit)

    def test_go_and_unknown(self):
        self.assertEqual(self.why(sheet(status="pass", proof="log")), [])
        for answer in ({}, {"status": "unknown"}, {"status": "Pass", "proof": "x"}, {"status": "pass"}):
            self.assertEqual(len(self.why(sheet(**answer))), 1, answer)
        self.assertEqual(len(self.why({})), 4)

    def test_extra_item_and_wrong_commit(self):
        s = sheet(status="pass", proof="log")
        s["items"]["b"] = {"status": "pass"}
        self.assertIn("b: not on the checklist", self.why(s))
        self.assertEqual(self.why(sheet(status="pass", proof="x"), commit="abc1234ffff"), [])
        self.assertTrue(self.why(sheet(status="pass", proof="x"), commit="fff0000"))

    def test_skip_file_and_age(self):
        skip = sheet(status="skip", reason="n/a")
        self.assertTrue(self.why(skip))
        self.assertEqual(self.why(skip, [{**LIST[0], "may_skip": True}]), [])
        self.assertTrue(self.why(sheet(status="pass", proof="nope"), [{**LIST[0], "proof_is_file": True}]))
        aged = [{**LIST[0], "max_age_days": 7}]
        self.assertEqual(self.why(sheet(status="pass", proof="x", checked=dt.date(2026, 2, 22)), aged), [])
        for day in (dt.date(2026, 2, 21), dt.date(2026, 4, 1), "", None):
            self.assertTrue(self.why(sheet(status="pass", proof="x", checked=day), aged), day)

    def test_command_line_new_is_no_go_and_never_overwrites(self):
        def run(*args):
            return subprocess.run([sys.executable, os.path.join(HERE, "release_check.py"), *args],
                                  capture_output=True, text=True)
        listing = os.path.join(HERE, "checklist.example.yaml")
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "s.yaml")
            self.assertEqual(run("new", listing, "2.4.0", path).returncode, 0)
            self.assertEqual(run("check", listing, path).returncode, 1)
            self.assertEqual(run("new", listing, "2.4.0", path).returncode, 2)
        self.assertEqual(run("check", listing, "missing.yaml").returncode, 2)


if __name__ == "__main__":
    unittest.main()
