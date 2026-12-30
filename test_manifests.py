"""The plugin marketplace and each tool's plugin files agree with the folders on disk."""
import json
import os
import re
import subprocess
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
PLUGIN_ROOT = "${CLAUDE_PLUGIN_ROOT}"
HOOKS = {"model-pick", "injection-guard"}
TOOLS = sorted(n for n in os.listdir(ROOT)
               if not n.startswith(".") and n != "kits" and os.path.isfile(os.path.join(ROOT, n, "README.md")))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def hook_entry(name):
    [group] = json.loads(read(name, "hooks", "hooks.json"))["hooks"]["PreToolUse"]
    [hook] = group["hooks"]
    return group["matcher"], hook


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
        for name in sorted(set(TOOLS) - HOOKS):
            with self.subTest(name):
                skill = read(name, "skills", name, "SKILL.md")
                self.assertTrue(skill.startswith(f"---\nname: {name}\ndescription: "))
                paths = re.findall(re.escape(PLUGIN_ROOT) + r"/([\w./-]*\w)", skill)
                self.assertTrue(any(p.endswith(".py") for p in paths))
                for path in paths:
                    self.assertTrue(os.path.isfile(os.path.join(ROOT, name, path)), path)

    def test_hooks_use_the_same_matcher_as_the_settings_example(self):
        for name in sorted(HOOKS):
            with self.subTest(name):
                matcher, hook = hook_entry(name)
                example = json.loads(read(name, "settings.example.json"))["hooks"]["PreToolUse"][0]
                self.assertEqual(matcher, example["matcher"])
                self.assertIn(f'"{PLUGIN_ROOT}/', hook["command"])
                for key in ("timeout", "onFailure"):
                    self.assertEqual(hook.get(key), example["hooks"][0].get(key))

    def test_hook_commands_block_and_allow_from_another_folder(self):
        for name, sample, code in (("model-pick", "sample_no_model.json", 2),
                                   ("model-pick", "sample_with_model.json", 0),
                                   ("injection-guard", "sample_blocked.json", 2),
                                   ("injection-guard", "sample_allowed.json", 0)):
            with self.subTest(sample):
                event = json.loads(read(name, sample))
                if "transcript_path" in event:
                    event["transcript_path"] = os.path.join(ROOT, name, event["transcript_path"])
                env = {k: v for k, v in os.environ.items() if not k.endswith("_CONFIG")}
                env["CLAUDE_PLUGIN_ROOT"] = os.path.join(ROOT, name)
                r = subprocess.run(hook_entry(name)[1]["command"], shell=True, input=json.dumps(event), text=True,
                                   capture_output=True, env=env, cwd=os.path.abspath(os.sep))
                self.assertEqual(r.returncode, code, r.stderr)


if __name__ == "__main__":
    unittest.main()
