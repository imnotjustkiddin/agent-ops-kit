import datetime as dt
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "work_gate.py")
TUESDAY, MONDAY = "2026-03-03", "2026-03-02"


class WorkGate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.write("g.yaml", 'gates:\n  a:\n    - new_files: "*.txt"\n  b:\n    - new_lines: log.csv\n'
                             '  c:\n    - command: cat q\n  d:\n    - weekdays: [mon]\n  bad:\n    - nope: 1\n')

    def write(self, name, text, mode="w"):
        with open(os.path.join(self.dir, name), mode) as f:
            f.write(text)

    def gate(self, action, name, *cmd, today=TUESDAY):
        args = [sys.executable, TOOL, action, os.path.join(self.dir, "g.yaml"), name, "--today", today, "--allow-command"]
        if cmd:
            args += ["--", sys.executable, "-c", cmd[0]]
        return subprocess.run(args, capture_output=True, text=True, cwd=self.dir)

    def test_new_file_wakes_once(self):
        self.assertEqual(self.gate("check", "a").returncode, 1)
        self.write("one.txt", "x")
        self.assertEqual(self.gate("check", "a").returncode, 0)
        self.assertEqual(self.gate("run", "a", "pass").returncode, 0)
        self.assertEqual(self.gate("check", "a").returncode, 1)

    def test_failed_run_keeps_the_work(self):
        self.write("one.txt", "x")
        self.assertEqual(self.gate("run", "a", "raise SystemExit(3)").returncode, 3)
        self.assertEqual(self.gate("check", "a").returncode, 0)

    def test_work_that_arrives_during_a_run_is_kept(self):
        self.write("one.txt", "x")
        self.gate("run", "a", "open('two.txt', 'w').write('y')")
        self.assertIn("two.txt", self.gate("check", "a").stdout)

    def test_skip_does_not_run_the_command(self):
        r = self.gate("run", "a", "open('ran', 'w')")
        self.assertEqual(r.returncode, 0)
        self.assertFalse(os.path.exists(os.path.join(self.dir, "ran")))

    def test_new_lines(self):
        self.write("log.csv", "h\n1\n")
        self.gate("mark", "b")
        self.assertEqual(self.gate("check", "b").returncode, 1)
        self.write("log.csv", "2\n", "a")
        self.assertIn("1 new line", self.gate("check", "b").stdout)

    def test_command_and_its_failure(self):
        self.assertEqual(self.gate("check", "c").returncode, 2)  # no file: unknown, not "no work"
        self.write("q", "")
        self.assertEqual(self.gate("check", "c").returncode, 1)
        self.write("q", "job\n")
        self.assertEqual(self.gate("check", "c").returncode, 0)

    def test_weekday_and_bad_config(self):
        self.assertEqual(self.gate("check", "d", today=MONDAY).returncode, 0)
        self.assertEqual(self.gate("check", "d").returncode, 1)
        self.assertEqual(self.gate("check", "bad").returncode, 2)
        self.assertEqual(self.gate("check", "missing").returncode, 2)


if __name__ == "__main__":
    unittest.main()
