import json
import os
import subprocess
import sys
import tempfile
import unittest

import model_pick as m

HERE = os.path.dirname(os.path.abspath(__file__))


def hook(event, config=None):
    env = {k: v for k, v in os.environ.items() if k != "MODEL_PICK_CONFIG"}
    if config:
        env["MODEL_PICK_CONFIG"] = config
    text = event if isinstance(event, str) else json.dumps(event)
    r = subprocess.run([sys.executable, os.path.join(HERE, "model_pick.py")], input=text, text=True,
                       capture_output=True, env=env)
    return r.returncode, r.stderr


def call(tool="Agent", **args):
    return {"tool_name": tool, "tool_input": args}


class Hook(unittest.TestCase):
    def test_no_model_is_blocked_and_says_what_to_do(self):
        for event in (call(prompt="x"), call("Task", prompt="x"), call(model="  ")):
            code, err = hook(event)
            self.assertEqual(code, 2)
            self.assertIn("`model`", err)

    def test_named_model_fork_and_other_tools_pass(self):
        for event in (call(model="haiku"), call(subagent_type="fork"), call("Read", file_path="a")):
            self.assertEqual(hook(event), (0, ""))

    def test_samples(self):
        for name, code in (("sample_no_model.json", 2), ("sample_with_model.json", 0)):
            with open(os.path.join(HERE, name)) as f:
                self.assertEqual(hook(f.read())[0], code)

    def test_unreadable_event_fails_open_out_loud(self):
        for bad in ("not json", "[]", '{"tool_name": "Agent", "tool_input": "x"}'):
            code, err = hook(bad)
            self.assertEqual(code, 1, bad)
            self.assertIn("allowed", err)

    def test_config(self):
        example = os.path.join(HERE, "model_pick.example.json")
        self.assertEqual(hook(call(subagent_type="my-pinned-agent"), example)[0], 0)
        self.assertIn("largest for judgment only", hook(call(), example)[1])
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.json")
            with open(p, "w") as f:
                json.dump({"tols": []}, f)
            self.assertEqual(hook(call(), p)[0], 1)

    def test_a_string_in_exempt_means_that_one_value(self):
        for exempt in ({"subagent_type": "fork"}, "fork", ["fork"]):
            cfg = m.clean({**m.DEFAULTS, "exempt": exempt})
            self.assertFalse(m.blocked("Agent", {"subagent_type": "fork"}, cfg), exempt)
            for kind in ("for", "", None):  # part of the word is not a match
                self.assertTrue(m.blocked("Agent", {"subagent_type": kind}, cfg), (exempt, kind))
            self.assertTrue(m.blocked("Agent", {}, cfg), exempt)

    def test_string_exempt_through_the_real_hook(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.json")
            with open(p, "w") as f:
                json.dump({"exempt": {"subagent_type": "fork"}}, f)
            self.assertEqual(hook(call(), p)[0], 2)
            self.assertEqual(hook(call(subagent_type="for"), p)[0], 2)
            self.assertEqual(hook(call(subagent_type="fork"), p)[0], 0)

    def test_settings_example_covers_the_default_tools(self):
        with open(os.path.join(HERE, "settings.example.json")) as f:
            entry = json.load(f)["hooks"]["PreToolUse"][0]
        self.assertEqual(entry["matcher"].split("|"), m.DEFAULTS["tools"])


if __name__ == "__main__":
    unittest.main()
