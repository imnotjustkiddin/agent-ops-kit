import contextlib
import io
import os
import unittest

import voice_bank as v

BANK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample_bank.csv")


class Bank(unittest.TestCase):
    def setUp(self):
        self.rows = v.load(BANK)

    def ids(self, **kw):
        return [r["id"] for r in v.search(self.rows, **kw)]

    def test_tag_search_puts_unused_lines_first(self):
        self.assertEqual(self.ids(tags=["habits"]), ["4", "2"])

    def test_brief_ranks_by_shared_words(self):
        self.assertEqual(self.ids(brief="a post about how to read your draft out loud"), ["3"])

    def test_no_match_returns_nothing(self):
        self.assertEqual(self.ids(tags=["cooking"]), [])
        self.assertEqual(self.ids(brief="quarterly tax filing"), [])

    def test_common_words_are_not_a_match(self):
        self.assertEqual(self.ids(brief="for you and the"), ["1", "3", "4", "2"])  # same as no brief
        self.assertEqual(self.ids(brief="your tax"), [])

    def test_limit(self):
        self.assertEqual(len(self.ids(limit=2)), 2)

    def test_lines_come_back_verbatim(self):
        text = {r["id"]: r["text"] for r in self.rows}
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(v.main(["search", "--tags", "editing", "--bank", BANK]), 0)
        self.assertEqual(out.getvalue(), f"3: {text['3']}\n")

    def test_exit_1_when_nothing_matches(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(v.main(["search", "--tags", "cooking", "--bank", BANK]), 1)


if __name__ == "__main__":
    unittest.main()
