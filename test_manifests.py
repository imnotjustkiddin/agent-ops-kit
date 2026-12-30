"""The plugin marketplace and each tool's plugin files agree with the folders on disk."""
import json
import os
import re
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
PLUGIN_ROOT = "${CLAUDE_PLUGIN_ROOT}"
HOOKS = {"model-pick", "injection-guard", "kill-guard", "finish-check", "token-cap"}
TOOLS = sorted(n for n in os.listdir(ROOT)
               if not n.startswith(".") and n != "kits" and os.path.isfile(os.path.join(ROOT, n, "README.md")))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def hook_entries(data):
    """{event: (matcher, hook)} from a hooks file or a settings example: one command per event."""
    entries = {}
    for event, groups in data["hooks"].items():
        [group] = groups
        [hook] = group["hooks"]
        entries[event] = (group.get("matcher"), hook)
    return entries


def plugin_hooks(name):
    return hook_entries(json.loads(read(name, "hooks", "hooks.json")))


class Manifests(unittest.TestCase):
    def test_marketplace_lists_every_tool_once(self):
        market = json.loads(read(".claude-plugin", "marketplace.json"))
        self.assertEqual(market["name"], "agent-ops-kit")
        self.assertEqual(market["owner"], {"name": "Jake Hay"})
        self.assertEqual(sorted(p["name"] for p in market["plugins"]), TOOLS)
        for entry in market["plugins"]:
            self.assertEqual(entry["source"], "./" + entry["name"])
            plugin = json.loads(read(entry["name"], ".claude-plugin", "plugin.json"))
            self.assertEqual(plugin["name"], entry["name"])
            self.assertEqual(plugin["description"], entry["description"])

    def test_command_line_tools_have_a_skill_that_points_at_real_files(self):
        for name in sorted(set(TOOLS) - HOOKS - {"agent-habits"}):  # habits are prose, checked below
            with self.subTest(name):
                skill = read(name, "skills", name, "SKILL.md")
                self.assertTrue(skill.startswith(f"---\nname: {name}\ndescription: "))
                paths = re.findall(re.escape(PLUGIN_ROOT) + r"/([\w./-]*\w)", skill)
                self.assertTrue(any(p.endswith(".py") for p in paths))
                for path in paths:
                    self.assertTrue(os.path.isfile(os.path.join(ROOT, name, path)), path)

    def test_readme_lists_every_tool_once_and_the_ones_that_need_pyyaml(self):
        readme = read("README.md") + "\n" + read("CATALOG.md")
        self.assertEqual(sorted(re.findall(r"^\| \[([\w-]+)\]\(\1/\) \|", readme, re.M)), TOOLS)
        self.assertIn(f"There are {len(TOOLS)} tools.", readme)
        listed = re.search(r"PyYAML for these tools only: (.*?)\. ", readme)[1]
        needs = [t for t in TOOLS if any(re.search(r"^import yaml", read(t, f), re.M)
                                         for f in os.listdir(os.path.join(ROOT, t)) if f.endswith(".py"))]
        self.assertEqual(re.split(r", | and ", listed), needs)

    def test_every_agent_habits_skill_has_a_header(self):
        folder = os.path.join(ROOT, "agent-habits", "skills")
        for name in sorted(os.listdir(folder)):
            with self.subTest(name):
                skill = read("agent-habits", "skills", name, "SKILL.md")
                self.assertTrue(skill.startswith(f"---\nname: {name}\ndescription: "))

    def test_hooks_use_the_same_matcher_as_the_settings_example(self):
        for name in sorted(HOOKS):
            with self.subTest(name):
                plugin = plugin_hooks(name)
                example = hook_entries(json.loads(read(name, "settings.example.json")))
                self.assertEqual(sorted(plugin), sorted(example))
                for event, (matcher, hook) in plugin.items():
                    self.assertEqual(matcher, example[event][0])
                    self.assertIn(f'"{PLUGIN_ROOT}/', hook["command"])
                    for key in ("timeout", "onFailure"):
                        self.assertEqual(hook.get(key), example[event][1].get(key))

    def test_hook_commands_block_and_allow_from_another_folder(self):
        for name, sample, code in (("model-pick", "sample_no_model.json", 2),
                                   ("model-pick", "sample_with_model.json", 0),
                                   ("injection-guard", "sample_blocked.json", 2),
                                   ("injection-guard", "sample_allowed.json", 0),
                                   ("kill-guard", "sample_blocked.json", 2),
                                   ("kill-guard", "sample_allowed.json", 0)):
            with self.subTest(sample):
                event = json.loads(read(name, sample))
                if "transcript_path" in event:
                    event["transcript_path"] = os.path.join(ROOT, name, event["transcript_path"])
                env = {k: v for k, v in os.environ.items() if not k.endswith("_CONFIG")}
                env["CLAUDE_PLUGIN_ROOT"] = os.path.join(ROOT, name)
                r = subprocess.run(plugin_hooks(name)["PreToolUse"][1]["command"], shell=True, input=json.dumps(event), text=True,
                                   capture_output=True, env=env, cwd=os.path.abspath(os.sep))
                self.assertEqual(r.returncode, code, r.stderr)

    def test_hooks_that_answer_in_json_work_from_another_folder(self):
        sample = json.loads(read("token-cap", "sample_event.json"))
        sample["transcript_path"] = os.path.join(ROOT, "token-cap", sample["transcript_path"])
        with tempfile.TemporaryDirectory() as tmp:
            for name, event, payload, setting, key in (
                    ("token-cap", "PreToolUse", sample, {"TOKEN_CAP_LIMIT": "1"}, "continue"),
                    ("token-cap", "UserPromptSubmit", {**sample, "hook_event_name": "UserPromptSubmit"},
                     {"TOKEN_CAP_LIMIT": "1"}, "decision"),
                    ("finish-check", "Stop", {"session_id": "s"}, {"FINISH_CHECK_COMMAND": "false"}, "decision")):
                with self.subTest(event):
                    env = {**os.environ, **setting, "CLAUDE_PLUGIN_ROOT": os.path.join(ROOT, name), "TMPDIR": tmp,
                           "CLAUDE_PROJECT_DIR": tmp}
                    env.pop("FINISH_CHECK_RUNNING", None)
                    r = subprocess.run(plugin_hooks(name)[event][1]["command"], shell=True, input=json.dumps(payload),
                                       text=True, capture_output=True, env=env, cwd=os.path.abspath(os.sep))
                    self.assertEqual(r.returncode, 0, r.stderr)
                    self.assertIn(key, json.loads(r.stdout))


if __name__ == "__main__":
    unittest.main()
