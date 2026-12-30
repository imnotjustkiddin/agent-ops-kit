// Runs the kit the way a person does, from the command line.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), env = { ...process.env, TEAM_MODEL: "", ANTHROPIC_API_KEY: "", OPENAI_MODEL: "" };
function runner(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "crew-cli-")), out = path.join(base, "crew"); t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const args = a => [path.join(KIT, "run.mjs"), ...a, ...(a.includes("--out") ? [] : ["--out", out])], run = (a, more = {}) => { const r = spawnSync(process.execPath, args(a), { encoding: "utf8", cwd: os.tmpdir(), env: { ...env, ...more } }); return { code: r.status, text: r.stdout + r.stderr }; };
  return { base, out, run, start: a => new Promise(ok => { const p = spawn(process.execPath, args(a), { env }); let text = ""; p.stdout.on("data", d => text += d); p.stderr.on("data", d => text += d); p.on("close", code => ok({ code, text })); }) };
}
const tickets = out => fs.readdirSync(path.join(out, "tickets")).map(f => JSON.parse(fs.readFileSync(path.join(out, "tickets", f), "utf8")));

test("the demo runs from start to finish, twice, with the same ending", t => {
  const { out, run } = runner(t), a = run(["demo"]), b = run(["demo"]);
  assert.equal(a.code, 0, a.text); assert.equal(a.text, b.text); assert.match(a.text, /12 done, 2 closed, 14 tickets/); assert.equal(fs.readdirSync(path.join(out, "reports")).length, 6);
});

test("run, look, answer, run again", t => {
  const { out, run } = runner(t), a = run(["run"]); assert.equal(a.code, 0, a.text); assert.match(a.text, /Cards for Mara: 5, and 2 held back/);
  assert.match(run(["cards"]).text, /Cinnamon rolls go to \$26/); assert.match(run(["board"]).text, /T-245 {2}undone/); assert.match(run(["show", "T-242"]).text, /F3 says we don't deliver/); assert.equal(run(["cases"]).code, 0);
  assert.equal(run(["yes", "C-244", "--by", "Mara"]).code, 0); assert.match(run(["run"]).text, /saved, but not live/); assert.ok(fs.existsSync(path.join(out, "report.html"))); assert.equal(run(["alarm"]).code, 1);
});

test("a real process crash, then another run, ends where it would have", t => {
  const a = runner(t), b = runner(t); a.run(["run"]);
  for (const step of ["plan", "build", "review", "release"]) assert.equal(b.run(["run", "--now", "2026-12-07T08:00", "--crash-after", step]).code, 99);
  b.run(["run", "--now", "2026-12-07T08:00"]); const end = x => tickets(x.out).map(r => [r.id, r.status, r.calls, r.spent_usd.toFixed(6)]);
  assert.deepEqual(end(b), end(a));
});

test("three workers at once: every ticket is done once, by one of them", async t => {
  const one = runner(t), many = runner(t); one.run(["run"]);
  assert.equal(many.run(["run", "--ceiling", "0"]).code, 1); // Takes the tickets in, and has no money to do anything with them.
  const all = await Promise.all(["A", "B", "C"].map(w => many.start(["work", "--worker", w, "--now", "2026-12-07T08:00"]))); assert.ok(all.every(x => x.code === 0), all.map(x => x.text).join("\n"));
  await many.start(["work", "--now", "2026-12-07T08:00"]); // Whatever was skipped because a neighbor held it.
  const plain = x => tickets(x.out).filter(r => !r.brief || !r.brief.may_change[0].startsWith("noticeboard")).map(r => [r.id, r.status, r.calls, r.builds]); assert.deepEqual(plain(many), plain(one));
});

test("stopped at the ceiling, then allowed more", t => {
  const { run } = runner(t), a = run(["run", "--ceiling", "0.10"]); assert.equal(a.code, 1); assert.match(a.text, /ceiling is \$0\.10/); assert.equal(run(["run", "--ceiling", "1"]).code, 0);
});

test("broken input and wrong commands get a plain message", t => {
  const { base, run } = runner(t); fs.mkdirSync(path.join(base, "email")); fs.writeFileSync(path.join(base, "email/a.json"), "{ not json");
  for (const [args, want, more] of [[["dance"], /no command/], [["run", "--ceiling", "lots"], /number of dollars/], [["run", "--now", "noon"], /not a time/], [["show", "T-9"], /There is no "T-9"/], [["show", "../x"], /There is no/], [["yes"], /Which card/], [["yes", "C-1", "--by", "Mara"], /no card called/], [["run", "--crash-after", "lunch"], /takes plan/], [["run", "--tickets", "nowhere"], /Can't find the folder/], [["run", "--tickets", base], /not valid JSON/], [["run"], /ANTHROPIC_API_KEY/, { TEAM_MODEL: "anthropic" }], [["run"], /no provider called/, { TEAM_MODEL: "magic" }], [["demo"], /only works with the stand-in/, { TEAM_MODEL: "anthropic" }], [["demo", "--out", base], /didn't make/], [["run", "--worker", "../x"], /short name/]]) {
    const r = run(args, more); assert.equal(r.code, 2, `${args.join(" ")}: ${r.text}`); assert.match(r.text, want); assert.doesNotMatch(r.text, /\n\s+at /);
  }
});

test("half a ticket in a real file is named, and the others still get done", t => {
  const { base, run } = runner(t), dir = path.join(base, "in"); fs.cpSync(path.join(KIT, "data/tickets"), dir, { recursive: true }); fs.appendFileSync(path.join(dir, "staff-form.csv"), "form-99,2026-12-07T07:00,Owen,,\n");
  const r = run(["run", "--tickets", dir]); assert.equal(r.code, 1); assert.match(r.text, /ticket form-99\.title is empty/); assert.match(r.text, /T-242/);
});

test("connect-here refuses until it's filled in", async () => {
  await assert.rejects(async () => (await import("../src/sources/connect-here.mjs")).fetchTickets(), /isn't filled in yet/); await assert.rejects(async () => (await import("../src/places/connect-here.mjs")).open(), /isn't filled in yet/);
});
