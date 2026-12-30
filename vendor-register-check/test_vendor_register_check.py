import os
import subprocess
import sys
import tempfile
import unittest

import vendor_register_check as v

HERE = os.path.dirname(os.path.abspath(__file__))


class Vendors(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.write("r.csv", "tool,aliases,owner\nAcme Mail,acme,sam\n")
        self.write("c.yaml", "register: r.csv\nrequired: [owner]\nsources:\n  env: [e]\n")

    def write(self, name, text):
        with open(os.path.join(self.dir, name), "w") as f:
            f.write(text)

    def check(self, env):
        self.write("e", env)
        return v.check(os.path.join(self.dir, "c.yaml"))

    def test_alias_and_name_match(self):
        self.assertEqual(self.check("ACME_API_KEY=x\nACME_MAIL_TOKEN=y\n")["missing"], [])

    def test_unknown_tool_is_flagged_without_its_value(self):
        r = self.check("export NEWTOOL_SECRET_KEY=do-not-show\n")
        self.assertEqual(r["missing"], [("newtool", "e")])
        self.assertNotIn("do-not-show", str(r))

    def test_blank_column_and_unused_row(self):
        self.write("r.csv", "tool,owner\nAcme,\nOld,rui\n")
        r = self.check("ACME_KEY=1\n")
        self.assertEqual((r["blank"], r["unused"]), ([("Acme", ["owner"])], ["Old"]))

    def test_cannot_check_is_not_a_pass(self):
        for env, extra in (("LOG_LEVEL=info\n", None), ("ACME_KEY=1\n", "  lists: [nope]\n")):
            if extra:
                self.write("c.yaml", "register: r.csv\nsources:\n  env: [e]\n" + extra)
            with self.assertRaises(ValueError):
                self.check(env)

    def test_example(self):
        r = subprocess.run([sys.executable, "vendor_register_check.py", "vendors.example.yaml"],
                           cwd=HERE, capture_output=True, text=True)
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("NO ROW  pixelco", r.stdout)
        self.assertIn("1 without", r.stdout)


if __name__ == "__main__":
    unittest.main()
