import contextlib
import io
import os
import tempfile
import unittest

import suppression_merge as sm

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = [os.path.join(HERE, n) for n in ("sample_newsletter.csv", "sample_helpdesk.csv")]


def run(*args):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return sm.main(list(args))


class Merge(unittest.TestCase):
    def test_merges_and_reports_the_row_it_cannot_read(self):
        found, bad = sm.merge(SAMPLES)
        self.assertEqual(sorted(found), [("domain", "fern.example"), ("email", "ana@northpine.example"),
                                         ("email", "bo@quietco.example")])
        self.assertEqual(len(found[("email", "bo@quietco.example")]), 2)
        self.assertEqual(len(bad), 1)

    def test_output_can_be_fed_back_and_nothing_is_lost(self):
        with tempfile.TemporaryDirectory() as tmp:
            first, second = os.path.join(tmp, "a.csv"), os.path.join(tmp, "b.csv")
            self.assertEqual(run(*SAMPLES, "--allow-partial", "--out", first), 1)
            self.assertEqual(run(first, "--out", second), 0)
            self.assertEqual(set(sm.merge([first])[0]), set(sm.merge([second])[0]))

    def test_wrong_column_writes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            out, plain = os.path.join(tmp, "o.csv"), os.path.join(tmp, "p.csv")
            with open(plain, "w") as f:
                f.write("a@b.example\n")
            self.assertEqual(run(plain, "--out", out), 2)
            self.assertFalse(os.path.exists(out))
            self.assertEqual(run(plain, "--column", "none", "--out", out), 0)


if __name__ == "__main__":
    unittest.main()
