import contextlib
import io
import os
import shutil
import struct
import subprocess
import tempfile
import unittest

import mp3_chapters as m
from make_sample import SILENT_FRAME

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = SILENT_FRAME * 115
CHAPTERS = m.load_chapters(os.path.join(HERE, "sample_chapters.json"))
EXPECT = [(0, 1200, "Hello"), (1200, 2400, "Seed shelf"), (2400, 3004, "Goodbye")]


def tagged(version, frames, padding=b""):
    body = b"".join(m.frame(version, fid, b) for fid, b in frames) + padding
    return b"ID3" + bytes([version, 0, 0]) + m.syncsafe(len(body)) + body + AUDIO


class Tags(unittest.TestCase):
    def test_duration(self):
        self.assertEqual(m.duration_ms(AUDIO), 3004)

    def test_write_and_read_both_versions(self):
        title = b"\x00" + b"x" * 200  # over 127 bytes, so syncsafe and plain sizes differ
        for version in (3, 4):
            old = tagged(version, [(b"TIT2", title)], bytes(32))
            new = m.build(old, CHAPTERS)
            got_version, frames, audio = m.split(new)
            self.assertEqual((got_version, audio), (version, AUDIO))
            self.assertIn((b"TIT2", b"\0\0", title), frames)
            self.assertEqual(m.read_chapters(new), EXPECT)

    def test_writing_again_replaces_chapters(self):
        once = m.build(AUDIO, CHAPTERS)
        self.assertEqual(m.build(once, CHAPTERS), once)

    def test_non_latin_titles(self):
        for version in (3, 4):
            new = m.build(tagged(version, []), [(0, "Café 東京")])
            self.assertEqual(m.read_chapters(new)[0][2], "Café 東京")

    def test_refuses_what_it_cannot_do_safely(self):
        for data, why in ((b"ID3\x02\0\0\0\0\0\0" + AUDIO, "2.2"), (b"ID3\x04\0\x80\0\0\0\0" + AUDIO, "not supported"),
                          (b"not audio" * 100, "no MP3"), (SILENT_FRAME * 10, "after the audio ends")):
            with self.assertRaisesRegex(ValueError, why):
                m.build(data, CHAPTERS)


class CommandLine(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.mp3 = os.path.join(self.tmp, "e.mp3")
        with open(self.mp3, "wb") as f:
            f.write(AUDIO)

    def run_tool(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            return m.main(list(args)), out.getvalue()

    def test_write_then_show(self):
        self.assertEqual(self.run_tool("write", self.mp3, os.path.join(HERE, "sample_chapters.json"))[0], 0)
        code, out = self.run_tool("show", self.mp3)
        self.assertIn("Seed shelf", out)
        self.assertEqual(os.listdir(self.tmp), ["e.mp3"])

    def test_bad_input_leaves_the_file_alone(self):
        bad = os.path.join(self.tmp, "c.json")
        with open(bad, "w") as f:
            f.write('{"chapters": [{"startTime": 99, "title": "late"}]}')
        self.assertEqual(self.run_tool("write", self.mp3, bad)[0], 2)
        with open(self.mp3, "rb") as f:
            self.assertEqual(f.read(), AUDIO)

    @unittest.skipUnless(shutil.which("ffprobe"), "ffprobe not installed")
    def test_ffprobe_sees_the_chapters(self):
        m.write(self.mp3, CHAPTERS)
        r = subprocess.run(["ffprobe", "-v", "error", "-show_chapters", self.mp3], capture_output=True, text=True)
        self.assertEqual(r.stdout.count("[CHAPTER]"), 3)


if __name__ == "__main__":
    unittest.main()
