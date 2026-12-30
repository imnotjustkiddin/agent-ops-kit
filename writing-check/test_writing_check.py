import contextlib
import io
import os
import unittest

import writing_check as w

HERE = os.path.dirname(os.path.abspath(__file__))


def ids(text, level=None):
    return {f[1] for f in w.check(text) if level in (None, f[0])}


def run(*args):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return w.main([a if a.startswith("-") or a in ("check", "compare") else os.path.join(HERE, a) for a in args])


class Check(unittest.TestCase):
    def test_leftovers_fail(self):
        self.assertEqual(ids("I hope this helps!\nSee [insert date].\nAs an AI language model.", "FAIL"),
                         {"chat-talk", "placeholder", "model-disclaimer"})

    def test_word_cluster_fails_and_one_word_passes(self):
        self.assertIn("ai-words", ids("A vibrant, robust and pivotal tapestry.", "FAIL"))
        self.assertIn("ai-words", ids("A vibrant and robust shop.", "warn"))
        self.assertEqual(ids("The bridge needs a robust rail."), set())

    def test_code_and_quoted_lines_are_skipped(self):
        self.assertEqual(ids("```\nI hope this helps\n```\n> I hope this helps\n`[insert x]`"), set())

    def test_rates_only_on_long_text(self):
        short = "We sell pears, plums and figs. "
        self.assertEqual(ids(short), set())
        self.assertIn("triad", ids(short * 60))

    def test_exit_codes(self):
        self.assertEqual(run("check", "sample_draft.md"), 1)
        self.assertEqual(run("check", "sample_original.md"), 0)
        self.assertEqual(run("check", "missing.md"), 2)


class Compare(unittest.TestCase):
    def test_sample_rewrite_changed_facts(self):
        old, new = (w.read(os.path.join(HERE, f"sample_{n}.md")) for n in ("original", "rewrite"))
        problems, warnings = w.compare(old, new)
        self.assertIn("lost number: 40", problems)
        self.assertIn("added number: 45", problems)
        self.assertTrue(any(p.startswith("lost quote") for p in problems))
        self.assertFalse(any("Ana" in p or "link" in p for p in problems))
        self.assertIn("hedges dropped: may", warnings)
        self.assertEqual(run("compare", "sample_original.md", "sample_rewrite.md"), 1)

    def test_same_facts_pass(self):
        self.assertEqual(w.compare("We met Sam Lee on 3 May.", "On 3 May, Sam Lee met us.")[0], [])

    def test_dropped_name(self):
        self.assertIn("lost name: Lee", w.compare("We met Sam Lee.", "We met Sam.")[0])


if __name__ == "__main__":
    unittest.main()
