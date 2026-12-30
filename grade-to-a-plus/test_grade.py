import contextlib
import io
import unittest
from pathlib import Path

import grade as g

HERE = Path(__file__).parent


def sheet():
    return g.load(HERE / "sample_sheet.json")


def grader(name, **grades):
    return {"grader": name, "grades": {k: {"grade": v, "seen": "x"} for k, v in grades.items()}}


class Grading(unittest.TestCase):
    def test_lower_grade_counts(self):
        result = g.grade(sheet(), grader("a", setup="A", errors="B", example="A+"),
                         grader("b", setup="A+", errors="A", example="A+"))
        self.assertEqual([r["score"] for r in result], [4, 3, 5])

    def test_far_apart_needs_a_third_read(self):
        a, b = grader("a", setup="A+", errors="A+", example="A+"), grader("b", setup="B", errors="A+", example="A+")
        self.assertTrue(g.grade(sheet(), a, b)[0]["split"])
        settled = g.grade(sheet(), a, b, grader("c", setup="A"))[0]
        self.assertEqual((settled["split"], settled["score"]), (False, 4))

    def test_missing_grade_and_grade_without_evidence_are_f(self):
        a = grader("a", setup="A+", errors="A+", example="A+")
        b = grader("b", setup="A+", errors="A+")
        b["grades"]["setup"]["seen"] = " "
        result = g.grade(sheet(), a, b)
        self.assertEqual([result[0]["score"], result[2]["score"]], [0, 0])

    def test_average_cannot_hide_a_weak_row(self):
        rows = [{"score": 5, "weight": 100}, {"score": 1, "weight": 1}]
        self.assertEqual(g.overall(rows), 2)

    def test_builder_and_same_grader_are_refused(self):
        for a, b in ((grader("Sam"), grader("b")), (grader("a"), grader("a"))):
            with self.assertRaises(g.Problem):
                g.grade(sheet(), a, b)

    def test_rubric_must_be_complete(self):
        bad = sheet()
        del bad["rows"][0]["great"]
        with self.assertRaises(g.Problem):
            g.grade(bad, grader("a"), grader("b"))

    def test_command_line(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = g.main([str(HERE / n) for n in ("sample_sheet.json", "sample_grader_one.json",
                                                   "sample_grader_two.json")])
        self.assertEqual(code, 1)
        self.assertIn("next fix: errors", out.getvalue())

    def test_bad_file_cannot_run(self):
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(g.main(["nope.json", "nope.json", "nope.json"]), 2)


if __name__ == "__main__":
    unittest.main()
