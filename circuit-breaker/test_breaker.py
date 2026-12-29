import contextlib
import datetime as dt
import io
import json
import os
import sys
import tempfile
import unittest

import breaker as b

T0 = dt.datetime(2030, 1, 1, tzinfo=dt.timezone.utc)
CFG = b.load_config()


def after(state, *causes, now=T0, cfg=CFG):
    """Feed runs in a row; None is a good run."""
    event = None
    for c in causes:
        state, event = b.after_run(state, c is None, c, now, cfg)
    return state, event


class Rules(unittest.TestCase):
    def test_opens_on_the_second_same_cause(self):
        self.assertEqual(after({}, "network")[1], None)
        state, event = after({}, "network", "network")
        self.assertEqual((state["open"], event), (True, "open"))

    def test_a_different_cause_restarts_the_count(self):
        self.assertFalse(after({}, "network", "timeout", "network")[0]["open"])

    def test_a_good_run_resets_the_count(self):
        self.assertFalse(after({}, "network", None, "network")[0]["open"])

    def test_unknown_cause_needs_four(self):
        self.assertFalse(after({}, *["other"] * 3)[0]["open"])
        self.assertTrue(after({}, *["other"] * 4)[0]["open"])

    def test_hold_then_probe_then_close(self):
        state, _ = after({}, "network", "network")
        wait = dt.timedelta(minutes=CFG["probe_minutes"])
        self.assertEqual(b.gate(state, T0 + wait - dt.timedelta(seconds=1), CFG)[0], "hold")
        self.assertEqual(b.gate(state, T0 + wait, CFG)[0], "probe")
        self.assertEqual(b.gate(state, T0, CFG, force=True)[0], "probe")
        state, event = after(state, None, now=T0 + wait)
        self.assertEqual((state["open"], event), (False, "close"))
        self.assertEqual(b.gate(state, T0 + wait, CFG)[0], "run")

    def test_a_failed_probe_restarts_the_wait(self):
        state, _ = after({}, "network", "network")
        later = T0 + dt.timedelta(minutes=CFG["probe_minutes"])
        for cause in ("network", "timeout"):
            again, _ = after(state, cause, now=later)
            self.assertTrue(again["open"])
            self.assertEqual(b.gate(again, later + dt.timedelta(minutes=1), CFG)[0], "hold")

    def test_new_cause_on_a_probe_is_an_event_once(self):
        state, _ = after({}, "network", "network")
        state, event = after(state, "timeout")
        self.assertEqual(event, "cause_changed")
        self.assertIsNone(after(state, "timeout")[1])

    def test_ignored_cause_never_opens(self):
        cfg = {**CFG, "ignored_causes": ["usage_limit"]}
        self.assertFalse(after({}, *["usage_limit"] * 9, cfg=cfg)[0]["open"])


class Cause(unittest.TestCase):
    def test_every_phrase_in_the_table(self):
        for phrase, cause in CFG["cause_phrases"].items():
            self.assertEqual(b.derive_cause(f"Error: {phrase.upper()}!", CFG), cause)

    def test_order(self):
        self.assertEqual(b.derive_cause("rate limit\nblocked_by: disk_full\n", CFG, timed_out=True), "disk_full")
        self.assertEqual(b.derive_cause("rate limit", CFG, timed_out=True), "timeout")
        self.assertEqual(b.derive_cause("", CFG), "other")


class Cli(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = os.path.join(tmp.name, "state")

    def cli(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = b.main(list(args))
        return code, out.getvalue()

    def job(self, code, *flags):
        return self.cli("run", "--job", "demo", "--state-dir", self.dir, *flags, "--", sys.executable, "-c", code)

    def test_full_cycle(self):
        bad = "import sys; print('connection refused'); sys.exit(3)"
        self.assertEqual(self.job(bad)[0], 3)
        code, out = self.job(bad)
        self.assertEqual(code, 3)
        self.assertIn("BREAKER open demo", out)
        code, out = self.job("print('ran')")
        self.assertEqual(code, b.HELD)
        self.assertNotIn("ran", out)
        self.assertIn("1 open of 1", self.cli("status", "--state-dir", self.dir)[1])
        code, out = self.job("print('ran')", "--force")
        self.assertEqual(code, 0)
        self.assertIn("BREAKER close demo", out)

    def test_state_never_holds_job_output(self):
        self.job("import sys; print('private words'); sys.exit(1)")
        with open(os.path.join(self.dir, "demo.json")) as f:
            self.assertNotIn("private", json.dumps(json.load(f)))

    def test_timeout_is_a_cause(self):
        code, out = self.job("import time; time.sleep(30)", "--timeout", "0.5")
        self.assertEqual(code, b.TIMED_OUT)
        self.assertIn("FAILED demo: timeout", out)

    def test_missing_command(self):
        code, out = self.cli("run", "--job", "x", "--state-dir", self.dir, "--", "no-such-command-here")
        self.assertEqual(code, 127)
        self.assertIn("missing_command", out)

    def test_job_name_cannot_leave_the_state_folder(self):
        with self.assertRaises(ValueError):
            b.state_path(self.dir, "../x")

    def test_example_config_loads_and_typos_do_not(self):
        here = os.path.dirname(os.path.abspath(__file__))
        self.assertEqual(b.load_config(os.path.join(here, "breaker.example.yaml"))["open_after"], 2)
        os.makedirs(self.dir)
        p = os.path.join(self.dir, "c.yaml")
        with open(p, "w") as f:
            f.write("open_afer: 1\n")
        with self.assertRaises(ValueError):
            b.load_config(p)


if __name__ == "__main__":
    unittest.main()
