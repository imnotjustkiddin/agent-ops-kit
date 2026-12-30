import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import unittest

import session_cost as s

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, "examples", "logs")
ALL = dt.datetime(2000, 1, 1, tzinfo=dt.timezone.utc)


class Cost(unittest.TestCase):
    def test_repeated_lines_count_once_and_keep_the_largest(self):
        calls, results, bad = s.read_logs(SAMPLE, ALL)
        r = s.report(calls, results, 10)
        self.assertEqual((r["replies"], bad), (5, 0))
        self.assertEqual(r["by_kind"], {"input": 3800, "cache write": 45000, "cache read": 62000, "output": 2400})
        self.assertEqual(dict(r["by_thread"]), {"main thread": 90100, "subagents": 23100})
        self.assertEqual(r["by_project"], [("demo-shop", 113200)])
        self.assertEqual(r["tool_results"][0], {"tool": "Read", "results": 1, "est_tokens": 12000})

    def test_a_copied_file_adds_nothing_and_bad_lines_are_counted(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(SAMPLE, "demo-shop", "s1.jsonl")) as f:
                text = f.read()
            for name in ("a.jsonl", "b.jsonl"):
                with open(os.path.join(d, name), "w") as f:
                    f.write(text + "not json\n[1]\n")
            calls, results, bad = s.read_logs(d, ALL)
            self.assertEqual((len(calls), len(results), bad), (3, 2, 4))

    def test_days_window(self):
        calls, results, _ = s.read_logs(SAMPLE, dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc))
        self.assertEqual((calls, results), ({}, {}))

    def test_command_line(self):
        def run(*args):
            return subprocess.run([sys.executable, os.path.join(HERE, "session_cost.py"), *args],
                                  capture_output=True, text=True)
        r = run("--logs", SAMPLE, "--days", "36500", "--json")
        self.assertEqual(json.loads(r.stdout)["tokens"], 113200)
        self.assertNotIn("Looking", run("--logs", SAMPLE, "--days", "36500").stdout)
        self.assertEqual(run("--logs", os.path.join(HERE, "nope")).returncode, 2)


if __name__ == "__main__":
    unittest.main()
