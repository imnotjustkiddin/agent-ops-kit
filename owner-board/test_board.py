import contextlib
import datetime as dt
import io
import json
import os
import tempfile
import unittest

import board

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, "sample")
NOW = dt.datetime(2026, 3, 2, 9, tzinfo=dt.timezone.utc)


def states(folder, name):
    return [state for state, _ in board.section(folder, name, NOW)]


class Board(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = tmp.name

    def put(self, name, data):
        with open(os.path.join(self.tmp, name), "w", encoding="utf-8") as f:
            f.write(data if isinstance(data, str) else json.dumps(data))

    def run_main(self, *args):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return board.main(list(args))

    def test_sample(self):
        self.assertEqual(states(SAMPLE, "jobs.json"), ["FAILED", "STALE", "UNKNOWN", "OK"])
        self.assertEqual(states(SAMPLE, "dates.json"), ["OVERDUE", "DUE", "LATER"])
        self.assertEqual(states(SAMPLE, "spend.json")[0], "UNKNOWN")

    def test_missing_or_broken_files_are_unknown(self):
        for name in board.FILES:
            self.assertEqual(states(self.tmp, name), ["UNKNOWN"])
            for bad in ("{", "[1]", "3", "[" * 100000):
                self.put(name, bad)
                self.assertEqual(states(self.tmp, name), ["UNKNOWN"], (name, bad[:5]))

    def test_nothing_is_ok_without_evidence(self):
        ok = {"name": "a", "last_run": "2026-03-02T08:00:00Z", "every_hours": 4, "result": "ok"}
        for change in ({"result": "done"}, {"every_hours": "4"}, {"every_hours": float("nan")},
                       {"last_run": "2027-01-01"}, {"last_run": 5}):
            self.put("jobs.json", [{**ok, **change}])
            self.assertEqual(states(self.tmp, "jobs.json"), ["UNKNOWN"], change)

    def test_old_and_over_spend(self):
        data = {"as_of": "2026-01-01", "budget": 10, "items": [{"name": "a", "amount": 5}]}
        self.put("spend.json", data)
        self.assertEqual(states(self.tmp, "spend.json")[0], "STALE")
        self.put("spend.json", {**data, "budget": 4})
        self.assertEqual(states(self.tmp, "spend.json")[0], "OVER")

    def test_data_is_escaped(self):
        attack = '<script>alert(1)</script><img src=x onerror="a">'
        self.put("jobs.json", [{"name": attack}])
        self.put("decisions.json", [{"question": attack + "\ud800"}])
        self.put("spend.json", {"currency": attack, "items": [{"name": attack, "amount": 1}]})
        out = os.path.join(self.tmp, "b.html")
        self.assertEqual(self.run_main(self.tmp, "--out", out), 1)
        with open(out, encoding="utf-8") as f:
            page = f.read()
        self.assertNotIn("<script", page)
        self.assertNotIn("<img", page)
        self.assertIn("default-src 'none'", page)

    def test_exit_codes_and_inputs_are_not_overwritten(self):
        for name in board.FILES:
            self.put(name, {"as_of": "2026-03-01", "budget": 9, "items": [{"name": "a", "amount": 1}]}
                     if name == "spend.json" else [])
        out = os.path.join(self.tmp, "b.html")
        self.assertEqual(self.run_main(self.tmp, "--out", out, "--now", "2026-03-02"), 0)
        self.assertEqual(self.run_main(self.tmp, "--out", os.path.join(self.tmp, "jobs.json")), 2)
        self.assertEqual(self.run_main(os.path.join(self.tmp, "nope"), "--out", out), 2)
        self.assertEqual(self.run_main(self.tmp, "--out", out, "--now", "soon"), 2)


if __name__ == "__main__":
    unittest.main()
