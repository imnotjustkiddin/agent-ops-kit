// Runs the kit the way a person does, from the command line, with good and broken files.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
function runner(t) {
  // A copy of the kit each time, because the do-not-contact list belongs to the kit folder and not to --out.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-kit-")), out = path.join(root, "results"); fs.cpSync(KIT, root, { recursive: true }); fs.mkdirSync(out);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const run = (...args) => { const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), ...args, "--out", out], { encoding: "utf8", cwd: os.tmpdir() }); return { code: r.status, text: r.stdout + r.stderr }; };
  return { root, out, run };
}

test("the demo works from any folder and writes eleven messages", t => {
  const { out, run } = runner(t), r = run("demo");
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /All records agree/);
  const box = fs.readdirSync(path.join(out, "outbox"));
  assert.equal(box.length, 11);
  for (const f of ["index", "board", "desk", "ladder", "journey", "cases", "learned", "prep-C06", "recap-C06"]) { const h = fs.readFileSync(path.join(out, `${f}.html`), "utf8"); assert.doesNotMatch(h, /<script|<link|src=|@import|undefined|\bNaN\b|\{\{/, f); assert.match(h, /prefers-color-scheme:dark/); }
  for (const f of box) assert.match(fs.readFileSync(path.join(out, "outbox", f), "utf8"), /^DRY RUN\. This message was not sent\./);
  assert.ok(!fs.existsSync(path.join(out, "run.lock")));
});

test("each broken file gives a plain message and stops", t => {
  const { run } = runner(t);
  for (const [folder, want] of [["missing-column", /missing the column: domain/], ["duplicate-id", /C01 appears twice/], ["broken-quote", /never closed/]]) {
    const r = run("prepare", "--data", path.join(KIT, "data-broken", folder));
    assert.equal(r.code, 2); assert.match(r.text, want); assert.doesNotMatch(r.text, /\n\s+at /);
  }
  const r = run("replies", "--data", path.join(KIT, "data-broken/bad-reply-line"));
  assert.equal(r.code, 2); assert.match(r.text, /line 2 is not valid JSON/);
  const p = run("posts", "--data", path.join(KIT, "data-broken/post-without-author"));
  assert.equal(p.code, 2); assert.match(p.text, /no url, author or date/);
  const l = run("learn", "--data", path.join(KIT, "data-broken/season-in-words"));
  assert.equal(l.code, 2); assert.match(l.text, /must be whole numbers/);
});

test("unsafe names are held, and the good row beside them still works", t => {
  const r = runner(t).run("prepare", "--data", path.join(KIT, "data-broken/formula-in-name"));
  assert.equal(r.code, 0); assert.match(r.text, /1 people ready, 2 held/);
});

test("wrong commands, dates and flags are explained", t => {
  const { run } = runner(t);
  assert.match(run("launch").text, /no command called "launch"/);
  assert.match(run("prepare", "--date", "soon").text, /not a date/);
  assert.match(run("prepare", "--sned").text, /Stopped/);
  const live = run("send", "--i-approve-live-sending");
  assert.equal(live.code, 2); assert.match(live.text, /Nothing was sent/);
});

test("a second run at the same time is refused, and a dead one is cleaned up", t => {
  const { out, run } = runner(t);
  fs.writeFileSync(path.join(out, "run.lock"), String(process.pid));
  assert.match(run("prepare").text, /Another run is in progress/);
  fs.writeFileSync(path.join(out, "run.lock"), "99999999");
  assert.equal(run("prepare").code, 0);
});

test("reset leaves files it didn't make alone", t => {
  const { out, run } = runner(t);
  fs.writeFileSync(path.join(out, "holiday-photo.jpg"), "x");
  run("prepare"); run("reset");
  assert.ok(fs.existsSync(path.join(out, "holiday-photo.jpg")));
  assert.ok(!fs.existsSync(path.join(out, "state.json")));
});

test("the demo gives the same result twice, and reset clears every file it made", t => {
  const { out, run } = runner(t), one = run("demo").text, two = run("demo").text;
  assert.equal(one, two);
  run("reset");
  const left = fs.readdirSync(out, { recursive: true }).filter(f => fs.statSync(path.join(out, f)).isFile());
  assert.deepEqual(left, []);
});

test("a person can work the desk from the command line", t => {
  const { run, out } = runner(t), at = d => ["--date", d];
  run("prepare", ...at("2027-01-12")); const code = /goes with this code: (\w{4})/.exec(fs.readFileSync(path.join(out, "review.md"), "utf8"))[1]; run("approve", "--all", "--by", "Sam", "--code", code, ...at("2027-01-12")); run("send", ...at("2027-01-12"));
  assert.match(run("desk", ...at("2027-01-12")).text, /Nothing new and nothing owed/);
  assert.match(run("desk", ...at("2027-01-14")).text, /E01 .*Ines Halloran/);
  assert.match(run("answer", "E01", ...at("2027-01-14")).text, /Say who is answering/);
  assert.match(run("answer", "E01", "--by", "Wren", ...at("2027-01-14")).text, /E01: same/);
  assert.match(run("answer", "E01", "--by", "Wren", ...at("2027-01-14")).text, /already answered/);
  assert.match(run("move", "C01", "Customer", "--proof", "LOOP-9999", ...at("2027-01-14")).text, /next stage is "Booked"/);
});
