import json
import os
import subprocess
import sys
import unittest

import kill_guard as g

HERE = os.path.dirname(os.path.abspath(__file__))


def hook(event):
    r = subprocess.run([sys.executable, os.path.join(HERE, "kill_guard.py")], capture_output=True, text=True,
                       input=event if isinstance(event, str) else json.dumps(event))
    return r.returncode, r.stderr


class Rules(unittest.TestCase):
    def test_blocked(self):
        for cmd in ("pkill node", "killall -9 python3", "/usr/bin/pkill -f x", "cd /tmp && pkill -9 -f 'my run'",
                    "echo hi\npkill foo", "sudo -u web killall nginx", "timeout 5 pkill x", "env A=1 nohup pkill x",
                    "FOO=1 pkill x", "\\pkill x", "'pkill' x", "if true; then pkill x; fi", "(pkill x)",
                    "echo $(pkill x)", 'echo "$(killall x)"', "bash -c 'pkill x'", 'sh -lc "cd a && killall b"',
                    "eval 'pkill x'", "bash <<EOF\npkill x\nEOF", "ls 2>&1 | pkill x", "pkill x &",
                    "pgrep -f x | xargs kill", "ps aux | grep x | awk '{print $2}' | xargs -r kill -9",
                    "ps aux | xargs -I {} kill {}", "kill $(pgrep -f x)", "kill -9 `pidof x`",
                    'kill "$(lsof -ti:3000)"', "kill $(ps aux | grep x | awk '{print $2}')", "kill -9 -1",
                    "kill 0", "kill -TERM -- -4242", "kill -s KILL -1", "fuser -k 3000/tcp", "true && \\\n pkill x",
                    "git commit -m \"$(cat <<'EOF'\ndon't\nEOF\n)\" && pkill x", "echo $((1+2)); pkill x",
                    "case $1 in a) pkill x;; esac", "stop() { pkill x; }; stop", "sudo -- pkill x",
                    # ways past an earlier version
                    "pkill>/dev/null x", ">/dev/null pkill x", "2>/dev/null pkill x", "2>&1 pkill x",
                    "&>/dev/null pkill x", "ls >&2; pkill x", "ls 2>/dev/null & pkill x", "env -S 'pkill x'",
                    "env -S'pkill x'", "env -i pkill x", "sudo --user web pkill x", "timeout --signal KILL 5 pkill x",
                    "caffeinate -i pkill x", "builtin kill 0", "xargs -J % kill %", "su -c 'pkill x'",
                    "coproc pkill x", "kill >/dev/null $(pgrep x)", "cat <(pkill x)"):
            self.assertTrue(g.reason(cmd), cmd)

    def test_allowed(self):
        for cmd in ("kill 12345", "kill -9 12345", "kill %1", "kill $pid", 'kill -TERM "$pid"', "kill -1 4242",
                    "kill -l", "kill -0 $pid", "kill $(cat server.pid)", "timeout 120 make test", "pgrep -fl node",
                    "git commit -m 'stop using pkill'", 'echo "run killall later"', "echo 'a; pkill b'",
                    "grep -rn pkill src", "man pkill", "command -v pkill", "ls # pkill x",
                    "cat > notes.md <<'EOF'\npkill node\nEOF\nls", "python3 x.py --kill-after 5",
                    "ls > pkill", "make 2>&1 | tee pkill", "kill $pid 2>/dev/null", "echo 0 > kill", "docker kill web", "make skill", "fuser 3000/tcp",
                    "git commit -m \"$(cat <<'EOF'\nDon't use pkill (or killall)\n1) pkill x\nEOF\n)\" && git push"):
            self.assertIsNone(g.reason(cmd), cmd)

    def test_known_gaps(self):
        """What the README says it does not catch. If one of these starts failing, the README is out of date."""
        for cmd in ("./stop-all.sh", "p=pkill; $p node", "python3 -c 'import os; os.system(\"pkill x\")'",
                    "pgrep x | while read p; do kill $p; done", "for p in $(pidof x); do kill $p; done",
                    "ssh host 'pkill x'", "find . -exec pkill x ;", "echo 'pkill x' | sh", "kill 4242",
                    "pgrep x | xargs sh -c 'kill $0'", "sh <<< 'pkill x'", "$'pkill' x",
                    "function f { pkill x; }; f", "kill -- -$pid"):
            self.assertIsNone(g.reason(cmd), cmd)


class Hook(unittest.TestCase):
    def test_samples(self):
        for name, code in (("sample_blocked.json", 2), ("sample_allowed.json", 0)):
            with open(os.path.join(HERE, name)) as f:
                self.assertEqual(hook(f.read())[0], code, name)

    def test_other_tools_pass_and_bad_input_fails_open(self):
        self.assertEqual(hook({"tool_name": "Write", "tool_input": {"command": "pkill x"}}), (0, ""))
        code, err = hook("not json")
        self.assertEqual(code, 1)
        self.assertIn("allowed", err)

    def test_broken_shell_does_not_crash(self):
        for cmd in ("echo 'open", "echo $(", "cat <<EOF", "`", '"', "\\", ""):
            self.assertIsNone(g.reason(cmd), cmd)


if __name__ == "__main__":
    unittest.main()
