import contextlib
import io
import os
import tempfile
import unittest

import lead_intake as li

HERE = os.path.dirname(os.path.abspath(__file__))


def path(name):
    return os.path.join(HERE, name)


def run(*args):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return li.main(list(args))


class Intake(unittest.TestCase):
    def test_sample(self):
        ok, no = li.check(li.read(path("sample_leads.csv"))[1], li.load_optouts(path("sample_optout.csv")),
                          li.read(path("sample_existing.csv"))[1])
        self.assertEqual([r["email"] for r in ok], ["ana@northpine.example", "dee@stonegate.example"])
        self.assertEqual([r["reason"] for r in no],
                         ["duplicate in this list", "opted out", "already known: same email",
                          "already known: same name and company", "shared mailbox, not a person"])

    def test_domain_optout_covers_subdomains_only(self):
        ok, no = li.check([{"email": "a@mail.q.example"}, {"email": "a@notq.example"}], (set(), {"q.example"}), [])
        self.assertEqual((len(ok), len(no)), (1, 1))

    def test_writes_files_and_stops_on_a_broken_optout_row(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "r")
            self.assertEqual(run(path("sample_leads.csv"), "--optout", path("sample_optout.csv"), "--out", out), 0)
            self.assertTrue(os.path.isfile(os.path.join(out, "rejected.csv")))
            bad = os.path.join(tmp, "bad.csv")
            with open(bad, "w") as f:
                f.write("email\nnot an address\n")
            self.assertEqual(run(path("sample_leads.csv"), "--optout", bad, "--out", out), 2)

    def test_missing_optout_file_stops(self):
        self.assertEqual(run(path("sample_leads.csv"), "--optout", path("nope.csv")), 2)


if __name__ == "__main__":
    unittest.main()
