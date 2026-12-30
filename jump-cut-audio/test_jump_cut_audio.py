import array
import contextlib
import io
import os
import shutil
import subprocess
import tempfile
import unittest
import wave

import jump_cut_audio as j

HERE = os.path.dirname(os.path.abspath(__file__))


def path(name):
    return os.path.join(HERE, name)


def run(*args):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        return j.main(list(args)), out.getvalue() + err.getvalue()


WORDS = j.load_words(path("sample_words.json"))


class Cuts(unittest.TestCase):
    def test_clipped_word_is_named(self):
        self.assertEqual(j.check_clipped(j.load_ranges(path("sample_cuts.json")), WORDS), [])
        [hit] = j.check_clipped(j.load_ranges(path("sample_bad_cuts.json")), WORDS)
        self.assertEqual((hit["word"], hit["edge"], hit["part"]), ("one", "out", 0))

    def test_overlap_stops_at_the_next_word(self):
        ranges = [{"start": 0.0, "end": 0.69}, {"start": 1.25, "end": 2.0}]
        self.assertAlmostEqual(j.joins(ranges, WORDS, 0.2)[0], 0.01)
        self.assertEqual(j.joins(ranges, [], 0.2), [0.1])

    def test_join_keeps_length_and_does_not_dip_to_silence(self):
        rate = 8000
        flat = array.array("h", [10000] * rate * 2)
        out = j.join(flat, rate, 1, [{"start": 0.0, "end": 0.5}, {"start": 1.0, "end": 1.5}], [0.05])
        self.assertEqual(len(out), rate)
        self.assertGreaterEqual(min(out[rate // 2 - 400:rate // 2 + 400]), 9990)
        self.assertLess(out[0], 100)

    def test_stereo_channels_stay_apart(self):
        stereo = array.array("h", [1000, -2000] * 8000)
        out = j.join(stereo, 8000, 2, [{"start": 0.0, "end": 0.4}, {"start": 0.6, "end": 1.0}], [0.0])
        self.assertEqual(len(out), 6400 * 2)
        self.assertEqual((out[2000], out[2001]), (1000, -2000))


class CommandLine(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.wav = os.path.join(self.tmp, "in.wav")
        j.write_wav(self.wav, array.array("h", [500] * 16000), 8000, 1)

    def test_join_writes_the_kept_length(self):
        out = os.path.join(self.tmp, "out.wav")
        code, text = run("join", self.wav, path("sample_cuts.json"), "--words", path("sample_words.json"), "--out", out)
        self.assertEqual(code, 0, text)
        with wave.open(out) as w:
            self.assertEqual(w.getnframes(), round(1.35 * 8000))

    def test_exit_codes(self):
        self.assertEqual(run("check", path("sample_bad_cuts.json"), path("sample_words.json"))[0], 1)
        self.assertEqual(run("join", self.wav, path("sample_cuts.json"), "--out", self.wav)[0], 2)
        self.assertEqual(run("join", "nope.wav", path("sample_cuts.json"), "--out", "x.wav")[0], 2)

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not installed")
    def test_other_formats_go_through_ffmpeg(self):
        m4a = os.path.join(self.tmp, "in.m4a")
        subprocess.run(["ffmpeg", "-v", "error", "-i", self.wav, m4a], check=True)
        self.assertEqual(j.read_audio(m4a)[1], 8000)


if __name__ == "__main__":
    unittest.main()
