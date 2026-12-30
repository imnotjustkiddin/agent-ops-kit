import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


class Budget(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        os.mkdir(os.path.join(self.tmp.name, "prompts"))

    def put(self, name, chars):
        with open(os.path.join(self.tmp.name, name), "w") as f:
            f.write("a" * chars)

    def run_tool(self, *args):
        r = subprocess.run([sys.executable, os.path.join(HERE, "prompt_budget.py"), *args],
                           cwd=self.tmp.name, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def test_growth_over_the_limit_fails_and_write_accepts_it(self):
        self.put("prompts/a.md", 4000)
        self.assertEqual(self.run_tool("--write", "prompts/*.md")[0], 0)
        self.put("prompts/a.md", 4080)  # exactly 2%
        self.assertEqual(self.run_tool()[0], 0)
        self.put("prompts/a.md", 4084)
        code, out = self.run_tool()
        self.assertEqual(code, 1)
        self.assertIn("prompts/a.md: about 1021 tokens, baseline 1000 (+2.1%", out)
        self.assertEqual(self.run_tool("--grow", "5")[0], 0)
        self.assertEqual(self.run_tool("--write")[0], 0)
        self.assertEqual(self.run_tool()[0], 0)

    def test_new_files(self):
        self.put("prompts/a.md", 40)
        self.run_tool("--write", "prompts/*.md")
        self.put("prompts/b.md", 400)
        self.assertEqual(self.run_tool()[0], 0)
        self.assertEqual(self.run_tool("--new-limit", "50")[0], 1)

    def test_cannot_check_is_not_a_pass(self):
        self.assertEqual(self.run_tool()[0], 2)  # no baseline
        self.assertEqual(self.run_tool("--write", "prompts/*.md")[0], 2)  # nothing matches
        self.put("prompts/a.md", 40)
        self.run_tool("--write", "prompts/*.md")
        os.remove(os.path.join(self.tmp.name, "prompts/a.md"))
        self.assertEqual(self.run_tool()[0], 2)
        self.put("prompt-budget.json", 5)
        self.assertEqual(self.run_tool()[0], 2)


if __name__ == "__main__":
    unittest.main()
