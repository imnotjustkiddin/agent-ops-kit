import os
import re
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def front(*parts):
    with open(os.path.join(HERE, *parts), encoding="utf-8") as f:
        head = re.match(r"---\n(.*?)\n---\n", f.read(), re.S).group(1)
    return dict(line.split(": ", 1) for line in head.splitlines())


class Habits(unittest.TestCase):
    def test_skills_are_named_after_their_folders(self):
        names = sorted(os.listdir(os.path.join(HERE, "skills")))
        self.assertEqual(names, ["process-first", "verify-output"])
        for name in names:
            meta = front("skills", name, "SKILL.md")
            self.assertEqual(meta["name"], name)
            self.assertIn("Use before", meta["description"])

    def test_agents_cannot_write_and_name_a_model(self):
        names = sorted(os.listdir(os.path.join(HERE, "agents")))
        self.assertEqual(names, ["explorer.md", "reviewer.md"])
        for file in names:
            meta = front("agents", file)
            self.assertEqual(meta["name"] + ".md", file)
            self.assertEqual(meta["tools"], "Read, Grep, Glob")
            self.assertIn(meta["model"], ("haiku", "sonnet"))


if __name__ == "__main__":
    unittest.main()
