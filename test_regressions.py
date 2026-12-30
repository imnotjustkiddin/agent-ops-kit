"""Local, disposable policy regression tests. Never execute hook input."""
import csv
import http.server
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest

ROOT = Path(__file__).resolve().parent


class Safety(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def file(self, path, contents):
        p = self.dir / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(contents, encoding="utf-8")
        return p

    def cli(self, tool, *args, event=None, code=0, **env):
        name = {"test-tamper-guard": "tamper_guard", "support-safety-check": "safety_check",
                "night-runner": "night_runner"}.get(tool, tool.replace("-", "_"))
        r = subprocess.run([sys.executable, ROOT / tool / (name + ".py"), *args], cwd=self.dir,
                           input=json.dumps(event), capture_output=True, text=True, timeout=30,
                           env={**os.environ, "TMPDIR": str(self.dir), **env})
        self.assertEqual(r.returncode, code, (tool, r.stdout, r.stderr))
        return r.stdout

    def test_retention_preserves_only_good_copy(self):
        self.file("b.yml", "root: src\ndest: backups\nkeep: 1\nfiles: [report]")
        self.file("src/report", "ok")
        self.cli("backup-check", "run", "b.yml")
        good, = (self.dir / "backups").glob("*.tar.gz")
        self.file("backups/backup-20990101-000000-000000.tar.gz", "junk")
        self.assertNotIn("PASS", self.cli("backup-check", "run", "b.yml", code=1))
        self.assertTrue(good.is_file())

    def test_optouts_and_formula(self):
        original = self.file("opt.csv", "value\nbo@example.org\n")
        self.file("bad.csv", "email\nanna@example.org\ntypo\n")
        self.cli("suppression-merge", "bad.csv", "--out", "opt.csv", code=1)
        self.assertEqual(original.read_text(), "value\nbo@example.org\n")
        self.file("contacts.csv", "email,name\nanna@example.org,=1+1\nbo@example.org,Bo\n")
        args = ["contacts.csv", "--optout", "opt.csv"]
        self.cli("lead-intake", *args)
        with (self.dir / "result/accepted.csv").open() as stream:
            self.assertEqual(list(csv.reader(stream))[1:], [["anna@example.org", "'=1+1"]])
        self.cli("lead-intake", *args, code=2)

    def test_media_boundary_and_changed_bytes(self):
        self.file("desk.yml", "channels: {short: {daily_cap: 3}}")
        def post(media, code):
            self.file("queue/q.json", json.dumps([dict(id="a", channel="short", text="hello",
                                                        when="2030-02-01T00:00:00Z", media=media)]))
            self.cli("publish-desk", "queue/q.json", "--config", "desk.yml", "--outbox", "out",
                     "--now", "2029-01-01T12:00:00Z", "--go", code=code)
        f = self.dir / "sample.jpg"
        f.write_bytes(b"\xff\xd8\xfffixture")
        post("../sample.jpg", 1)
        self.assertFalse((self.dir / "out").exists())
        local = self.dir / "queue/media.jpg"
        local.write_bytes(f.read_bytes())
        post("media.jpg", 0)
        self.assertIn("media_sha256", json.loads((self.dir / "out").read_text()))
        verify = ["publish-desk", "queue/q.json", "--config", "desk.yml", "--outbox", "out", "--check-media"]
        self.cli(*verify)
        local.write_bytes(f.read_bytes() + b"changed")
        self.cli(*verify, code=2)
        post("media.jpg", 1)

    def test_staged_and_committed(self):
        def git(*args):
            return subprocess.check_output(["git", "-c", "user.name=Example", "-c", "user.email=t@example.invalid",
                                            "-c", "commit.gpgsign=false", *args], cwd=self.dir)
        git("init", "-q")
        data = "def test_sum():\n    assert 1 + 2 == 3\n"
        self.file("test_sum.py", data)
        git("add", ".")
        git("commit", "-qm", "baseline")
        git("rm", "-q", "test_sum.py")
        self.file("big", "Z" * 3145728)
        git("add", "big")
        self.file("big", "short")
        self.file("test_sum.py", data)
        for mode in ([], ["--staged"], ["--committed", "--base", "HEAD~1"]):
            if "--committed" in mode:
                git("commit", "-qm", "candidate")
            for tool in ("size-guard", "test-tamper-guard"):
                self.cli(tool, *mode, code=1)

    def test_mail_provenance(self):
        recipient = "recipient@example.org"
        use = {"type": "tool_use", "id": "a", "name": "mcp__mail__get_thread"}
        result = {"type": "tool_result", "tool_use_id": "a", "content": json.dumps({
            "from": {"emailAddress": {"address": "real@example.org", "name": recipient}},
            "body": recipient})}
        def lines(*blocks):
            return "\n".join(json.dumps({"message": {"content": [b]}}) for b in blocks)
        for transcript in ("{oops", lines(result), lines(use), lines(use, result)):
            self.file("t", transcript)
            self.cli("injection-guard", "--fail-closed", event={"tool_name": "mcp__mail__send_message",
                     "tool_input": {"to": recipient}, "transcript_path": "t"}, code=2)

    def test_hook_decisions(self):
        for value in (True, "inherit"):
            self.cli("model-pick", event=dict(tool_name="Agent", tool_input=dict(model=value)), code=2)
        self.cli("kill-guard", event=dict(tool_name="Bash", tool_input=dict(command="kill -TERM 00")), code=2)
        out = self.cli("finish-check", event=dict(cwd=str(self.dir)), FINISH_CHECK_COMMAND="echo PRIVATE; exit 1",
                       FINISH_CHECK_SHOW_OUTPUT="0", CLAUDE_PROJECT_DIR=str(self.dir))
        self.assertEqual(json.loads(out)["decision"], "block")
        self.assertNotIn("PRIVATE", out)
        self.file("usage", "\n".join(json.dumps(dict(message=dict(id=str(i), usage=dict(cache_read_input_tokens=1))))
                                      for i in range(10)))
        out = self.cli("token-cap", event=dict(hook_event_name="PreToolUse", transcript_path="usage"), TOKEN_CAP_LIMIT="1")
        self.assertFalse(json.loads(out)["continue"])

    def test_executable_gate_requires_opt_in(self):
        self.file("g", "gates: {x: [{command: [touch, marker]}]}")
        self.cli("work-gate", "check", "g", "x", code=2)
        self.assertFalse((self.dir / "marker").exists())
        self.cli("work-gate", "check", "g", "x", "--allow-command", code=1)
        self.assertTrue((self.dir / "marker").exists())

    def test_false_must_be_boolean(self):
        self.file("c", 'items: [{id: a, what: Tests, may_skip: "false"}]')
        self.file("sheet", "version: 1\ncommit: abc1234\ndecided_by: me\nitems: {a: {status: skip, reason: busy}}")
        self.cli("release-check", "check", "c", "sheet", code=2)
        self.file("mail", '{"steps":[{"body":"Try example.org/start","subject":"Introduction"}]}')
        self.file("cfg", 'first_step_links: "false"')
        self.cli("presend-gate", "mail", "--config", "cfg", code=2)
        self.cli("presend-gate", "mail", code=1)

    def test_check_scope_and_dates(self):
        self.file("prompt-budget.json", '{"globs":[],"files":{"prompt":1}}')
        self.cli("prompt-budget", code=2)
        self.file("j", "jobs: {x: {path: report, max_age_hours: 1}}")
        future = time.time() + 3600
        os.utime(self.file("report", "valid"), (future, future))
        self.cli("proof-of-output", "j", code=1)
        self.file("d", "docs: [{name: d, owner: me, path: old, max_age_days: 1}]")
        self.file("old", "Last reviewed: 2020-01-01\n~~~\nLast reviewed: 2026-03-01\n~~~")
        self.cli("stale-docs", "d", "--today", "2026-03-01", code=1)

    def test_policy_gaps(self):
        self.file("jobs", "jobs: [{name: x, private_data: [a], outside_text: [b], can_send: [c], "
                          "guard: {how: approval, note: TODO}}]")
        self.cli("risk-audit", "jobs", code=1)
        for draft in ("password=demo", "Call 2025550123"):
            self.file("draft", draft)
            self.cli("support-safety-check", "draft", code=1)
        self.file("vendors", "tool,owner\nDemo,me\n")
        self.file("config", "register: vendors\nsources: {actions: [ci.yml]}")
        self.file("ci.yml", "a: secrets.DEMO_API_KEY\nb: secrets['OTHER_API_KEY']")
        self.cli("vendor-register-check", "config", code=1)
        self.file("a", "Acme is eligible.")
        self.file("b", "Acme is not eligible.")
        self.cli("writing-check", "compare", "a", "b", "--strict", code=1)

    def test_tools_share_timing_files(self):
        for key in ("text", "word"):
            self.file("words", json.dumps([{key: "one", "start": 0.2, "end": 0.7}]))
            self.file("cuts", '{"cuts":[{"start":0,"end":1}]}')
            self.cli("video-cut-rules", "cuts", "words")
            self.cli("jump-cut-audio", "check", "cuts", "words")

    def test_complete_suppressions_feed_intake(self):
        self.file("first", "email\nbo@company.example\n")
        self.file("second", "value\nblocked.example\n")
        self.cli("suppression-merge", "first", "second", "--out", "combined")
        self.file("leads", "email\nbo@company.example\nkim@blocked.example\nada@company.example\n")
        self.cli("lead-intake", "leads", "--optout", "combined")
        with (self.dir / "result/accepted.csv").open() as f:
            self.assertEqual(list(csv.reader(f)), [["email"], ["ada@company.example"]])

    def test_database_and_logs_default_outside_checkout(self):
        data = self.dir / "private"
        self.file("contacts.csv", "email,name\nana@shop.example,Ana\n")
        self.cli("pocket-crm", "import", "contacts.csv", XDG_DATA_HOME=str(data), POCKET_CRM_DB="")
        self.assertFalse((self.dir / "crm.db").exists())
        db, = data.rglob("crm.db")
        self.assertEqual(db.stat().st_mode & 0o777, 0o600)
        self.file("jobs", "jobs: [{name: demo, command: [echo, hello]}]")
        self.cli("night-runner", "run", "jobs", "--go", XDG_STATE_HOME=str(data))
        self.assertFalse((self.dir / ".night-runner").exists())
        self.assertEqual(len(list(data.rglob("runner.log"))), 1)

    def test_private_logs(self):
        self.file("jobs", "jobs: [{name: demo, command: [echo, hello]}]")
        self.cli("night-runner", "run", "jobs", "--go", "--state-dir", ".night-runner")
        self.assertEqual((self.dir / ".night-runner/runner.log").stat().st_mode & 0o777, 0o600)

    def test_redirect_never_leaves_origin_or_robots_scope(self):
        requests = []
        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                requests.append(self.path)
                if self.path == "/robots.txt":
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"User-agent: *\nDisallow: /private\n")
                else:
                    self.send_response(302)
                    self.send_header("Location", "/private" if self.path == "/local" else
                                     f"http://localhost:{self.server.server_port}/other")
                    self.end_headers()
        with http.server.HTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                for path in ("/", "/local"):
                    self.cli("site-check", f"http://127.0.0.1:{server.server_port}{path}", code=2, NO_PROXY="*")
            finally:
                server.shutdown()
                thread.join()
        self.assertEqual(requests, ["/robots.txt", "/", "/robots.txt", "/local"])

    def test_release_duplicate_evidence_and_policy(self):
        policy = "items: [{id: tests, what: Tests}]"
        sheet = "version: 1\ncommit: abcdef0\ndecided_by: reviewer\nitems:\n"
        fail = "  tests: {status: fail}\n"
        ok = "  tests: {status: pass, proof: log}\n"
        args = ["check", "policy", "sheet", "--commit", "abcdef0123456789"]
        self.file("policy", policy)
        for entries in (fail + ok, ok + fail, ok.replace("status:", "status: fail, status:")):
            with self.subTest(entries=entries):
                self.file("sheet", sheet + entries)
                self.cli("release-check", *args, code=2)
        self.file("sheet", sheet + ok)
        self.cli("release-check", *args)
        self.file("policy", policy + "\n" + policy)
        self.cli("release-check", *args, code=2)

    def test_optouts_malformed_or_removed(self):
        old = "value\nbo@shop.example\n"
        self.file("leads", "email\nbo@shop.example\n")
        for data in ('email,note\nana@shop.example,"never contact\nbo@shop.example,unsubscribe\n',
                     'email,note\nana@shop.example\n', 'email,Email\nana@shop.example,bo@shop.example\n',
                     'email,value\nana@shop.example,bo@shop.example\n', 'email\nana@shop.example\n'):
            with self.subTest(data=data):
                path = self.file("old", old)
                self.file("incoming", data)
                self.cli("suppression-merge", "incoming", "--out", "old", "--replace", code=2)
                self.assertEqual(path.read_text(), old)
                if "," in data:
                    self.cli("lead-intake", "leads", "--optout", "incoming", code=2)
                    self.assertFalse((self.dir / "result").exists())
        self.file("old", old)
        self.assertIn("0 accepted", self.cli("lead-intake", "leads", "--optout", "old"))
        self.cli("suppression-merge", "incoming", "--out", "old", "--replace", "--allow-removals")
        self.assertIn("ana@", path.read_text())

    def test_backup_truncation_quarantined_before_pruning(self):
        cfg = "root: src\ndest: backups\nkeep: 1\nfiles: [data.csv]\n"
        self.file("b", cfg)
        good = "id,name\n1,Anne\n2,Bo\n"
        self.file("src/data.csv", good)
        self.cli("backup-check", "run", "b")
        archive, = (self.dir / "backups").glob("*.tar.gz")
        for data, extra in [("", ""), ("id,name\n", ""), ("id,name\n1\n", ""),
                            ("id,name\n1,A\n", "min_rows: 2"), ("id,name\n1,A\n", "min_bytes: 20"),
                            ("id,name\n1,A\n", "max_shrink_percent: 10")]:
            with self.subTest(data=data, extra=extra):
                self.file("b", cfg + extra)
                self.file("src/data.csv", data)
                self.cli("backup-check", "run", "b", code=1)
                self.assertEqual(list(archive.parent.glob("*.tar.gz")), [archive])
        self.file("b", cfg)
        self.cli("backup-check", "restore", "b", "restored")
        self.assertEqual((self.dir / "restored/data.csv").read_text(), good)

    def test_reports_need_real_records(self):
        for ext, sep in (("csv", ","), ("tsv", "\t")):
            for body in (",,,", ",", "1", '1,"broken', "1,2\n3", "1,\0"):
                with self.subTest(body=body, ext=ext):
                    self.file("report." + ext, ("id,total\n" + body + "\n").replace(",", sep))
                    self.file("checks", f"jobs: {{report: {{path: report.{ext}, max_age_hours: 1}}}}")
                    self.cli("proof-of-output", "checks", code=1)
        self.file("checks", "jobs: {report: {path: report.csv, max_age_hours: 1, min_rows: 2, required_columns: [total]}}")
        for body, code in [("id,total\n1,2", 1), ("id,count\n1,2\n2,3", 1), ('id,total\n1,"2\n3"\n2,3', 0)]:
            self.file("report.csv", body)
            self.cli("proof-of-output", "checks", code=code)

    def test_nested_timeout_stops_worker_and_allows_retry(self):
        self.file("gate", "gates: {x: [{new_lines: orders}]}")
        self.file("orders", "1\n")
        cmd = [sys.executable, str(ROOT / "work-gate/work_gate.py"), "run", "gate", "x", "--",
               sys.executable, str(ROOT / "circuit-breaker/breaker.py"), "run", "--job", "x", "--",
               sys.executable, "-c", "import time, pathlib as p; p.Path('start').touch(); time.sleep(2.5); p.Path('late').touch()"]
        self.file("jobs", json.dumps({"jobs": [dict(name="x", timeout=1, command=cmd)]}))
        args = ("run", "jobs", "--go", "--state-dir", "state")
        self.assertIn("timed out", self.cli("night-runner", *args, code=1))
        self.assertTrue((self.dir / "start").exists())
        cmd[-1] = "open('retry', 'x').close()"
        self.file("jobs", json.dumps({"jobs": [dict(name="x", timeout=10, command=cmd)]}))
        self.cli("night-runner", *args)
        self.assertTrue((self.dir / "retry").exists())
        time.sleep(2.6)
        self.assertFalse((self.dir / "late").exists())

    def test_breaker_overlap_and_lock_after_death(self):
        cmd = [sys.executable, ROOT / "circuit-breaker/breaker.py", "run", "--job", "x", "--", sys.executable, "-c"]
        worker = ("import os, time\nparent = os.getppid()\nopen('started', 'w').close()\n"
                  "for _ in range(200):\n    if os.getppid() != parent: break\n    time.sleep(.05)")
        with subprocess.Popen(cmd + [worker], cwd=self.dir) as p:
            try:
                for _ in range(100):
                    if (self.dir / "started").exists():
                        break
                    time.sleep(.05)
                self.assertTrue((self.dir / "started").exists())
                held = subprocess.run(cmd + ["pass"], cwd=self.dir, capture_output=True, text=True, timeout=5)
                self.assertEqual(held.returncode, 75)
                self.assertIn("HOLD", held.stdout)
            finally:
                p.kill()
                p.wait()
        subprocess.run(cmd + ["pass"], cwd=self.dir, check=True, timeout=5)

    def test_demo_same_input_once(self):
        import demo
        demo.workflow(self.dir)
        self.assertEqual((self.dir / "orders.csv").read_text(), "101\n102\n103\n")
        self.assertEqual((self.dir / "attempts").read_text().splitlines(), ["missing", "repaired"])
        self.assertEqual((self.dir / "report.csv").read_text(), "orders\n3\n")
        log = (self.dir / "state/runner.log").read_text()
        self.assertIn("FAILED report", log)
        self.assertIn("SKIP report", log)
        self.assertEqual(json.loads((self.dir / ".breaker/report.json").read_text())["streak"], 0)

    def test_nested_timeout_configuration_refused_before_side_effect(self):
        cmd = [sys.executable, ROOT / "circuit-breaker/breaker.py", "run", "--job", "x",
               "--timeout", "1", "--", sys.executable, "-c", "open('unexpected', 'x').close()"]
        result = subprocess.run(cmd, cwd=self.dir, env={**os.environ, "AGENT_OPS_NIGHT_RUNNER": "1"},
                                capture_output=True, text=True, timeout=5)
        self.assertEqual(result.returncode, 2)
        self.assertIn("night-runner", result.stdout)
        self.assertFalse((self.dir / "unexpected").exists())
