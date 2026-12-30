import contextlib
import io
import os
import unittest

import outlier_score as o

SAMPLE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample_posts.csv")


def rows(values, creator="a", **extra):
    return [{"creator": creator, "post": f"{creator}{i}", "date": f"2026-01-{i + 1:02d}", "views": str(v), **extra}
            for i, v in enumerate(values)]


def by_post(result):
    return {r["post"]: r["score"] for r in result}


class Score(unittest.TestCase):
    def test_against_median_of_the_others(self):
        self.assertEqual(by_post(o.score(rows([100] * 10 + [500])))["a10"], 5.0)

    def test_too_few_posts_gives_no_score(self):
        self.assertEqual(set(by_post(o.score(rows([100] * 10))).values()), {None})

    def test_window_uses_the_most_recent(self):
        got = by_post(o.score(rows([1, 1, 1, 10, 10, 10, 20]), min_posts=3, window=3))
        self.assertEqual(got["a6"], 2.0)

    def test_likes_never_mix_with_views(self):
        hidden = [{"creator": "a", "post": "h", "date": "2026-02-01", "likes": "90", "comments": "10"}]
        got = o.score(rows([100] * 4) + hidden, min_posts=2)
        h = next(r for r in got if r["post"] == "h")
        self.assertEqual((h["basis"], h["score"], h["compared"]), ("likes+comments", None, 0))

    def test_two_creators_may_use_the_same_post_name(self):
        got = o.score([{**r, "post": r["post"][1:]} for r in rows([100] * 3) + rows([200] * 3, "b")], min_posts=2)
        self.assertEqual(len(got), 6)

    def test_numbers(self):
        self.assertEqual([o.number(x) for x in ("12,400", "1.5k", "2M", "", "n/a")], [12400, 1500, 2e6, None, None])

    def test_bad_rows_say_which_line(self):
        with self.assertRaisesRegex(ValueError, "line 2: date"):
            o.score([{"creator": "a", "post": "p", "date": "3/4/26"}])

    def test_sample(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(o.main([SAMPLE, "--min-score", "3"]), 0)
        self.assertEqual(out.getvalue(), "  6.2x  small-bakery  b10  6,200 views, normal 995 over 10 posts\n")


if __name__ == "__main__":
    unittest.main()
