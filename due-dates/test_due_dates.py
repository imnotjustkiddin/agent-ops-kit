import datetime as dt
import os
import subprocess
import sys
import tempfile
import unittest

import due_dates as d

HERE = os.path.dirname(os.path.abspath(__file__))
D = dt.date


def item(**kw):
    return {"what": "x", "owner": "sam", "due": D(2026, 3, 31), **kw}


class DueDates(unittest.TestCase):
    def check(self, i, today):
        return d.check([i], today, HERE)

    def test_warns_inside_the_lead_only(self):
        self.assertEqual(self.check(item(lead_days=10), D(2026, 3, 20)), [])
        self.assertEqual(self.check(item(lead_days=11), D(2026, 3, 20))[0]["days_left"], 11)

    def test_notice_period_moves_the_date_to_act(self):
        x = self.check(item(notice_days=30, lead_days=0), D(2026, 3, 2))[0]
        self.assertEqual((x["act_by"], x["status"]), ("2026-03-01", "OVERDUE"))

    def test_done_needs_proof(self):
        done = item(done_through=D(2026, 3, 31))
        self.assertEqual(self.check({**done, "proof": "no/such/file"}, D(2026, 4, 2))[0]["note"],
                         "marked done without proof")
        self.assertEqual(self.check({**done, "proof": "https://example.com/r/1"}, D(2026, 4, 2)), [])

    def test_repeat_keeps_the_month_end_and_counts_misses(self):
        self.assertEqual(d.add_months(D(2026, 1, 31), 1), D(2026, 2, 28))
        x = self.check(item(due=D(2026, 1, 31), repeat="monthly", lead_days=0), D(2026, 4, 1))[0]
        self.assertEqual((x["due"], x["missed"]), ("2026-01-31", 3))
        x = self.check(item(due=D(2026, 1, 31), repeat="monthly", done_through=D(2026, 2, 28),
                            proof="https://example.com"), D(2026, 4, 1))[0]
        self.assertEqual(x["due"], "2026-03-31")

    def test_bad_entries_are_refused(self):
        for text in ("items: []", "items: [{what: x, due: soon}]", "items: [{what: x, due: 2026-01-01, repeats: y}]"):
            with tempfile.NamedTemporaryFile("w", suffix=".yaml") as f:
                f.write(text)
                f.flush()
                with self.assertRaises(ValueError):
                    d.load(f.name)

    def test_command_line_groups_by_owner(self):
        r = subprocess.run([sys.executable, "due_dates.py", "dates.example.yaml", "--today", "2026-03-01"],
                           cwd=HERE, capture_output=True, text=True)
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertLess(r.stdout.index("rui"), r.stdout.index("sam"))


if __name__ == "__main__":
    unittest.main()
