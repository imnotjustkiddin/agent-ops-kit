import contextlib
import io
import unittest
from pathlib import Path

import contrast_check as c

SAMPLE = str(Path(__file__).parent / "sample.css")


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = c.main(list(argv))
    return code, out.getvalue()


class Contrast(unittest.TestCase):
    def test_known_ratios(self):
        black, white, grey = map(c.parse_colour, ("#000", "white", "#767676"))
        self.assertAlmostEqual(c.ratio(black, white), 21, places=2)
        self.assertAlmostEqual(c.ratio(grey, white), 4.54, places=2)

    def test_formats_agree(self):
        want = (255, 0, 0, 1)
        for text in ("#f00", "#FF0000ff", "rgb(255, 0, 0)", "rgb(100% 0% 0%)", "hsl(0, 100%, 50%)", "red"):
            with self.subTest(text):
                self.assertEqual(tuple(round(x) for x in c.parse_colour(text)), want)
        self.assertIsNone(c.parse_colour("linear-gradient(red, blue)"))

    def test_sample_file(self):
        code, out = run(SAMPLE)
        self.assertEqual(code, 1)
        self.assertIn("4 checked, 1 failed, 1 skipped", out)
        self.assertIn("#e8e8e8 on #14161a", out)

    def test_pairs_and_large(self):
        self.assertEqual(run("--pair", "#888", "#fff")[0], 1)
        self.assertEqual(run("--pair", "#888", "#fff", "--large")[0], 0)

    def test_nothing_checked_is_not_a_pass(self):
        self.assertEqual(run("--pair", "nonsense", "#fff")[0], 2)
        self.assertEqual(run()[0], 2)
        self.assertEqual(run("missing.css")[0], 2)


if __name__ == "__main__":
    unittest.main()
