import contextlib
import datetime as dt
import io
import json
import os
import tempfile
import unittest

import follow_up as fu

HERE = os.path.dirname(os.path.abspath(__file__))
D = dt.date.fromisoformat


class Timing(unittest.TestCase):
    def setUp(self):
        self.cfg = fu.load_config(os.path.join(HERE, "timing.example.json"))

    def test_skips_weekends_and_a_date_range(self):
        # Fri 18 Dec + 3 send days: 21, 22, 23
        self.assertEqual(fu.next_touch(D("2026-12-18"), 1, self.cfg), D("2026-12-23"))
        self.assertEqual(fu.next_touch(D("2026-12-23"), 1, self.cfg), D("2027-01-06"))

    def test_status(self):
        row = {"last_touch": "2026-12-01", "touches": "2"}
        self.assertEqual(fu.plan(row, D("2026-12-08"), self.cfg), ("2026-12-08", "due"))
        self.assertEqual(fu.plan(row, D("2026-12-09"), self.cfg)[1], "overdue")
        self.assertEqual(fu.plan(row, D("2026-12-07"), self.cfg)[1], "wait")
        # overdue on a Saturday waits for Monday
        self.assertEqual(fu.plan(row, D("2026-12-12"), self.cfg), ("2026-12-14", "wait"))
        self.assertEqual(fu.plan({**row, "touches": "4"}, D("2026-12-09"), self.cfg), ("", "stop"))

    def test_bad_config_and_rows_are_errors(self):
        with tempfile.TemporaryDirectory() as tmp:
            for i, bad in enumerate(({"skipdates": []}, {"gaps": [0]}, {"skip_weekdays": fu.DAYS})):
                path = os.path.join(tmp, f"{i}.json")
                with open(path, "w") as f:
                    json.dump(bad, f)
                with self.assertRaises(ValueError):
                    fu.load_config(path)
            path = os.path.join(tmp, "c.csv")
            with open(path, "w") as f:
                f.write("name,last_touch,touches\nA,soon,1\n")
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(fu.main([path]), 2)


if __name__ == "__main__":
    unittest.main()
