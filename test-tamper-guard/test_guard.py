import contextlib
import io
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

import tamper_guard as tg

HERE = Path(__file__).parent
BEFORE = (HERE / "sample_before.py").read_text()
AFTER = (HERE / "sample_after.py").read_text()


class Compare(unittest.TestCase):
    def test_weakened_file(self):
        fails = "\n".join(tg.compare([("tests/test_cart.py", BEFORE, AFTER)]))
        for part in ("new skip", "removed or renamed: Cart.test_negative", "went from 2 to 0"):
            self.assertIn(part, fails)

    def test_no_change_in_strength_passes(self):
        self.assertEqual(tg.compare([("test_cart.py", BEFORE, BEFORE + "\n# note\n")]), [])

    def test_moved_tests_pass(self):
        self.assertEqual(tg.compare([("test_old.py", BEFORE, None), ("test_new.py", None, BEFORE)]), [])

    def test_deleted_file_fails(self):
        self.assertTrue(tg.compare([("test_cart.py", BEFORE, None)]))

    def test_javascript(self):
        old = "it('adds', () => { expect(add(1, 1)).toBe(2) })\n"
        self.assertEqual(tg.compare([("a.test.js", old, old)]), [])
        self.assertTrue(tg.compare([("a.test.js", old, old.replace("it(", "it.skip("))]))

    def test_a_commented_out_javascript_test_is_gone(self):
        old = "it('adds', () => { expect(add(1, 1)).toBe(2) })\n"
        self.assertTrue(tg.compare([("a.test.js", old, "// " + old)]))

    def test_workflow_softened_or_removed(self):
        old = "steps:\n  - run: pytest\n"
        for new in ("steps:\n  - run: pytest || true\n", "steps: []\n", None,
                    "steps:\n  # - run: pytest\n", "steps:\n  - if: false\n    run: pytest\n"):
            with self.subTest(new=new):
                self.assertTrue(tg.compare([(".github/workflows/ci.yml", old, new)]))

    def test_protected_file(self):
        self.assertTrue(tg.compare([("scripts/check.sh", "a", "b")], ["scripts/*"]))
        self.assertEqual(tg.compare([("scripts/check.sh", None, "b")], ["scripts/*"]), [])


class Repo(unittest.TestCase):
    def test_real_repo(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = {**os.environ, "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}

            def git(*args):
                subprocess.run(["git", "-C", tmp, "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
                               check=True, capture_output=True, env=env)

            git("init", "-q")
            Path(tmp, "test_cart.py").write_text(BEFORE)
            git("add", ".")
            git("commit", "-qm", "one")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(tg.main(["--repo", tmp]), 0)
                Path(tmp, "test_cart.py").write_text(AFTER)
                self.assertEqual(tg.main(["--repo", tmp]), 1)

    def test_not_a_repo(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(tg.main(["--repo", tmp]), 2)


if __name__ == "__main__":
    unittest.main()
