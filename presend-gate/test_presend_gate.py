import contextlib
import io
import json
import os
import tempfile
import unittest

import presend_gate as g

HERE = os.path.dirname(os.path.abspath(__file__))


def path(name):
    return os.path.join(HERE, name)


def load(name):
    with open(path(name)) as f:
        return json.load(f)


def step(body="Hello.", subject="s"):
    return {"steps": [{"subject": subject, "body": body}]}


class Gate(unittest.TestCase):
    def setUp(self):
        self.cfg = g.load_config(path("gate.example.yaml"))

    def test_sample_passes(self):
        self.assertEqual(g.run_gate(load("sample_sequence.json"), self.cfg), [])

    def test_failing_sample_names_each_problem(self):
        out = " ".join(g.run_gate(load("failing_sequence.json"), self.cfg))
        for part in ("blank line", "banned word", "no link", "unfilled"):
            self.assertIn(part, out)

    def test_nothing_to_check_fails(self):
        for seq in ({}, {"steps": []}, {"Steps": [{"body": "x"}]}, []):
            self.assertTrue(g.run_gate(seq, self.cfg), seq)

    def test_banned_word_ending_in_punctuation(self):
        cfg = {**self.cfg, "banned_words": ["100%"]}
        self.assertTrue(g.run_gate(step("It is 100% sure."), cfg))

    def test_banned_word_does_not_match_inside_a_longer_word(self):
        cfg = {**self.cfg, "banned_words": ["act"]}
        self.assertEqual(g.run_gate(step("That is a fact."), cfg), [])

    def test_link_is_fine_after_the_first_message(self):
        seq = {"steps": [{"subject": "a", "body": "Hello."}, {"subject": "b", "body": "https://example.com"}]}
        self.assertEqual(g.run_gate(seq, self.cfg), [])

    def test_first_link_is_caught_in_any_case(self):
        for link in ("HTTPS://example.com", "Http://example.com", "WWW.example.com"):
            self.assertTrue(g.run_gate(step(f"See {link}"), self.cfg), link)

    def test_banned_phrase_in_subject_fails(self):
        cfg = {**self.cfg, "banned_words": ["act now"]}
        self.assertEqual(g.run_gate(step(subject="Act now"), cfg),
                         ["step 1: banned word 'act now'"])

    def test_subject_links_follow_the_first_step_rule(self):
        first = step(subject="See https://example.com")
        self.assertEqual(g.run_gate(first, self.cfg),
                         ["step 1: no link in the first message"])
        self.assertEqual(g.run_gate(first, {**self.cfg, "first_step_links": True}), [])
        later = {"steps": step()["steps"] + first["steps"]}
        self.assertEqual(g.run_gate(later, self.cfg), [])

    def test_empty_body_and_long_subject_fail(self):
        out = g.run_gate(step(" ", "x" * 61), self.cfg)
        self.assertEqual(len(out), 2)

    def test_unknown_config_key_is_an_error(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.yaml")
            with open(p, "w") as f:
                f.write("baned_words: [x]\n")
            with self.assertRaises(ValueError):
                g.load_config(p)

    def test_exit_codes(self):
        for name, code in (("sample_sequence.json", 0), ("failing_sequence.json", 1)):
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(g.main([path(name), "--config", path("gate.example.yaml")]), code)


if __name__ == "__main__":
    unittest.main()
