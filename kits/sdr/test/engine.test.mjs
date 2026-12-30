// Every part has settings, a bar and a place in the system. These tests are how we know the map is whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { loadParts, grade, tune } from "../src/engine.mjs";
import { health, mailboxes } from "../src/mailbox.mjs";
import { door, doorDone, dueBy } from "../src/door.mjs";
import { missed, reminded, reminderDay, reminders } from "../src/meetings.mjs";
import { cost } from "../src/money.mjs";
import { judge, side, size, trials } from "../src/trial.mjs";
import { cards } from "../src/health.mjs";
import { answer } from "../src/desk.mjs";
import { book } from "../src/booking.mjs";
import { syncStages } from "../src/stages.mjs";
import { readJson } from "../src/files.mjs";
import { waitingCode } from "../src/yes.mjs";

const yes = (c, o) => P.approve(c, { by: "Sam", code: waitingCode(c), ...o });
const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
function kit(t, change = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-e-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  for (const [file, fn] of Object.entries(change)) { const at = path.join(root, file), raw = fs.readFileSync(at, "utf8"); fs.writeFileSync(at, file.endsWith(".json") ? JSON.stringify(fn(JSON.parse(raw))) : fn(raw)); }
  return { root, open: (date, override) => P.open({ root, outDir: path.join(root, "output"), date, env: {}, override }) };
}
async function sent(k) {
  await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12"), { all: true });
  for (const d of ["2027-01-12", "2027-01-13"]) { const c = await k.open(d); await P.send(c); syncStages(c); }
}
async function booked(k) {
  await sent(k); let c;
  for (const d of ["2027-01-18", "2027-01-19T10:30"]) { c = await k.open(d); await P.replies(c); await P.send(c); syncStages(c); }
  await answer(c, { id: "E08", by: "Wren" });
  c = await k.open("2027-01-20T09:30"); await P.replies(c); syncStages(c); await book(c, { id: "E10", by: "Wren" }); return c;
}

