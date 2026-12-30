import contextlib
import fcntl
import io
import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest

import night_runner as n

HERE = os.path.dirname(os.path.abspath(__file__))


def job(name, code, **extra):
    return {"name": name, "command": [sys.executable, "-c", code], **extra}


class Runner(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.file = os.path.join(self.dir, "jobs.yaml")

    def write(self, *jobs, **top):
        with open(self.file, "w") as f:
            n.yaml.safe_dump({"jobs": list(jobs), **top}, f)

    def cli(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = n.main([*args, "--state-dir", os.path.join(self.dir, ".night-runner")])
        return code, out.getvalue()

    def go(self):
        return self.cli("run", self.file, "--go")

    def exists(self, name):
        return os.path.exists(os.path.join(self.dir, name))

    def test_dry_run_is_the_default_and_runs_nothing(self):
        self.write(job("a", "open('ran','w')", check=[sys.executable, "-c", "open('checked','w')"]))
        code, out = self.cli("run", self.file)
        self.assertEqual(code, 0)
        self.assertIn("WOULD RUN a", out)
        self.assertFalse(self.exists("ran") or self.exists("checked") or self.exists(".night-runner"))

    def test_runs_in_order_and_logs_output(self):
        self.write(job("a", "print('first words')"), job("b", "print('second words')"))
        self.assertEqual(self.go()[0], 0)
        with open(os.path.join(self.dir, ".night-runner", "runner.log")) as f:
            log = f.read()
        self.assertLess(log.index("first words"), log.index("second words"))

    def test_check_skips_and_broken_check_fails(self):
        self.write(job("a", "open('ran','w')", check=[sys.executable, "-c", "raise SystemExit(1)"]),
                   job("b", "open('ran','w')", check=[sys.executable, "-c", "raise SystemExit(2)"]))
        code, out = self.go()
        self.assertEqual(code, n.FAILED)
        self.assertIn("SKIP a: no work", out)
        self.assertIn("FAIL b: check exit 2", out)
        self.assertFalse(self.exists("ran"))

    def test_stops_after_repeated_failures_until_reset(self):
        self.write(job("a", "open('tries','a').write('x'); raise SystemExit(4)"), max_failures=2)
        for _ in range(3):
            code, out = self.go()
        self.assertIn("STOPPED a", out)
        with open(os.path.join(self.dir, "tries")) as f:
            self.assertEqual(f.read(), "xx")
        self.cli("reset", self.file, "a")
        self.assertIn("FAIL a: exit 4", self.go()[1])

    def test_timeout_kills_the_whole_group_and_nothing_else(self):
        bystander = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
        self.addCleanup(bystander.wait)
        self.addCleanup(bystander.kill)
        child = "import time; time.sleep(1.5); open('grandchild-lived','w')"
        self.write(job("a", f"import subprocess,sys,time; subprocess.Popen([sys.executable,'-c',{child!r}]); "
                            "time.sleep(30)", timeout=0.5))
        code, out = self.go()
        self.assertEqual(code, n.FAILED)
        self.assertIn("timed out", out)
        time.sleep(1.8)
        self.assertFalse(self.exists("grandchild-lived"))
        self.assertIsNone(bystander.poll())

    def test_stopping_the_runner_stops_the_job(self):
        self.write(job("a", "import time; open('up','w'); time.sleep(1.5); open('lived','w')"))
        p = subprocess.Popen([sys.executable, os.path.join(HERE, "night_runner.py"), "run", self.file, "--go"],
                             stdout=subprocess.DEVNULL)
        for _ in range(100):
            if self.exists("up"):
                break
            time.sleep(0.05)
        p.send_signal(signal.SIGTERM)
        self.assertEqual(p.wait(timeout=10), 128 + signal.SIGTERM)
        time.sleep(1.8)
        self.assertFalse(self.exists("lived"))

    def test_lock_stops_a_second_run(self):
        self.write(job("a", "open('ran','w')"))
        os.makedirs(os.path.join(self.dir, ".night-runner"))
        with open(os.path.join(self.dir, ".night-runner", "lock"), "w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.assertEqual(self.go()[0], n.BUSY)
        self.assertFalse(self.exists("ran"))

    def test_missing_command_is_a_failure(self):
        self.write({"name": "a", "command": ["no-such-command-here"]})
        self.assertIn("exit 127", self.go()[1])

    def test_bad_files_are_refused(self):
        for bad in ({"name": "../x", "command": ["true"]}, {"name": "a", "command": "echo hi"},
                    {"name": "a", "command": ["true"], "tiemout": 1}, {"name": "a", "command": ["true"], "timeout": 0}):
            self.write(bad)
            self.assertEqual(self.go()[0], n.BAD_FILE, bad)

    def test_sample_file_loads(self):
        jobs, limit = n.load_jobs(os.path.join(HERE, "sample", "jobs.yaml"))
        self.assertEqual((len(jobs), limit), (2, 3))


if __name__ == "__main__":
    unittest.main()
