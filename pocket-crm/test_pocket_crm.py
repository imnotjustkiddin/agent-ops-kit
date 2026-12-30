import contextlib
import io
import os
import tempfile
import unittest

import pocket_crm as crm

HERE = os.path.dirname(os.path.abspath(__file__))


class PocketCrm(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = tmp.name
        self.db = os.path.join(self.tmp, "t.db")

    def cli(self, *args, code=0):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(crm.main(["--db", self.db, *args]), code, err.getvalue())
        return out.getvalue() + err.getvalue()

    def write(self, name, text):
        path = os.path.join(self.tmp, name)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        return path

    def load(self):
        return self.cli("import", os.path.join(HERE, "sample_people.csv"))

    def test_today_lists_due_and_late_only(self):
        self.load()
        out = self.cli("today", "--today", "2026-03-02")
        self.assertIn("Ana Ruiz", out)
        self.assertNotIn("Ben Okafor", out)
        self.assertIn("1 person(s) have no next step", out)
        self.assertIn("3 day(s) late", self.cli("today", "--today", "2026-03-05"))

    def test_touch_is_logged_and_moves_the_next_step(self):
        self.load()
        self.cli("touch", "ANA@northgym.example", "--note", "Sent it", "--on", "2026-03-02",
                 "--next", "Call to check", "--due", "2026-03-09")
        out = self.cli("show", "ana ruiz")
        self.assertIn("next: 2026-03-09 Call to check", out)
        self.assertIn("email: Sent it", out)

    def test_bad_input_changes_nothing(self):
        self.load()
        for args in (("touch", "ana ruiz", "--note", "x", "--next", "no date"),
                     ("next", "ana ruiz", "x", "--due", "20260301"),
                     ("next", "nobody", "--clear"),
                     ("add", "Ana", "--email", "ana@northgym.example")):
            self.cli(*args, code=2)
        out = self.cli("show", "ana ruiz")
        self.assertIn("next: 2026-03-02 Send the quote", out)
        self.assertNotIn("email: x", out)

    def test_a_wrong_path_is_an_error_not_an_empty_list(self):
        self.assertIn("no database", self.cli("today", code=2))
        self.assertFalse(os.path.exists(self.db))

    def test_a_shared_name_needs_an_email(self):
        self.cli("add", "Sam Lee", "--email", "sam@one.example")
        self.cli("add", "Sam Lee", "--email", "sam@two.example")
        self.assertIn("use an email", self.cli("show", "Sam Lee", code=2))

    def test_import_updates_by_email_and_a_bad_row_imports_nothing(self):
        self.load()
        self.assertIn("0 added, 3 updated", self.load())
        bad = self.write("bad.csv", "name,next_step,next_date\nNew Person,,\nOther,Call,soon\n")
        self.assertIn("line 3", self.cli("import", bad, code=2))
        self.assertNotIn("New Person", self.cli("list"))
        self.cli("import", self.write("head.csv", "name,phone\nA,1\n"), code=2)

    def test_export_guards_formulas_and_reads_back(self):
        self.cli("add", "=HYPERLINK(1)", "--email", "x@one.example")
        path = os.path.join(self.tmp, "out.csv")
        self.cli("export", path)
        with open(path, encoding="utf-8") as f:
            self.assertIn("\n'=HYPERLINK(1),", f.read())
        self.cli("import", path)
        self.assertEqual(self.cli("list"), "=HYPERLINK(1) (x@one.example)\n")
        self.cli("export", self.db, code=2)
        link = os.path.join(self.tmp, "link.csv")
        os.symlink(self.db, link)
        self.cli("export", link, code=2)
        self.assertIn("x@one.example", self.cli("list"))

    def test_control_characters_are_removed_and_companies_merge_by_case(self):
        self.cli("add", "Eve\x1b[2J", "--company", "North Gym")
        self.cli("add", "Flo", "--company", "north gym")
        self.assertNotIn("\x1b", self.cli("list"))
        self.assertIn("North Gym  -  2 person(s)", self.cli("companies"))


if __name__ == "__main__":
    unittest.main()
