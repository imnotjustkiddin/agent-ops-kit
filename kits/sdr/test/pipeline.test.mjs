import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { waitingCode } from "../src/yes.mjs";

const yes = (c, o) => P.approve(c, { by: "Sam", code: waitingCode(c), ...o });
const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const NAME = { by: "Sam" };

// Each test gets its own copy, so it can change settings without touching yours.
function kit(t, change = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  for (const [file, fn] of Object.entries(change)) {
    const at = path.join(root, file), raw = fs.readFileSync(at, "utf8");
    fs.writeFileSync(at, file.endsWith(".json") ? JSON.stringify(fn(JSON.parse(raw))) : fn(raw));
  }
  const open = (date, more = {}) => P.open({ root, outDir: path.join(root, "output"), date, env: {}, ...more });
  const outbox = () => { const d = path.join(root, "output/outbox"); return fs.existsSync(d) ? fs.readdirSync(d) : []; };
  return { root, open, outbox };
}
async function firstDay(k) {
  await P.prepare(await k.open("2027-01-12"));
  yes(await k.open("2027-01-12"), { all: true });
  return P.send(await k.open("2027-01-12"));
}
const stageOf = async (k, id) => (await k.open("2027-01-12")).state.contacts[id];

test("prepare gives every contact a result and a reason", async t => {
  const k = kit(t), r = await P.prepare(await k.open());
  assert.equal(r.contacts.length, 18);
  assert.deepEqual(r.contacts.filter(c => c.stage === "ready").map(c => c.id).sort(), ["C01", "C03", "C04", "C05", "C06", "C07", "C09", "C10"]);
  assert.ok(r.contacts.every(c => c.reason));
});

test("nothing goes to the outbox before a person approves", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  const r = await P.send(await k.open());
  assert.equal(r.sent.length, 0);
  assert.equal(k.outbox().length, 0);
});

test("approval needs a name, and unknown contacts are refused", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  const ctx = await k.open();
  assert.throws(() => P.approve(ctx, { all: true }), /Say who/);
  assert.throws(() => P.approve(ctx, { ids: ["C99"], ...NAME }), /No waiting draft/);
});

test("changing the text cancels the approval", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { all: true });
  fs.appendFileSync(path.join(k.root, "config/templates/first.txt"), "\nP.S. We bring cake.\n");
  await P.prepare(await k.open());
  assert.equal((await P.send(await k.open())).sent.length, 0);
});

test("text edited directly in the state file does not go out", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { all: true });
  const f = path.join(k.root, "output/state.json");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("one-page plan?", "free bike?"));
  assert.equal((await P.send(await k.open())).sent.length, 0);
});

test("the daily limit holds, even when send is run twice", async t => {
  const k = kit(t);
  assert.equal((await firstDay(k)).sent.length, 5);
  assert.equal((await P.send(await k.open("2027-01-12"))).sent.length, 0);
  assert.equal(k.outbox().length, 5);
  assert.equal((await P.send(await k.open("2027-01-13"))).sent.length, 3);
  assert.equal(k.outbox().length, 8);
});

test("no sending at the weekend or after hours", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { all: true });
  assert.equal((await P.send(await k.open("2027-01-16"))).sent.length, 0);
  assert.equal((await P.send(await k.open("2027-01-12T16:30"))).sent.length, 0);
  assert.equal((await P.send(await k.open("2027-01-12T15:45"))).sent.length, 2, "only the slots before 16:00");
});

test("a STOP file stops everything", async t => {
  const k = kit(t);
  fs.writeFileSync(path.join(k.root, "STOP"), "");
  const r = await firstDay(k);
  assert.match(r.stopped, /STOP/);
  assert.equal(k.outbox().length, 0);
});

test("someone added to the do-not-contact list after approval is not written to", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { all: true });
  fs.appendFileSync(path.join(k.root, "data/suppression.csv"), "email,INES.Halloran@cedarworks.example,Phoned to opt out,2027-01-12\n");
  await P.send(await k.open());
  assert.ok(!k.outbox().some(f => f.includes("C01")));
});

test("replies stop the follow-up, and only silent people get one", async t => {
  const k = kit(t);
  await firstDay(k);
  await P.send(await k.open("2027-01-13"));
  const r = await P.replies(await k.open("2027-01-15T12:00"));
  assert.equal(r.handled.length, 7);
  assert.equal(r.repeated, 1);
  assert.deepEqual((await P.send(await k.open("2027-01-18"))).sent.map(s => s.key.split(".")[1]).sort(), ["C06", "C10"]);
  assert.equal((await P.replies(await k.open("2027-01-18"))).handled.length, 0, "the same replies are not handled again");
  const rec = await P.reconcile(await k.open("2027-01-18"));
  assert.deepEqual(rec.problems, []);
});

