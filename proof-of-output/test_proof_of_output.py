import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

import proof_of_output as p

HERE = os.path.dirname(os.path.abspath(__file__))


class Check(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name

    def make(self, name, content, age_hours=0):
        path = os.path.join(self.dir, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(content.encode() if isinstance(content, str) else content)
        t = time.time() - age_hours * 3600
        os.utime(path, (t, t))
        return path

    def status(self, path, **extra):
        return p.check_job({"path": path, "max_age_hours": 24, **extra}, self.dir, time.time())[0]

    def test_good_missing_stale(self):
        self.make("a.txt", "12 orders shipped")
        self.make("old.txt", "12 orders shipped", age_hours=48)
        self.assertEqual(self.status("a.txt"), "ok")
        self.assertEqual(self.status("nope.txt"), "missing")
        self.assertEqual(self.status("old.txt"), "stale")

    def test_newest_match_is_judged(self):
        self.make("out/1.txt", "real", age_hours=2)
        self.make("out/2.txt", "", age_hours=1)
        self.assertEqual(self.status("out/*.txt"), "empty")
        self.make("out/3.txt", "real again")
        self.assertEqual(self.status("out/*.txt"), "ok")

    def test_empty_shapes(self):
        for name, content in (("a.txt", ""), ("b.txt", " \n\n"), ("c.json", "[]"), ("d.json", "{}\n"),
                              ("e.csv", "id,total\n")):
            self.make(name, content)
            self.assertEqual(self.status(name), "empty", name)
        self.make("f.json", "[1,")
        self.assertEqual(self.status("f.json"), "broken")
        self.make("g.txt", "hi")
        self.assertEqual(self.status("g.txt", min_bytes=10), "empty")

    def test_placeholders(self):
        for text in ("TODO", "Coming soon.", "n/a", "Intro\nLorem ipsum dolor", "Hello {{ first_name }},"):
            self.make("a.txt", text)
            self.assertEqual(self.status("a.txt"), "placeholder", text)
        self.make("b.txt", "Done: 3. TODO items left: 1.")
        self.assertEqual(self.status("b.txt"), "ok")
        self.make("c.txt", "Hello {{name}}")
        self.assertEqual(self.status("c.txt", placeholders=False), "ok")
        self.make("d.txt", "Report: no data returned")
        self.assertEqual(self.status("d.txt", reject=["no data"]), "placeholder")

    def test_binary_passes_on_size_and_age(self):
        self.make("a.png", b"\x89PNG\0\0\1")
        self.assertEqual(self.status("a.png"), "ok")

    def run_cli(self, config):
        path = self.make("jobs.yaml", config)
        return subprocess.run([sys.executable, os.path.join(HERE, "proof_of_output.py"), path, "--json"],
                              capture_output=True, text=True, cwd=os.path.abspath(os.sep))

    def test_exit_codes(self):
        self.make("a.txt", "real")
        r = self.run_cli("jobs: {a: {path: a.txt, max_age_hours: 1}}")
        self.assertEqual((r.returncode, json.loads(r.stdout)[0]["status"]), (0, "ok"))
        self.assertEqual(self.run_cli("jobs: {a: {path: b.txt, max_age_hours: 1}}").returncode, 1)
        for bad in ("jobs: {}", "[]", "jobs: {a: {path: a.txt}}", "jobs: {a: {path: a.txt, max_age_hour: 1}}",
                    "jobs: {a: {path: a.txt, max_age_hours: 1, reject: ['(']}}", "jobs: ["):
            r = self.run_cli(bad)
            self.assertEqual(r.returncode, 2, bad)
            self.assertIn("cannot use", r.stderr)


if __name__ == "__main__":
    unittest.main()
