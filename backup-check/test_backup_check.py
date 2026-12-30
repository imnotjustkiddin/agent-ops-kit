import glob
import io
import os
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import unittest

import backup_check as b

TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backup_check.py")


class BackupCheck(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = os.path.realpath(tmp.name)
        self.write("data.csv", "a,b\n1,2\n")
        db = sqlite3.connect(self.path("app.db"))
        db.execute("create table t (x)")
        db.execute("insert into t values (7)")
        db.commit()
        db.close()
        self.config()

    def path(self, *p):
        return os.path.join(self.dir, *p)

    def write(self, name, text):
        with open(self.path(name), "w") as f:
            f.write(text)

    def config(self, files='["*.csv", "*.db"]', extra="keep: 2\n"):
        self.write("b.yaml", f"dest: out\nfiles: {files}\n{extra}")

    def tool(self, *args):
        return subprocess.run([sys.executable, TOOL, args[0], self.path("b.yaml"), *args[1:]],
                              capture_output=True, text=True)

    def archives(self):
        return sorted(glob.glob(self.path("out", "*.tar.gz")))

    def test_backup_restores_files_and_database(self):
        r = self.tool("run")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.tool("restore", self.path("back")).returncode, 0)
        db = sqlite3.connect(self.path("back", "app.db"))
        self.assertEqual(db.execute("select x from t").fetchone(), (7,))
        db.close()
        self.assertEqual(self.tool("restore", self.path("back")).returncode, 1)  # not empty

    def test_damaged_archive_fails(self):
        self.tool("run")
        with open(self.archives()[0], "r+b") as f:
            f.truncate(os.path.getsize(f.name) // 2)
        self.assertEqual(self.tool("verify").returncode, 1)

    def test_changed_content_fails_the_checksum(self):
        path = self.path("x.tar.gz")
        with tarfile.open(path, "w:gz") as tar:
            for name, data in (("a.txt", b"new"), ("MANIFEST.json", b'{"a.txt": "0000"}')):
                info = tarfile.TarInfo(name)
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
        with self.assertRaisesRegex(b.Failed, "checksum"):
            b.verify(path)

    def test_path_escape_is_refused(self):
        path = self.path("x.tar.gz")
        with tarfile.open(path, "w:gz") as tar:
            tar.addfile(tarfile.TarInfo("../escape"))
        with self.assertRaisesRegex(b.Failed, "unsafe"):
            b.verify(path)

    def test_broken_json_is_caught_and_nothing_is_pruned(self):
        self.tool("run")
        self.tool("run")
        before = self.archives()
        self.write("s.json", "{half")
        self.config('["*.json"]')
        self.assertEqual(self.tool("run").returncode, 1)
        self.assertEqual(self.archives(), before)
        self.assertEqual(len(glob.glob(self.path("out", "*.failed"))), 1)

    def test_pruning_leaves_other_files_alone(self):
        os.mkdir(self.path("out"))
        for name in ("backup-2019.tar.gz", "backup-photos.tar.gz"):
            self.write(os.path.join("out", name), "mine")
        for _ in range(3):
            self.assertEqual(self.tool("run").returncode, 0)
        self.assertEqual(len(self.archives()), 4)  # two of ours, and both of theirs
        self.assertTrue(os.path.exists(self.path("out", "backup-photos.tar.gz")))

    def test_keep_and_missing_file_and_age(self):
        for _ in range(3):
            self.tool("run")
        self.assertEqual(len(self.archives()), 2)
        os.utime(self.archives()[-1], (0, 0))
        self.config(extra="max_age_hours: 1\n")
        self.assertIn("hours old", self.tool("verify").stdout)
        self.config('["gone.txt"]')
        self.assertIn("nothing matches", self.tool("run").stdout)
        self.write("b.yaml", "files: []")
        self.assertEqual(self.tool("run").returncode, 2)


if __name__ == "__main__":
    unittest.main()
