"""Large files outside .size-allowlist fail, allowed ones warn. Each test builds a throwaway git repo."""
import contextlib
import io
import os
import subprocess
import tempfile
import unittest

import size_guard

MB = 1024 * 1024


def run(cwd, *args):
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


def write(root, rel, size):
    path = os.path.join(root, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(os.urandom(size))


class TempRepo(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = self._tmp.name
        run(self.root, "init", "-q", "-b", "main")
        run(self.root, "config", "user.email", "t@example.com")
        run(self.root, "config", "user.name", "t")
        run(self.root, "config", "commit.gpgsign", "false")
        with open(os.path.join(self.root, ".size-allowlist"), "w") as fh:
            fh.write("# allowed\naudio/raw/*.mp3\nvideo/clips/**/*.mp4\n"
                     "renders/\n*.wav  # name anywhere\n")
        write(self.root, "README.md", 10)
        run(self.root, "add", "-A")
        run(self.root, "commit", "-q", "-m", "base")

    def tearDown(self):
        self._tmp.cleanup()

    def commit(self, msg="change"):
        run(self.root, "add", "-A")
        run(self.root, "commit", "-q", "-m", msg)

    def main(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = size_guard.main(["--repo", self.root, *args])
        return code, out.getvalue()


class Guard(TempRepo):
    def test_small_files_pass(self):
        write(self.root, "notes/a.txt", 1000)
        self.commit()
        code, out = self.main()
        self.assertEqual(code, 0)
        self.assertNotIn("FAIL", out)
        self.assertNotIn("WARN", out)

    def test_large_file_outside_allowlist_fails(self):
        write(self.root, "assets/big.mov", 3 * MB)
        self.commit()
        code, out = self.main()
        self.assertEqual(code, 1)
        self.assertIn("FAIL assets/big.mov: 3.0 MB", out)

    def test_allowed_media_warns_and_passes(self):
        write(self.root, "audio/raw/x.mp3", 3 * MB)
        write(self.root, "video/clips/slug/reel_9x16.mp4", 5 * MB)
        write(self.root, "renders/video-sets/slug/board.jpg", int(2.5 * MB))
        write(self.root, "deep/dir/take.wav", 3 * MB)
        self.commit()
        code, out = self.main()
        self.assertEqual(code, 0, out)
        self.assertEqual(out.count("WARN"), 4, out)
        self.assertIn("13.5 MB added or changed", out)

    def test_pattern_stays_in_its_folder(self):
        # audio/raw/*.mp3 does not cover a subfolder
        write(self.root, "audio/raw/sub/take.mp3", 3 * MB)
        self.commit()
        self.assertEqual(self.main()[0], 1)

    def test_uncommitted_and_untracked_files_count(self):
        write(self.root, "loose/big.bin", 3 * MB)
        code, out = self.main()
        self.assertEqual(code, 1)
        self.assertIn("loose/big.bin", out)

    def test_ignored_files_do_not_count(self):
        with open(os.path.join(self.root, ".gitignore"), "w") as fh:
            fh.write("out/\n")
        write(self.root, "out/render.mp4", 3 * MB)
        self.assertEqual(self.main()[0], 0)

    def test_modified_file_counts_at_full_size(self):
        write(self.root, "data/blob.bin", 3 * MB)
        self.commit()
        code, _ = self.main("--base", "HEAD")
        self.assertEqual(code, 0)  # unchanged since HEAD
        write(self.root, "data/blob.bin", 3 * MB)
        code, out = self.main("--base", "HEAD")
        self.assertEqual(code, 1)
        self.assertIn("3.0 MB added or changed", out)

    def test_deleted_files_are_ignored(self):
        write(self.root, "data/blob.bin", 3 * MB)
        self.commit()
        os.remove(os.path.join(self.root, "data/blob.bin"))
        self.commit("delete")
        self.assertEqual(self.main("--base", "HEAD~1")[0], 0)

    def test_history_finds_a_large_file_deleted_before_the_tip(self):
        write(self.root, "data/transient.bin", 3 * MB)
        self.commit("add large file")
        os.remove(os.path.join(self.root, "data/transient.bin"))
        self.commit("remove large file")

        self.assertEqual(self.main("--committed", "--base", "HEAD~2")[0], 0)
        code, output = self.main("--history", "--base", "HEAD~2")
        self.assertEqual(code, 1, output)
        self.assertIn("FAIL data/transient.bin: 3.0 MB", output)

    def test_history_does_not_count_a_file_already_on_the_merged_base(self):
        run(self.root, "checkout", "-q", "-b", "topic")
        write(self.root, "topic.txt", 10)
        self.commit()
        run(self.root, "checkout", "-q", "main")
        write(self.root, "data/base.bin", 3 * MB)
        self.commit()
        run(self.root, "checkout", "-q", "topic")
        run(self.root, "merge", "--no-edit", "main")
        code, output = self.main("--history", "--base", "main")
        self.assertEqual(code, 0, output)
        self.assertNotIn("data/base.bin", output)

    def test_base_defaults_to_merge_base_with_origin_main(self):
        run(self.root, "update-ref", "refs/remotes/origin/main", "HEAD")
        run(self.root, "checkout", "-q", "-b", "feature")
        write(self.root, "feature/big.bin", 3 * MB)
        self.commit()
        run(self.root, "checkout", "-q", "main")
        write(self.root, "main-only/big.bin", 3 * MB)
        self.commit("main moved on")
        run(self.root, "update-ref", "refs/remotes/origin/main", "HEAD")
        run(self.root, "checkout", "-q", "feature")
        code, out = self.main()
        self.assertEqual(code, 1)
        self.assertIn("feature/big.bin", out)
        self.assertNotIn("main-only", out)

    def test_falls_back_to_head_parent_without_origin(self):
        write(self.root, "a/big.bin", 3 * MB)
        self.commit("first big")
        write(self.root, "b/small.txt", 10)
        self.commit("second")
        # no origin/main: base is HEAD~1, so a/big.bin (two commits back) is not counted
        self.assertEqual(self.main()[0], 0)

    def test_limit_is_configurable(self):
        write(self.root, "x/mid.bin", int(1.5 * MB))
        self.commit()
        self.assertEqual(self.main()[0], 0)
        self.assertEqual(self.main("--limit-mb", "1")[0], 1)

    def test_unknown_base_is_an_error(self):
        self.assertEqual(self.main("--base", "nope")[0], 2)

    def test_outside_a_git_repo_is_an_error(self):
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(size_guard.main(["--repo", d]), 2)


class Patterns(unittest.TestCase):
    def test_globs(self):
        pats = ["audio/raw/*.mp3", "video/clips/**/*.mp4", "renders/", "*.wav"]
        self.assertEqual(size_guard.covered("audio/raw/a.mp3", pats), pats[0])
        self.assertIsNone(size_guard.covered("audio/raw/x/a.mp3", pats))
        self.assertEqual(size_guard.covered("video/clips/a.mp4", pats), pats[1])
        self.assertEqual(size_guard.covered("video/clips/a/b/c.mp4", pats), pats[1])
        self.assertEqual(size_guard.covered("renders/v/s/x.jpg", pats), pats[2])
        self.assertEqual(size_guard.covered("any/where/x.wav", pats), pats[3])
        self.assertIsNone(size_guard.covered("video/clips/a.mp4.bak", pats))

    def test_comments_and_blanks(self):
        with tempfile.NamedTemporaryFile("w", delete=False, suffix=".txt") as fh:
            fh.write("# header\n\n  a/*.mp3   # trailing note\n")
        try:
            self.assertEqual(size_guard.load_allowlist(fh.name), ["a/*.mp3"])
        finally:
            os.unlink(fh.name)
        self.assertEqual(size_guard.load_allowlist("/no/such/file"), [])


if __name__ == "__main__":
    unittest.main()
