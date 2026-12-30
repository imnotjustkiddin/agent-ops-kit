// Runs the kit the way a person does, from the command line, with good and broken folders.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const clean = { ...process.env, EVAL_JUDGE: "", EVAL_MODEL: "", ANTHROPIC_API_KEY: "", OPENAI_MODEL: "" };
function temp(t) { const d = fs.mkdtempSync(path.join(os.tmpdir(), "eval-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }
function runner(t) {
  const out = temp(t);
  const run = (args, env = {}) => { const r = spawnSync(process.execPath, [path.join(KIT, "run.mjs"), ...args, "--out", out], { encoding: "utf8", cwd: os.tmpdir(), env: { ...clean, ...env } }); return { code: r.status, text: r.stdout + r.stderr }; };
  return { out, run };
}
function copy(t, change = {}) { // A copy of the sample folder that a test may change.
  const d = temp(t);
  for (const f of ["cases", "versions", "ratings", "data", "prompts", "signed", "suite.json", "rubric.json"]) fs.cpSync(path.join(KIT, f), path.join(d, f), { recursive: true });
  const s = JSON.parse(fs.readFileSync(path.join(d, "suite.json"), "utf8")); change.suite?.(s); fs.writeFileSync(path.join(d, "suite.json"), JSON.stringify(s));
  return d;
}

test("version b scores higher than a and is still held back", t => {
  const { run } = runner(t), r = run(["compare", "a", "b"]);
  assert.equal(r.code, 1, r.text); assert.match(r.text, /a: 14 of 20/); assert.match(r.text, /b: 18 of 20/); assert.match(r.text, /Failed: Q09/); assert.match(r.text, /b DOES NOT PASS/);
});
test("version c passes on the day it went out, and both reports are written", t => {
  const { out, run } = runner(t), d = copy(t), first = p => { const f = path.join(d, p), s = fs.readFileSync(path.join(KIT, p), "utf8"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s.slice(0, s.indexOf("\n") + 1)); };
  fs.cpSync(path.join(KIT, "live"), path.join(d, "live"), { recursive: true }); first("live/log.csv"); first("live/confirmed.csv"); fs.writeFileSync(path.join(d, "signed/reads.csv"), fs.readFileSync(path.join(d, "signed/reads.csv"), "utf8").replace(/.*,L-M.*\n/g, "")); // Nothing had gone wrong yet.
  const r = run(["compare", "a", "c", "--kit", d]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /c PASSES/);
  for (const e of ["html", "md"]) assert.match(fs.readFileSync(path.join(out, `report-a-vs-c.${e}`), "utf8"), /c PASSES/);
});
test("the cases have no weak spots", t => assert.equal(runner(t).run(["cases"]).code, 0));

test("the stand-in judge disagrees with people, so it can't pass a version", t => {
  const { run } = runner(t), dir = copy(t, { suite: s => { s.judge.use_in_gate = true; } });
  const r = run(["compare", "a", "c", "--kit", dir], { EVAL_JUDGE: "stand-in" });
  assert.equal(r.code, 1); assert.match(r.text, /FAIL {2}The model judge agrees/);
  assert.match(run(["compare", "a", "c", "--kit", dir], { EVAL_JUDGE: "stand-in" }).text, / 0 calls/, "saved scores are reused");
  assert.equal(run(["compare", "a", "c", "--kit", dir]).code, 1, "a judge that is needed but switched off is a fail");
});

test("the rating sheet hides the version and matches ratings to answers", t => {
  const { out, run } = runner(t), dir = copy(t);
  run(["sheet", "a", "c", "--kit", dir]);
  const sheet = fs.readFileSync(path.join(out, "rating-sheet.csv"), "utf8");
  assert.match(sheet, /^row,question,answer,clear,kind,note\n/);
  for (const f of fs.readdirSync(path.join(dir, "ratings"))) fs.rmSync(path.join(dir, "ratings", f));
  assert.doesNotMatch(run(["compare", "a", "c", "--kit", dir]).text, /People:/);
  fs.writeFileSync(path.join(dir, "ratings/mo.csv"), sheet.replace(/,,,$/gm, ",3,4,"));
  assert.match(run(["compare", "a", "c", "--kit", dir]).text, /People: "kind".* 4\.00 before, 4\.00 now/);
});

test("broken folders get a plain message", t => {
  const { run } = runner(t), go = n => run(["compare", "a", "b", "--kit", path.join(KIT, "data-broken", n)]);
  for (const [n, want] of [["no-checks", /has no checks/], ["bad-regex", /can't use/], ["duplicate-case", /Q1 appears twice/], ["bad-rating", /from 1 to 4/]]) {
    const r = go(n); assert.equal(r.code, 2, r.text); assert.match(r.text, want); assert.doesNotMatch(r.text, /\n\s+at /);
  }
  const m = go("missing-answers"); assert.equal(m.code, 1); assert.match(m.text, /Failed: Q2/);
});
test("wrong commands are explained", t => {
  const { run } = runner(t);
  for (const [args, want] of [[["compare", "a", "z"], /no versions\/z\.csv\. You have: a, b, c/], [["compare", "a"], /Name two versions/], [["compare", "a", "a"], /two different/], [["score", "../a"], /not a version name/], [["guess"], /no command/], [["collect", "d"], /Set EVAL_MODEL/]]) {
    const r = run(args); assert.equal(r.code, 2, r.text); assert.match(r.text, want);
  }
});

// A fake model service on this computer, so collect and the judge are tested without a key or a bill.
async function service(t, reply) {
  let calls = 0;
  const s = http.createServer((q, r) => { let b = ""; q.on("data", d => b += d); q.on("end", () => { calls++; const x = reply(JSON.parse(b), calls); r.writeHead(x.status || 200, { "content-type": "application/json" }); r.end(JSON.stringify(x.body || { choices: [{ finish_reason: "stop", message: { content: x.text } }], usage: { prompt_tokens: 1000, completion_tokens: 100 } })); }); });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok)); t.after(() => { s.closeAllConnections(); s.close(); });
  return { env: { OPENAI_BASE_URL: `http://127.0.0.1:${s.address().port}/v1`, OPENAI_MODEL: "fake" }, calls: () => calls };
}
const live = (args, env) => new Promise(ok => { const p = spawn(process.execPath, [path.join(KIT, "run.mjs"), ...args], { env: { ...clean, ...env } }); let text = ""; p.stdout.on("data", d => text += d); p.stderr.on("data", d => text += d); p.on("close", code => ok({ code, text })); });

test("collect saves every answer, continues where it stopped, and obeys the ceiling", async t => {
  const dir = copy(t, { suite: s => { s.limits.cost_ceiling_usd = 0.05; Object.assign(s.providers["openai-compatible"], { usd_per_million_input: 4, usd_per_million_output: 20 }); } });
  const m = await service(t, () => ({ text: "Ask Mara." })), env = { ...m.env, EVAL_MODEL: "openai-compatible" };
  const one = await live(["collect", "c2", "--kit", dir], env);
  assert.match(one.text, /no such file|Can't find/i, "needs a prompt file"); assert.equal(one.code, 2);
  fs.copyFileSync(path.join(dir, "prompts/c.md"), path.join(dir, "prompts/c2.md"));
  const two = await live(["collect", "c2", "--kit", dir], env);
  assert.equal(two.code, 1, two.text); assert.match(two.text, /Stopped: The next call could cost/);
  const first = m.calls(); assert.ok(first > 0 && first * 0.006 <= 0.05, `${first} calls at $0.006`);
  for (let i = 0; i < 15 && (await live(["collect", "c2", "--kit", dir], env)).code !== 0; i++);
  assert.equal(m.calls(), 20, "no question is paid for twice");
  assert.equal((await live(["compare", "a", "c2", "--kit", dir], {})).code, 1);
});

test("a judge that replies with nonsense gives no score, not a good one", async t => {
  const dir = copy(t, { suite: s => { s.judge.use_in_gate = true; s.limits.attempts = 2; } }), m = await service(t, () => ({ text: "Looks great to me!" }));
  const r = await live(["compare", "a", "c", "--kit", dir], { ...m.env, EVAL_JUDGE: "openai-compatible" });
  assert.equal(r.code, 1, r.text); assert.match(r.text, /40 answers have no judge score/);
});
test("a refused key stops at once", async t => {
  const dir = copy(t), m = await service(t, () => ({ status: 401, body: { error: { message: "bad key" } } }));
  await live(["compare", "a", "c", "--kit", dir], { ...m.env, EVAL_JUDGE: "openai-compatible" });
  assert.equal(m.calls(), 1);
});
