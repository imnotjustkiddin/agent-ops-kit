import contextlib
import io
import os
import unittest

import safety_check as sc

HERE = os.path.dirname(os.path.abspath(__file__))


def whats(text, **kw):
    return [h[2] for h in sc.check(text, **kw)]


class Safety(unittest.TestCase):
    def test_sample_is_held_and_never_prints_the_card(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(sc.main([os.path.join(HERE, "sample_draft.txt")]), 1)
        text = out.getvalue()
        for part in ("card number", "email address", "money back", "time or outcome", "legal"):
            self.assertIn(part, text)
        self.assertNotIn("4111 1111", text)
        self.assertNotIn("jo@", text)

    def test_clean_sample_passes_with_allowed_address(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(sc.main([os.path.join(HERE, "sample_clean.txt"), "--allow", "HELP@shop.example"]), 0)

    def test_kinds_of_private_data(self):
        self.assertEqual(whats("call (555) 010-4477"), ["phone number"])
        self.assertEqual(whats("123-45-6789"), ["US social security number"])
        self.assertEqual(whats("key sk_live_" "abcdefgh12345678"), ["key or token"])
        self.assertEqual(whats("Order 1234567890123 shipped 2026-03-02."), [])

    def test_curly_apostrophe_promise(self):
        self.assertEqual(whats("We\u2019ll refund you."), ["promise of money back or free time"])

    def test_missing_file(self):
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(sc.main([os.path.join(HERE, "none.txt")]), 2)


if __name__ == "__main__":
    unittest.main()
