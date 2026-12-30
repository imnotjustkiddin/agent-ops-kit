import contextlib
import datetime as dt
import io
import os
import tempfile
import unittest

import privacy_clock as pc

HERE = os.path.dirname(os.path.abspath(__file__))
D = dt.date.fromisoformat


def run(*args):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return pc.main(list(args))


class Clock(unittest.TestCase):
    def test_month_ends(self):
        self.assertEqual(pc.add_months(D("2026-01-31"), 1), D("2026-02-28"))
        self.assertEqual(pc.add_months(D("2028-01-31"), 1), D("2028-02-29"))
        self.assertEqual(pc.add_months(D("2026-11-30"), 3), D("2027-02-28"))

    def test_states(self):
        row = {"id": "a", "received": "2026-02-10", "law": "CCPA"}
        self.assertEqual(pc.assess(row, D("2026-02-11"), pc.RULES, 7)["state"], "open")
        self.assertEqual(pc.assess(row, D("2026-03-27"), pc.RULES, 7)["state"], "due soon")  # due day itself
        self.assertEqual(pc.assess(row, D("2026-03-28"), pc.RULES, 7)["state"], "LATE")
        self.assertEqual(pc.assess({**row, "closed": "2026-04-01"}, D("2026-05-01"), pc.RULES, 7)["state"], "closed late")

    def test_exit_codes(self):
        sample = os.path.join(HERE, "sample_requests.csv")
        self.assertEqual(run(sample, "--today", "2026-02-01"), 0)
        self.assertEqual(run(sample, "--today", "2026-03-02"), 1)
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "r.csv")
            with open(path, "w") as f:
                f.write("id,received,law\nx,2026-01-01,unknown\n")
            self.assertEqual(run(path), 2)


if __name__ == "__main__":
    unittest.main()