test("an out-of-office reply delays the follow-up", async t => {
  const k = kit(t);
  await firstDay(k); await P.send(await k.open("2027-01-13")); await P.replies(await k.open("2027-01-15"));
  assert.ok(!(await P.send(await k.open("2027-01-20"))).sent.some(s => s.key.includes("C05")));
  assert.ok((await P.send(await k.open("2027-01-21"))).sent.some(s => s.key.includes("C05")));
});

test("running prepare again after an opt-out does not bring in that person or a colleague", async t => {
  const k = kit(t, { "data/replies.jsonl": () => '{"id":"X1","received":"2027-01-13T09:00","from":"colin.marsh@northgate.example","kind":"reply","text":"stop"}\n' });
  await firstDay(k);
  await P.replies(await k.open("2027-01-14"));
  await P.prepare(await k.open("2027-01-14"));
  assert.equal((await stageOf(k, "C06")).stage, "replied");
  assert.notEqual((await stageOf(k, "C18")).stage, "ready");
});

test("a crash after the send is settled by asking, not by sending again", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { all: true });
  const real = (await import("../adapters/sender/dry-run.mjs")).default(await k.open());
  let calls = 0;
  const crashing = { ...real, async send(m) { calls++; await real.send(m); throw new Error("connection lost"); } };
  const r = await P.send(await k.open(undefined, { override: { sender: crashing } }));
  assert.match(r.stopped, /failed/);
  assert.equal(calls, 1, "the run stops at the first failure");
  await P.send(await k.open());
  const state = (await k.open()).state;
  assert.equal(Object.values(state.sends).filter(s => s.contact_id === "C01").length, 1);
  assert.equal(k.outbox().length, 5);
  assert.deepEqual((await P.reconcile(await k.open())).problems, []);
});

test("when the sender can't say what happened, nobody is written to twice", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  yes(await k.open(), { ids: ["C01"] });
  let calls = 0;
  const vague = { async send() { calls++; throw new Error("timeout"); }, async lookup() { return { status: "unknown" }; }, async list() { return []; } };
  const go = async () => P.send(await k.open(undefined, { override: { sender: vague } }));
  await go(); await go(); await go();
  assert.equal(calls, 1);
  assert.match((await P.reconcile(await k.open(undefined, { override: { sender: vague } }))).problems.join(), /Check by hand/);
});

test("a spam complaint pauses the campaign until a named person restarts it", async t => {
  const k = kit(t, { "data/replies.jsonl": () => '{"id":"X1","received":"2027-01-12T12:00","from":"colin.marsh@northgate.example","kind":"complaint","text":""}\n' });
  await firstDay(k);
  assert.ok((await P.replies(await k.open("2027-01-13"))).paused);
  assert.match((await P.send(await k.open("2027-01-13"))).stopped, /paused/);
  const ctx = await k.open("2027-01-13");
  assert.throws(() => P.unpause(ctx), /Say who/);
  P.unpause(ctx, "Sam");
  assert.equal((await P.send(await k.open("2027-01-13"))).stopped, null);
});

test("what a person typed in the CRM is kept", async t => {
  const k = kit(t);
  await P.prepare(await k.open());
  const crm = JSON.parse(fs.readFileSync(path.join(k.root, "output/crm.json"), "utf8")).records;
  const grace = crm.filter(r => r.email === "grace.munro@marlowcouncil.example");
  assert.equal(grace.length, 1);
  assert.match(grace[0].notes, /summer fair/);
  assert.equal(grace[0].status, "past contact");
});

test("someone who becomes a customer gets no follow-up, even with an approval waiting", async t => {
  const k = kit(t, { "data/replies.jsonl": () => "" });
  await firstDay(k);
  const file = path.join(k.root, "output/crm.json"), crm = JSON.parse(fs.readFileSync(file, "utf8"));
  const [first] = Object.values((await k.open("2027-01-12")).state.sends);
  crm.records.find(r => r.email === first.to).status = "customer";
  fs.writeFileSync(file, JSON.stringify(crm));
  const later = await P.send(await k.open("2027-01-19"));
  assert.ok(!later.sent.some(s => s.to === first.to));
  assert.match(later.waiting.find(w => w.contact_id === first.contact_id).why, /Now in the CRM as "customer"/);
  assert.ok(later.sent.some(s => s.step !== "first"));
});

test("reconcile notices a missing file and an extra one", async t => {
  const k = kit(t);
  await firstDay(k);
  const box = path.join(k.root, "output/outbox"), [one] = fs.readdirSync(box);
  fs.renameSync(path.join(box, one), path.join(box, "stray.txt"));
  const { problems } = await P.reconcile(await k.open());
  assert.equal(problems.length, 2);
});

test("a reply id that comes back with different words is refused", async t => {
  const line = (id, text) => JSON.stringify({ id, received: "2027-01-12T12:00", from: "colin.marsh@northgate.example", kind: "reply", text });
  const k = kit(t, { "data/replies.jsonl": () => [line("X1", "yes"), line("X1", "stop")].join("\n") });
  await firstDay(k);
  await assert.rejects(async () => P.replies(await k.open("2027-01-13")), /different contents/);
});
