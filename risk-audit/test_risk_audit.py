import os
import subprocess
import sys
import tempfile
import unittest

import risk_audit as r

HERE = os.path.dirname(os.path.abspath(__file__))
ALL = {"private_data": ["a"], "outside_text": ["b"], "can_send": ["c"]}


class Audit(unittest.TestCase):
    def test_three_legs_need_a_guard(self):
        self.assertEqual(r.audit(ALL)[0], "FAIL")
        self.assertEqual(r.audit({**ALL, "guard": {"how": "split", "note": "two steps"}})[0], "guarded")
        for leg in r.LEGS:
            self.assertEqual(r.audit({**ALL, leg: []})[0], "ok", leg)

    def test_weak_guards_and_vague_answers_fail(self):
        for guard in (True, "careful prompt", {"how": "prompt", "note": "x"}, {"how": "split"},
                      {"how": ["split"], "note": "x"}, {"how": "split", "note": " "}):
            self.assertEqual(r.audit({**ALL, "guard": guard})[0], "FAIL", guard)
        for value in (None, False, "none"):
            self.assertEqual(r.audit({**ALL, "can_send": value})[0], "FAIL", value)
        self.assertEqual(r.audit({"name": "x"})[0], "FAIL")

    def run_cli(self, path):
        return subprocess.run([sys.executable, os.path.join(HERE, "risk_audit.py"), path],
                              capture_output=True, text=True)

    def test_command_line(self):
        self.assertEqual(self.run_cli(os.path.join(HERE, "jobs.example.yaml")).returncode, 1)
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "j.yaml")
            for text, code in (("jobs: [{name: a, private_data: [], outside_text: [], can_send: []}]", 0),
                               ("jobs: []", 2), ("jobs: [{name: a, can_sent: []}]", 2),
                               ("jobs: [{name: a}, {name: a}]", 2), ("jobs: [", 2)):
                with open(path, "w") as f:
                    f.write(text)
                self.assertEqual(self.run_cli(path).returncode, code, text)


if __name__ == "__main__":
    unittest.main()
