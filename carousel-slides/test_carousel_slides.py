import contextlib
import io
import json
import os
import struct
import tempfile
import unittest
import xml.dom.minidom

import carousel_slides as c

SAMPLE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample_spec.json")


def spec(slides, **settings):
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "s.json")
        with open(path, "w") as f:
            json.dump({"slides": slides, **settings}, f)
        return c.load(path)


TWO = [{"title": "One"}, {"title": "Two"}]


class Lint(unittest.TestCase):
    def found(self, slides=TWO, **settings):
        return " | ".join(c.lint(spec(slides, **settings)))

    def test_sample_passes(self):
        self.assertEqual(c.lint(c.load(SAMPLE)), [])

    def test_problems(self):
        self.assertIn("1 slides", self.found([{"title": "A"}]))
        self.assertIn("32 words", self.found([{"title": "A", "text": "go " * 31}, TWO[1]]))
        self.assertIn(":1, needs", self.found(colors={"text": "#BBBBBB"}))
        self.assertIn("same title", self.found([TWO[0], TWO[0]]))
        self.assertIn("unknown field titel", self.found([{"titel": "A"}, TWO[1]]))
        self.assertIn("placeholder", self.found([{"title": "[name]"}, TWO[1]]))
        self.assertIn("too long", self.found([{"title": "x" * 80}, TWO[1]]))
        self.assertIn("px tall", self.found([{"title": "A", "text": "a\n" * 40}, TWO[1]], limits={"max_words": 100}))

    def test_bad_spec(self):
        for slides, settings in ((TWO, {"colour": 1}), (TWO, {"colors": {"text": "red"}}), ("x", {})):
            with self.assertRaises(ValueError):
                spec(slides, **settings)


class Render(unittest.TestCase):
    def test_svg_is_valid_and_escaped(self):
        out = c.svg(spec([{"title": "A < B & C"}, TWO[1]]), 0)
        xml.dom.minidom.parseString(out)
        self.assertIn("A &lt; B &amp; C", out)

    def test_render_writes_one_file_per_slide(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(c.main(["render", SAMPLE, "--out", tmp]), 0)
            self.assertEqual(sorted(os.listdir(tmp)), ["01.svg", "02.svg", "03.svg", "04.svg"])

    @unittest.skipUnless(c.find_chrome(), "Chrome or Chromium not found")
    def test_png_has_the_asked_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            c.render(spec(TWO, size=[400, 500]), tmp, png=True)
            with open(os.path.join(tmp, "01.png"), "rb") as f:
                self.assertEqual(struct.unpack(">II", f.read(24)[16:]), (400, 500))


if __name__ == "__main__":
    unittest.main()
