import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


class Hook(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name

    def stop(self, command, active=False, prompt="p1", **env):
        base = {k: v for k, v in os.environ.items() if not k.startswith("FINISH_CHECK")}
        base.update({"TMPDIR": self.dir, "CLAUDE_PROJECT_DIR": self.dir, **env})
        if command is not None:
            base["FINISH_CHECK_COMMAND"] = command
        event = {"hook_event_name": "Stop", "session_id": "s", "stop_hook_active": active}
        if prompt:
            event["prompt_id"] = prompt
        r = subprocess.run([sys.executable, os.path.join(HERE, "finish_check.py")], input=json.dumps(event),
                           env=base, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout) if r.stdout else {}

    def test_no_command_or_passing_tests_let_it_stop(self):
        self.assertEqual(self.stop(None), {})
        self.assertEqual(self.stop("true"), {})

    def test_failure_blocks_with_output_from_the_project_folder(self):
        out = self.stop("pwd; echo No such file; exit 3", FINISH_CHECK_SHOW_OUTPUT="1")
        self.assertEqual(out["decision"], "block")
        for part in ("No such file", "Exit code: 3", os.path.basename(self.dir)):
            self.assertIn(part, out["reason"])

    def test_gives_up_after_the_limit_even_if_stop_hook_active_is_false(self):
        for prompt, active in (("p1", True), ("p2", False), (None, True)):
            results = [self.stop("false", active and i > 0, prompt) for i in range(4)]
            self.assertEqual([r.get("decision") for r in results], ["block", "block", None, None], prompt)
            self.assertIn("still fail", results[2]["systemMessage"])

    def test_a_new_prompt_or_a_pass_starts_the_count_again(self):
        for prompt in ("a", "b"):
            self.assertIn("try 1 of 1", self.stop("false", prompt=prompt, FINISH_CHECK_MAX_BLOCKS="1")["reason"])
        self.stop("true", prompt="a")
        self.assertIn("try 1 of 2", self.stop("false", True, "a")["reason"])

    def test_slow_command_is_stopped_and_counts_as_a_failure(self):
        start = time.time()
        out = self.stop("sleep 30", FINISH_CHECK_TIMEOUT="1")
        self.assertIn("did not finish in 1 seconds", out["reason"])
        self.assertLess(time.time() - start, 15)

    def test_a_process_left_behind_does_not_hang_the_hook(self):
        start = time.time()
        self.assertEqual(self.stop("sleep 5 & true"), {})
        self.assertLess(time.time() - start, 4)

    def test_does_not_run_inside_itself(self):
        self.assertEqual(self.stop("false", FINISH_CHECK_RUNNING="1"), {})

    def test_bad_setting_or_missing_folder_lets_it_stop(self):
        for env in ({"FINISH_CHECK_TIMEOUT": "soon"}, {"CLAUDE_PROJECT_DIR": "/no/such/folder"}):
            r = subprocess.run([sys.executable, os.path.join(HERE, "finish_check.py")], input="{}", text=True,
                               capture_output=True, env={**os.environ, "FINISH_CHECK_COMMAND": "false",
                                                         "TMPDIR": self.dir, **env})
            self.assertEqual((r.returncode, r.stdout), (1, ""))


if __name__ == "__main__":
    unittest.main()
