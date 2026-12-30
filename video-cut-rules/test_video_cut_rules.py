import contextlib
import io
import os
import unittest

import video_cut_rules as v

HERE = os.path.dirname(os.path.abspath(__file__))
WORDS = [{"word": "one", "start": 0.0, "end": 1.0}, {"word": "two", "start": 1.2, "end": 2.0},
         {"word": "three", "start": 5.0, "end": 6.0}]


def rules(*spans, words=WORDS, **options):
    return [(i, rule) for i, rule, _ in v.check([{"start": a, "end": b} for a, b in spans], words, **options)]


class Cuts(unittest.TestCase):
    def test_clean_cuts_pass_in_any_order(self):
        self.assertEqual(rules((4.8, 6.0), (0.0, 2.0)), [])

    def test_mid_word_at_either_edge_and_tolerance(self):
        self.assertEqual(rules((0.5, 2.0)), [(1, "mid-word")])
        self.assertEqual(rules((0.0, 1.5)), [(1, "mid-word")])
        self.assertEqual(rules((0.01, 1.99)), [])

    def test_too_short(self):
        self.assertEqual(rules((5.0, 5.9), words=WORDS[:2] + [{"word": "x", "start": 5.0, "end": 5.9}]), [(1, "too-short")])

    def test_overlap_but_not_touching(self):
        self.assertEqual(rules((0.0, 2.0), (1.1, 2.0)), [(2, "too-short"), (2, "overlap")])
        self.assertEqual(rules((0.0, 1.1), (1.1, 2.1)), [])
        self.assertEqual(rules((4.8, 6.0), (0.0, 6.0), max_silence=9), [(2, "overlap")])

    def test_dead_air_inside_at_the_edges_and_with_no_words(self):
        for span in ((0.0, 6.0), (3.0, 6.0), (2.5, 4.5), (0.0, 3.5)):
            self.assertEqual(rules(span), [(1, "dead-air")], span)

    def test_bad_times_and_bad_input(self):
        for span in ((2, 1), (-1, 2), ("0", 2), (0, float("nan")), (True, 2)):
            self.assertEqual(rules(span), [(1, "bad-times")], span)
        for cuts, words in (([], WORDS), ([{"start": 0, "end": 2}], []), ([{}], [{"start": 1, "end": 0}])):
            with self.assertRaises(ValueError):
                v.check(cuts, words)

    def test_samples(self):
        def run(cuts):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                code = v.main([os.path.join(HERE, "sample", cuts), os.path.join(HERE, "sample", "words.json")])
            return code, out.getvalue()

        self.assertEqual(run("good_cuts.json")[0], 0)
        code, out = run("bad_cuts.json")
        self.assertEqual(code, 1)
        for rule in ("mid-word", "overlap", "dead-air", "too-short"):
            self.assertIn(rule, out)
        self.assertEqual(run("missing.json")[0], 2)


if __name__ == "__main__":
    unittest.main()
