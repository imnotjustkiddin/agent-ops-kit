import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import token_cap as c

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, "sample_transcript.jsonl")


def hook(event, limit=None):
    env = {k: v for k, v in os.environ.items() if k != "TOKEN_CAP_LIMIT"}
    if limit is not None:
        env["TOKEN_CAP_LIMIT"] = limit
    r = subprocess.run([sys.executable, os.path.join(HERE, "token_cap.py")], env=env, capture_output=True, text=True,
                       input=event if isinstance(event, str) else json.dumps(event))
    return r.returncode, json.loads(r.stdout) if r.stdout else None


def event(name="PreToolUse", path=SAMPLE):
    return {"hook_event_name": name, "transcript_path": path}


class Count(unittest.TestCase):
    def test_each_message_once_with_cheap_cache_reads(self):
        self.assertEqual(c.used(SAMPLE), 450)

    def test_subagents_count_and_bad_lines_are_skipped(self):
        with tempfile.TemporaryDirectory() as d:
            main = Path(d, "s.jsonl")
            main.write_text('not json\nnull\n[1]\n{"message": "x"}\n{"message": {"usage": null}}\n'
                            '{"message": {"id": "a", "usage": {"output_tokens": 5}}}\n')
            sub = Path(d, "s", "subagents", "deeper")
            sub.mkdir(parents=True)
            (sub / "agent.jsonl").write_text('{"message": {"id": "b", "usage": {"output_tokens": 7}}}\n')
            self.assertEqual(c.used(main), 12)

    def test_limit_spellings(self):
        for text, n in (("", 0), ("0", 0), ("500k", 500_000), ("1.5M", 1_500_000), ("2,000_000", 2_000_000)):
            self.assertEqual(c.parse_limit(text), n, text)
        for text in ("lots", "-5", "2g"):
            self.assertRaises(ValueError, c.parse_limit, text)


class Hook(unittest.TestCase):
    def test_off_without_a_limit(self):
        self.assertEqual(hook(event()), (0, None))
        self.assertEqual(hook("not json", "0"), (0, None))

    def test_under_the_limit_passes(self):
        self.assertEqual(hook(event(), "451"), (0, None))

    def test_at_the_limit_denies_the_tool_and_ends_the_turn(self):
        code, out = hook(event(), "450")
        self.assertEqual(code, 0)
        self.assertIs(out["continue"], False)
        self.assertEqual(out["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertIn("450", out["stopReason"])

    def test_over_the_limit_refuses_the_next_prompt(self):
        self.assertEqual(hook(event("UserPromptSubmit"), "10")[1]["decision"], "block")
        self.assertEqual(hook(event("UserPromptSubmit", "/no/such/file"), "10"), (0, None))

    def test_cannot_check_fails_open_with_an_error(self):
        for ev, limit in ((event(path="/no/such/file"), "10"), ("not json", "10"), (event(), "lots")):
            self.assertEqual(hook(ev, limit), (1, None))


if __name__ == "__main__":
    unittest.main()