test("no file in the kit is without a part, and no part names a file that isn't there", async t => {
  const map = readJson(path.join(KIT, "config/parts.json")), owned = new Set([...map.parts.flatMap(p => p.files), ...Object.keys(map.shared_files)]), real = fs.readdirSync(path.join(KIT, "src"));
  assert.deepEqual(real.filter(f => !owned.has(f)), []); assert.deepEqual([...owned].filter(f => !real.includes(f)), []);
});
test("every part can be reached from research, and research from every part", async t => {
  const parts = loadParts(await kit(t).open()), next = Object.fromEntries(parts.map(p => [p.id, p.feeds]));
  const reach = from => { const seen = new Set([from]), q = [from]; while (q.length) for (const n of next[q.pop()]) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; };
  const starts = new Set(["research", "study", "find", "money"]); // Things that begin outside the system.
  const fed = new Set(parts.flatMap(p => p.feeds));
  assert.deepEqual(parts.map(p => p.id).filter(id => !fed.has(id) && !starts.has(id)), []);
  for (const p of parts) assert.ok(reach(p.id).has("research"), `${p.id} never gets back to research`);
});
test("a part with nothing to change, no bar or a setting that moved is refused", async t => {
  for (const [fn, want] of [[p => { p.variables = []; }, /nothing you can change/], [p => { delete p.bar.at_least; }, /no test for A\+/], [p => { p.feeds = ["nowhere"]; }, /doesn't exist/], [p => { p.variables[0].at = "reps.json > gone"; }, /isn't there/], [p => { p.variables[0].at = "market-notes.csv > gone"; }, /isn't there/]]) {
    const c = await kit(t, { "config/parts.json": d => { fn(d.parts[0]); return d; } }).open(); assert.throws(() => loadParts(c), want);
  }
});
test("a small number says too early, however good it looks", () => {
  const bar = { kind: "rate", at_least: .5, need: 20 };
  assert.equal(grade(bar, 19, 19), "too early"); assert.equal(grade(bar, 10, 20), "A+"); assert.equal(grade(bar, 9, 20), "not yet"); assert.equal(grade(bar, 0, 0), "no record");
  assert.equal(grade({ kind: "guard", at_most: 0, need: 1 }, 0, 0, null), "no record"); assert.equal(grade({ kind: "guard", at_most: 0, need: 1 }, 0, 0, 1), "not yet");
});
test("the engine picks the part furthest from its bar, and changes one thing", async t => {
  const k = kit(t); await sent(k); const r = await tune(await k.open("2027-01-14"));
  assert.equal(r.weakest, "write"); assert.ok(r.rows.find(x => x.id === "write").might > r.calls); assert.match(r.change.how, /don't run one/);
  const slow = kit(t, { "data/season-parts.csv": s => s.replace("write,9,340", "write,20,340") }); await sent(slow);
  const s = await tune(await slow.open("2027-01-14")); assert.equal(s.weakest, "desk"); assert.match(s.change.how, /needs no test/);
});
test("a safety problem comes before anything that would win more calls", async t => {
  const k = kit(t); await sent(k); const c = await k.open("2027-01-14"); c.state.verdicts.push({ lane: "email replies", item: "x", verdict: "unsafe", at: c.now, why: "" });
  const r = await tune(c); assert.equal(r.weakest, "ladder"); assert.ok(r.failing.includes("write"));
});
test("impossible totals are refused", async t => {
  const c = await kit(t, { "data/season-parts.csv": s => s.replace("write,9,340", "write,400,340") }).open(); await assert.rejects(tune(c), /no more good than total/);
});

test("a mailbox starts small, and stops for bounces, spam reports or a missing record", () => {
  const rules = readJson(path.join(KIT, "config/mailboxes.json")), box = { rep: "x", first_used: "2026-01-01", spf: true, dkim: true, dmarc: true, sent: 1000, bounced: 0, spam: 0 }, at = (m, now = "2027-01-12") => health({ ...box, ...m }, rules, now);
  assert.equal(at({}).allow, 10); assert.equal(at({ first_used: "2027-01-11" }).allow, 2); assert.equal(at({ first_used: "2026-12-29" }).allow, 5);
  assert.match(at({ dmarc: false }).why, /DMARC/); assert.match(at({ bounced: 21 }).why, /bounced/); assert.match(at({ spam: 1 }).why, /spam/); assert.equal(at({ first_used: "2028-01-01" }).ok, false);
  assert.ok(at({ sent: 10, bounced: 1 }).ok, "one bounce in ten is too few to judge");
});
test("a stopped mailbox sends nothing, and its messages don't move to another one", async t => {
  const k = kit(t, { "data/mailboxes.json": d => { d.mailboxes[0].dkim = false; return d; } }); await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12"), { all: true });
  const c = await k.open("2027-01-12"), r = await P.send(c); assert.ok(r.waiting.some(w => /Wren's mailbox is stopped/.test(w.why))); assert.ok(Object.keys(c.state.sends).every(key => c.state.drafts[key].rep !== "wren"));
  assert.ok((await cards(c)).show.some(x => x.title === "Wren's mailbox is stopped"));
});
test("the mailbox limit holds when send is run twice", async t => {
  const k = kit(t, { "config/mailboxes.json": d => ({ ...d, ramp: [{ after_days: 0, a_day: 1 }] }) }); await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12"), { all: true });
  for (const time of ["09:30", "12:00"]) await P.send(await k.open(`2027-01-12T${time}`));
  const c = await k.open("2027-01-12T13:00"), by = {}; for (const key of Object.keys(c.state.sends)) by[c.state.drafts[key].rep] = (by[c.state.drafts[key].rep] || 0) + 1;
  assert.ok(Object.values(by).every(n => n === 1)); assert.equal(Object.keys(mailboxes(c)).length, 3);
});

test("an hour means an open hour", () => {
  const desk = { open: "09:00", close: "17:00", answer_inbound_within_hours: 1 };
  assert.equal(dueBy("2027-01-14T10:20", desk), "2027-01-14T11:20"); assert.equal(dueBy("2027-01-14T16:30", desk), "2027-01-15T09:30"); assert.equal(dueBy("2027-01-15T23:00", desk), "2027-01-18T10:00"); assert.equal(dueBy("2027-01-14T03:00", desk), "2027-01-14T10:00");
});
test("two forms from one person are one job, and price goes to a person", async t => {
  const k = kit(t); await sent(k); const c = await k.open("2027-01-14T11:10"), items = await door(c), by = id => items.find(i => i.id === id);
  assert.equal(items.length, 3); assert.deepEqual(by("D01").also, ["D02"]); assert.match(by("D01").draft, /You don't need to buy anything/); assert.doesNotMatch(by("D01").draft, /\{\{/);
  assert.equal(by("D03").draft, ""); assert.match(by("D03").needs, /price.*Thank Ines Halloran/); assert.equal(by("D04").owner, "Sam");
  assert.equal((await doorDone(c, { id: "D02", by: "Luca" })).late, false); assert.ok((await door(await k.open("2027-01-14T12:00"))).find(i => i.id === "D03").late);
});
test("an introduction from somebody we can't find isn't used", async t => {
  const c = await kit(t).open("2027-01-14T11:10"); assert.match((await door(c)).find(i => i.id === "D03").needs, /Ask before you use the name/);
});
test("somebody who writes first gets no more cold email", async t => {
  const k = kit(t, { "data/inbound.csv": s => `${s}D09,2027-01-14T10:00,Colin Marsh,colin.marsh@northgate.example,Northgate,insurance,US,form,,How big a room do we need?\n` }); await sent(k);
  await door(await k.open("2027-01-14T11:10")); const c = await k.open("2027-01-18"), r = await P.send(c);
  assert.ok(!r.sent.some(s => s.to === "colin.marsh@northgate.example")); assert.ok(r.waiting.some(w => w.why === "Wrote to us first"));
});

test("a reminder goes the working day before, once, and not straight after booking", async t => {
  assert.equal(reminderDay("2027-01-18T10:00"), "2027-01-15");
  const k = kit(t); assert.equal((await reminders(await booked(k))).length, 0);
  let c = await k.open("2027-01-20T15:00"); assert.match((await reminders(c))[0].draft, /Thursday at 14:00/); await reminded(c, { id: "C06", by: "Wren" }); assert.equal((await reminders(await k.open("2027-01-20T16:00"))).length, 0);
});
test("a missed call gets one kind note, and a second one ends it", async t => {
  const k = kit(t); await booked(k);
  await assert.rejects(async () => missed(await k.open("2027-01-20T16:00"), { id: "C06", by: "Wren" }), /hasn't happened yet/);
  let c = await k.open("2027-01-21T15:00"), r = await missed(c, { id: "C06", by: "Wren" }); assert.equal(r.stop, false); assert.match(r.draft, /We missed each other/); assert.equal((await missed(c, { id: "C06", by: "Wren" })).count, 1, "saying it twice is still one missed call");
  await book(c, { id: "E10", by: "Wren", start: "2027-01-25T10:00" }); r = await missed(await k.open("2027-01-25T11:00"), { id: "C06", by: "Wren" }); assert.equal(r.stop, true); assert.equal(r.draft, "");
});

test("people's hours are part of the cost", () => {
  const rows = [{ item: "tool", kind: "money", amount: "100" }, { item: "reading", kind: "hours", amount: "4" }], rules = { an_hour_costs: 25, a_customer_is_worth: 400 };
  assert.deepEqual(cost(rows, rules, { calls: 4, customers: 1 }), { money: 100, hours: 4, total: 200, a_call: 50, a_customer: 200, share: .5 }); assert.equal(cost(rows, rules, { calls: 0, customers: 0 }).a_call, null);
  assert.throws(() => cost([{ item: "x", kind: "hours", amount: "" }], rules, { calls: 1, customers: 1 }), /needs money or hours/);
});
test("a trial has no winner before its finish line, and close results stay close", async t => {
  const T = (o = {}) => ({ id: "T", a: "old", b: "new", planned_each: "1000", good_a: "50", total_a: "1000", good_b: "80", total_b: "1000", ...o });
  assert.equal(judge(T()).winner, "B"); assert.equal(judge(T({ good_b: "55" })).winner, null); assert.equal(judge(T({ total_b: "999" })).done, false); assert.match(judge(T({ total_a: "60", total_b: "60", good_a: "3", good_b: "6" }), 340).says, /about 6 seasons.*Stop it/);
  assert.equal(size(.02, .04), 1164); assert.throws(() => size(.04, .02), /better/);
  const sides = Array.from({ length: 2000 }, (_, i) => side("T1", `C${i}`)); assert.equal(side("T1", "C1"), sides[1]); assert.ok(Math.abs(sides.filter(s => s === "A").length - 1000) < 100);
  const bad = async s => { const c = await kit(t, { "data/trials.csv": r => r + s }).open(); trials(c, loadParts(c)); };
  await assert.rejects(bad("T3,write,Opening line,x,y,100,1,10,1,10\n"), /two open tests/); await assert.rejects(bad("T3,mailbox,Spam reports that stop it,x,y,100,1,10,1,10\n"), /is fixed/); await assert.rejects(bad("T3,write,The weather,x,y,100,1,10,1,10\n"), /isn't a variable/);
});
