import contextlib
import io
import json
import os
import tempfile
import unittest

import publish_desk as d

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, "sample", "desk.yaml")
NOW = "2030-04-30T00:00:00+00:00"


def post(id, text=None, channel="short", when="2030-05-01T09:00:00+00:00", **extra):
    return {"id": id, "channel": channel, "text": text or f"note {id}", "when": when, **extra}


class Desk(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.out = os.path.join(self.dir, "outbox.jsonl")

    def desk(self, queue, *flags, config=CONFIG):
        path = os.path.join(self.dir, "queue.json")
        with open(path, "w") as f:
            json.dump(queue, f)
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = d.main([path, "--config", config, "--outbox", self.out, "--now", NOW, *flags])
        return code, out.getvalue()

    def config(self, text):
        path = os.path.join(self.dir, "c.yaml")
        with open(path, "w") as f:
            f.write(text)
        return path

    def test_dry_run_writes_nothing(self):
        code, out = self.desk([post("a")])
        self.assertEqual(code, 0)
        self.assertIn("WOULD APPROVE a", out)
        self.assertEqual(os.listdir(self.dir), ["queue.json"])

    def test_second_run_does_not_write_twice(self):
        self.desk([post("a")], "--go")
        code, out = self.desk([post("a")], "--go")
        self.assertEqual(code, 0)
        self.assertIn("ALREADY a", out)
        self.assertEqual(len(d.read_outbox(self.out)), 1)

    def test_duplicate_and_reused_id(self):
        self.desk([post("a", "Sale on Saturday")], "--go")
        code, out = self.desk([post("b", "sale  on saturday"), post("a", "changed")], "--go")
        self.assertEqual(code, 1)
        self.assertIn("REFUSE b: duplicate", out)
        self.assertIn("REFUSE a: id already used", out)

    def test_cap_counts_the_outbox_and_one_day(self):
        self.desk([post("a"), post("b")], "--go")
        code, out = self.desk([post("c"), post("e", when="2030-05-02T09:00:00+00:00")], "--go")
        self.assertIn("REFUSE c: daily cap", out)
        self.assertIn("APPROVE e", out)

    def test_cap_day_uses_the_configured_offset(self):
        config = self.config('utc_offset: "-05:00"\nchannels: {short: {daily_cap: 1}}\n')
        code, out = self.desk([post("a", when="2030-05-01T23:00:00+00:00"),
                               post("b", when="2030-05-02T03:00:00+00:00")], config=config)
        self.assertIn("daily cap reached for 2030-05-01", out)

    def test_preflight(self):
        bad = [(post("a", "x" * 121), "limit 120"), (post("b", "Hi {{name}}"), "placeholder"),
               (post("c", "Act now"), "banned word"), (post("e", channel="nope"), "unknown channel"),
               (post("f", when="2030-05-01T09:00:00"), "offset"), (post("g", when="2020-05-01T09:00:00Z"), "passed"),
               (post("h", media="missing.png"), "not found"), (post("i", tag="x"), "unknown field"), ({"id": "j"}, "missing")]
        for item, words in bad:
            code, out = self.desk([item], "--go")
            self.assertEqual(code, 1, item)
            self.assertIn(words, out)
        self.assertFalse(os.path.exists(self.out))

    def test_pause_file_and_setting(self):
        open(self.out + ".pause", "w").close()
        self.assertIn("PAUSED", self.desk([post("a")], "--go")[1])
        os.remove(self.out + ".pause")
        config = self.config("paused: true\nchannels: {}\n")
        self.assertEqual(self.desk([post("a")], "--go", config=config)[0], 1)
        self.assertFalse(os.path.exists(self.out))

    def test_config_typo_is_bad_input(self):
        config = self.config("channels: {short: {daly_cap: 1}}\n")
        self.assertEqual(self.desk([], config=config)[0], 2)

    def test_damaged_outbox_approves_nothing(self):
        with open(self.out, "w") as f:
            f.write("{broken\n")
        self.assertEqual(self.desk([post("a")], "--go")[0], 2)

    def test_sample(self):
        with open(os.path.join(HERE, "sample", "queue.json")) as f:
            code, out = self.desk(json.load(f), "--go")
        self.assertEqual((code, [p["id"] for p in d.read_outbox(self.out)]), (1, ["p1", "p3"]))


if __name__ == "__main__":
    unittest.main()
