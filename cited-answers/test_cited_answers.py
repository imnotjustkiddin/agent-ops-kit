import contextlib
import io
import tempfile
import unittest
from pathlib import Path

import cited_answers as ca

PAGES = Path(__file__).parent / "sample_pages"


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = ca.main(list(argv))
    return code, out.getvalue()


class Answers(unittest.TestCase):
    def test_answer_has_page_and_line(self):
        code, out = run(str(PAGES), "Can staff refund without a manager?")
        self.assertEqual(code, 0)
        self.assertTrue(out.startswith("returns.md:5: Staff can refund up to $40"))

    def test_heading_words_count(self):
        self.assertEqual(ca.search(PAGES, "holiday closed")[0][1:3], ("opening.md", 10))

    def test_unknown_question(self):
        code, out = run(str(PAGES), "Do you sell gift cards?")
        self.assertEqual(code, 1)
        self.assertIn("I don't know", out)

    def test_number_in_question_must_be_on_the_page(self):
        self.assertEqual(ca.search(PAGES, "refunds over $900"), [])

    def test_only_common_words(self):
        self.assertEqual(ca.search(PAGES, "what is it"), [])

    def test_heading_alone_is_not_an_answer(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "a.md").write_text("# Parking\nNothing here yet.\n")
            self.assertEqual(ca.search(tmp, "parking"), [])

    def test_settings_block_is_not_an_answer(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "a.md").write_text("---\ntitle: Parking\n---\nStaff park behind the shop.\n")
            self.assertEqual([h[1:3] for h in ca.search(tmp, "where is staff parking")], [("a.md", 4)])

    def test_empty_folder_cannot_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(run(tmp, "anything")[0], 2)


if __name__ == "__main__":
    unittest.main()
