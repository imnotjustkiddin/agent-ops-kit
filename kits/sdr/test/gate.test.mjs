// One gate, one list. A no can land at any moment, in any results folder, and nothing that reaches a person may get past it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { answer, heard, owed } from "../src/desk.mjs";
import { touches, approveTouches } from "../src/touches.mjs";
import { book } from "../src/booking.mjs";
import { missed, reminded, reminders } from "../src/meetings.mjs";
import { recap, sentRecap } from "../src/handoff.mjs";
import { door, doorDone } from "../src/door.mjs";
import { approvePosts, makePosts, syncPosts } from "../src/content.mjs";
import { deskRead, goesOut } from "../src/gate.mjs";
import { merge } from "../src/keep.mjs";
import { waitingCode } from "../src/yes.mjs";
import { syncStages } from "../src/stages.mjs";
import { trackOutput } from "../output-safety.mjs";
import { InputError } from "../src/files.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), INES = "ines.halloran@cedarworks.example", COLIN = "colin.marsh@northgate.example";
const NO = "Changed my mind. No more emails please.";
/** A copy of the kit with only the named replies and forms in it. */
function kit(t, keep = [], { all = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-g-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of all ? ["."] : ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  const put = (f, fn) => fs.writeFileSync(path.join(root, f), fn(fs.readFileSync(path.join(root, f), "utf8")));
  put("data/replies.jsonl", s => s.split("\n").filter(l => l && keep.includes(JSON.parse(l).id)).join("\n") + "\n"); put("data/inbound.csv", s => s.split("\n").filter((l, i) => !i || keep.includes(l.split(",")[0])).join("\n") + "\n");
  let n = 0; const k = { root, put, at: f => path.join(root, f), open: (date, out = "output") => P.open({ root, outDir: path.join(root, out), date, env: {} }), mail: (from, text, received, more = {}) => put("data/replies.jsonl", s => `${s}${JSON.stringify({ id: `N${++n}`, received, from, kind: "reply", text, ...more })}\n`) };
  return k;
}
const yes = (c, o = { all: true }) => P.approve(c, { by: "Sam", code: waitingCode(c), ...o });
async function sent(k) { const c = await k.open("2027-01-04T09:00"); await makePosts(c); for (const r of c.team.reps) await approvePosts(c, { by: r.name }); await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12")); for (const d of ["2027-01-12", "2027-01-13"]) { const c = await k.open(d); await syncPosts(c); await P.send(c); await touches(c); syncStages(c); } }
const desk = async (k, at) => { const c = await k.open(at); await syncPosts(c); await P.replies(c); syncStages(c); await owed(c); deskRead(c); return c; };
const booked = async k => { await sent(k); await answer(await desk(k, "2027-01-19T10:30"), { id: "E08", by: "Wren" }); await book(await desk(k, "2027-01-20T09:30"), { id: "E10", by: "Wren" }); };
const files = k => ["outbox", "outbox-replies"].flatMap(d => fs.existsSync(k.at(`output/${d}`)) ? fs.readdirSync(k.at(`output/${d}`)).map(f => `${d}/${f}`) : []).sort();
const rows = (k, f) => fs.existsSync(k.at(`output/${f}`)) ? JSON.parse(fs.readFileSync(k.at(`output/${f}`), "utf8")) : [];

/** Every way something can reach a person: how to get to the moment before, how to do it, and how to see that it went. */
const WAYS = {
  "a first note": { who: ["C01", INES], keep: [], ready: async k => { await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12T09:40"), { ids: ["C01"] }); }, at: "2027-01-12T11:00", go: c => P.send(c), went: k => files(k).some(f => /outbox\/.*C01/.test(f)) },
  "a follow-up": { who: ["C06", COLIN], keep: [], ready: sent, at: "2027-01-18T09:30", go: c => P.send(c), went: k => files(k).filter(f => /outbox\/.*C06/.test(f)).length > 1 },
  "an answer": { who: ["C01", INES], keep: ["E01"], ready: async k => { await sent(k); await desk(k, "2027-01-13T13:00"); }, at: "2027-01-13T15:00", go: c => answer(c, { id: "E01", by: "Wren" }), went: k => files(k).some(f => /answer\.E01/.test(f)) },
  "an answer in their own words": { who: ["C01", INES], keep: ["E01"], ready: async k => { await sent(k); await desk(k, "2027-01-13T13:00"); }, at: "2027-01-13T15:00", go: c => answer(c, { id: "E01", by: "Wren", text: "Hello Ines, here it is. Wren" }), went: k => files(k).some(f => /answer\.E01/.test(f)) },
  "a LinkedIn note": { who: ["C01", INES], keep: [], ready: async k => { await sent(k); await touches(await desk(k, "2027-01-14T09:00")); const c = await k.open("2027-01-14T09:10"); approveTouches(c, { by: "Sam", code: waitingCode(c) }); }, at: "2027-01-14T10:00", go: c => touches(c), went: k => rows(k, "linkedin-tasks.json").some(t => /C01\.li-invite/.test(t.key)) },
  "a calendar invite": { who: ["C06", COLIN], keep: ["E08", "E10"], ready: async k => { await sent(k); await answer(await desk(k, "2027-01-19T10:30"), { id: "E08", by: "Wren" }); await desk(k, "2027-01-20T09:30"); }, at: "2027-01-20T10:00", go: c => book(c, { id: "E10", by: "Wren" }), went: k => rows(k, "calendar.json").length > 0 },
  "a reminder to send": { who: ["C06", COLIN], keep: ["E08", "E10"], ready: booked, at: "2027-01-20T15:00", go: async (c, k) => { k.gave = await reminders(c); }, went: k => k.gave?.length > 0 },
  "a reminder marked as sent": { who: ["C06", COLIN], keep: ["E08", "E10"], ready: booked, at: "2027-01-20T15:00", go: c => reminded(c, { id: "C06", by: "Wren" }), went: k => Boolean(rows(k, "state.json").meetings.C06.reminded) },
  "a missed call note": { who: ["C06", COLIN], keep: ["E08", "E10"], ready: booked, at: "2027-01-21T15:10", go: async (c, k) => { k.gave = await missed(c, { id: "C06", by: "Wren" }); }, went: k => Boolean(k.gave?.draft) },
  "a recap": { who: ["C06", COLIN], keep: ["E08", "E10"], ready: async k => { await booked(k); recap(await k.open("2027-01-21T15:10"), "C06"); }, at: "2027-01-21T16:00", go: c => sentRecap(c, { id: "C06", by: "Wren" }), went: k => files(k).some(f => /recap\.C06/.test(f)) },
  "a front door answer": { who: [null, "bea@alderrow.example"], keep: ["D01"], ready: async k => { await sent(k); const c = await k.open("2027-01-14T10:30"); deskRead(c, (await door(c)).map(i => i.id)); }, at: "2027-01-14T11:10", go: c => doorDone(c, { id: "D01", by: "Luca" }), went: k => Boolean(rows(k, "state.json").door.D01) },
};
const LANDS = {
  "their own reply": (k, w, at) => k.mail(w[1], NO, at),
  "a colleague": (k, w, at) => k.mail(`boss@${w[1].split("@")[1]}`, "Nobody here wants these. Leave the whole team alone.", at),
  "a phone call written down in another folder": async (k, w, at) => { if (!w[0]) return k.mail(w[1], "stop", at); const c = await k.open(at, "spring"); await P.prepare(c); heard(c, { id: w[0], words: "No thanks, not for me.", by: "Luca" }); },
};
for (const [name, way] of Object.entries(WAYS)) test(`${name}: goes when nobody objects, and never after a no`, async t => {
  const fair = kit(t, way.keep); await way.ready(fair); const c = await fair.open(way.at), real = c.replies.fetch; let looks = 0; c.replies = { fetch: a => { looks++; return real(a); } };
  await way.go(c, fair); assert.ok(way.went(fair), "it goes when nobody has said no"); assert.ok(looks > 0, "the inbox was read");
  for (const [road, land] of Object.entries(LANDS)) for (const when of ["before the command", "before its last look"]) {
    const k = kit(t, way.keep); await way.ready(k); if (when === "before the command") await land(k, way.who, way.at);
    const c = await k.open(way.at), real = c.replies.fetch, last = name === "a LinkedIn note" ? 2 : looks; let n = 0; // LinkedIn looks again for each person, and Ines is the first.
    if (when !== "before the command") c.replies = { fetch: async a => { if (++n === last) await land(k, way.who, way.at); return real(a); } };
    try { await way.go(c, k); } catch (e) { assert.ok(e instanceof InputError, e.stack); }
    assert.ok(!way.went(k), `${road}, ${when}`);
  }
});

const SENDS = { send: [], answer: ["E01", "--by", "Wren"], desk: [], linkedin: [], book: ["E10", "--by", "Wren"], recap: ["C06", "--by", "Wren"], remind: ["C06", "--by", "Wren"], missed: ["C06", "--by", "Wren"], door: ["D01", "--by", "Luca"] };
const QUIET = { help: [], research: [], voice: [], posts: [], "approve-posts": ["--by", "Wren"], prepare: [], approve: ["--all", "--by", "Sam"], "check-fact": ["A01", "--by", "Sam"], "approve-line": ["why-event", "--by", "Sam"], "let-go": ["email replies", "--by", "Sam"], "to-read": [], read: ["E01", "--as", "unclear", "--about", "none"], heard: ["C05", "--words", "x", "--by", "Wren"], replies: [], teach: ["--ask", "a", "--answer", "b", "--keys", "c,d", "--by", "Sam"], move: ["C06", "Customer", "--proof", "x"], cases: ["tallow-street", "--ask", "x"], learn: [], adopt: ["L01", "--by", "Sam"], parts: [], mailboxes: [], health: [], reconcile: [], report: [], restart: ["--by", "Sam"], covers: ["E02", "--who", "only them", "--by", "Sam"], "not-same": ["C05", "--by", "Sam", "--why", "x"], reset: [], demo: [] };
test("every command is on this list, and none writes something outgoing except through the gate", async t => {
  const code = fs.readFileSync(path.join(KIT, "run.mjs"), "utf8"), body = code.slice(code.indexOf("const commands = {"), code.indexOf("if (v.help)")), names = [...body.matchAll(/^    (?:async )?"?([a-z-]+)"?(?:\(\)|: \(\))/gm)].map(m => m[1]);
  assert.deepEqual([...names].sort(), [...Object.keys(SENDS), ...Object.keys(QUIET)].sort(), "a new command has to be put on one of the two lists");
  const k = kit(t, ["E01", "E08", "E10", "D01"], { all: true });
  // This fixture mixes direct library writes and CLI calls. Start tracking
  // in an empty directory, before creating any of the fixture's records.
  const output = k.at("output");
  fs.mkdirSync(output, { recursive: true });
  const finish = trackOutput(output, rel => !rel.startsWith(".."));
  await booked(k); recap(await k.open("2027-01-21T15:10"), "C06"); await P.prepare(await k.open("2027-01-18"));
  finish();
  const out = () => JSON.stringify([files(k), rows(k, "linkedin-tasks.json"), rows(k, "calendar.json")]), run = (cmd, args, date) => spawnSync(process.execPath, [k.at("run.mjs"), cmd, ...args, "--date", date], { encoding: "utf8" }), was = out();
  for (const [cmd, args] of Object.entries(QUIET)) if (!["reset", "demo"].includes(cmd)) for (const d of ["2027-01-18", "2027-01-21T16:00"]) { const r = run(cmd, args, d); assert.notEqual(r.status, 3, `${cmd}: ${r.stderr}`); assert.equal(out(), was, `${cmd} wrote something outgoing`); }
  // With the inbox shut, a command that goes through the gate can't send. One that goes round it would.
  k.put("adapters/replies/sample.mjs", () => 'export default () => ({ async fetch() { throw new Error("no answer"); } });\n');
  for (const [cmd, args] of Object.entries(SENDS)) for (const d of ["2027-01-18", "2027-01-20T15:00", "2027-01-21T16:00"]) { run(cmd, args, d); assert.equal(out(), was, `${cmd} got past a shut inbox`); }
  const s = rows(k, "state.json"); assert.ok(!s.meetings.C06.reminded); assert.notEqual(s.recaps.C06.status, "sent by a person"); assert.ok(!s.door.D01);
});
test("nothing else in the code can reach a person", async t => {
  // Each line that sends sits inside goesOut or byHand. The three wrapped tools and the one copy refuse anywhere else.
  const src = fs.readdirSync(path.join(KIT, "src")), has = re => src.filter(f => re.test(fs.readFileSync(path.join(KIT, "src", f), "utf8").replace(/^\s*\/\/.*$/gm, ""))).sort();
  assert.deepEqual(has(/\bsender\.send\(/), ["desk.mjs", "pipeline.mjs"]); assert.deepEqual(has(/network\.task\(/), ["touches.mjs"]); assert.deepEqual(has(/calendar\.create\(/), ["booking.mjs"]); assert.deepEqual(has(/outbox/), ["gate.mjs", "pipeline.mjs"]); assert.deepEqual(has(/load\("sender"/), ["pipeline.mjs"]);
  const c = await kit(t).open("2027-01-12T10:00"), mail = { key: "x", to: INES, from: "a@b.example", subject: "", body: "" };
  for (const s of [await c.getSender(), await c.getReplySender()]) await assert.rejects(s.send(mail), /except through the gate/);
  await assert.rejects(c.network.task({ key: "x", to: "Ines Halloran", to_email: INES }), /except through the gate/); await assert.rejects(c.calendar.create({ key: "x", guest: INES }), /except through the gate/);
  const s = await c.getSender(); await assert.rejects(goesOut(c, { to: COLIN, name: "Colin Marsh" }, () => s.send(mail)), /except through the gate/, "open for Colin isn't open for Ines");
  assert.deepEqual((await goesOut(c, { to: INES, name: "Ines Halloran" }, () => s.send(mail))).result, { provider_id: "dry-x" });
});

test("a newer message waits for the desk. Once it's been read and it isn't a no, the older answer can go", async t => {
  const k = kit(t, ["E01"]); await sent(k); await desk(k, "2027-01-13T13:00"); k.mail(INES, "Yes please, and how big a room do you need?", "2027-01-13T14:00");
  await assert.rejects(answer(await k.open("2027-01-13T15:00"), { id: "E01", by: "Wren" }), /N1 .*nobody has read it on the desk/);
  await desk(k, "2027-01-13T15:10"); await answer(await k.open("2027-01-13T15:20"), { id: "E01", by: "Wren" }); assert.ok(files(k).some(f => /answer\.E01/.test(f)));
  const m = kit(t, ["E01"]); await sent(m); m.mail(INES, NO, "2027-01-13T14:00"); const c = await desk(m, "2027-01-13T15:00"), o = (await owed(c)).find(o => o.id === "E01"); assert.equal(o.draft, ""); assert.match(o.needs, /N1 might be a no.*Read that one first/, "the older draft is taken away, not only blocked");
  await answer(await m.open("2027-01-13T15:10"), { id: "N1", by: "Wren", verdictIs: "no" }); await assert.rejects(answer(await m.open("2027-01-13T15:20"), { id: "E01", by: "Wren", text: "Hello again" }), /Nothing is owed/); assert.equal(files(m).filter(f => /answer/.test(f)).length, 0);
});

test("one list for every results folder, with older lists brought in and the demo's kept apart", async t => {
  const k = kit(t, [], { all: true }), put = (f, s) => { fs.mkdirSync(path.dirname(k.at(f)), { recursive: true }); fs.writeFileSync(k.at(f), s); }, head = "type,value,name,company,reason,added_on\n", stage = async (id, out) => { const c = await k.open("2027-01-12", out); await P.prepare(c); return c.state.contacts[id].stage; };
  // Three folders from before there was one list. One has a list, one has only its record, and one heard a no that nobody read.
  put("old/autumn/no-list.csv", `${head}email,${INES},Ines Halloran,Cedar Works,Said no,2026-10-01\n`); put("winter/state.json", JSON.stringify({ suppression: [{ type: "email", value: COLIN, name: "Colin Marsh", company: "", reason: "Said no", added_on: "2026-12-01" }], events: {}, unmatched: {}, heard: [] }));
  put("phone/state.json", JSON.stringify({ suppression: [], events: {}, unmatched: {}, heard: [{ id: "H1", from: "omar.vance@marlowlibrary.example", name: "Omar Vance", received: "2027-01-10T10:00", kind: "reply", text: "He waved me off", heard_by: "Luca" }] }));
  put("practice/state.json", JSON.stringify({ practice: "x", suppression: [{ type: "email", value: "grace.munro@marlowcouncil.example", reason: "Said no", added_on: "2026-12-01" }] }));
  for (const out of ["output", "spring"]) { for (const id of ["C01", "C04", "C06"]) assert.notEqual(await stage(id, out), "ready", `${id} in ${out}`); assert.equal(await stage("C10", out), "ready", "the demo's people aren't real"); }
  const one = fs.readFileSync(k.at("do-not-contact/no-list.csv"), "utf8"); assert.match(one, /ines\.halloran/); assert.match(one, /colin\.marsh/); assert.equal((await k.open("2027-01-12", "spring")).state.suppression.length, 2, "a second run adds nothing twice");
  const run = (...a) => { const r = spawnSync(process.execPath, [k.at("run.mjs"), ...a], { encoding: "utf8" }); return r.stdout + r.stderr; };
  fs.rmSync(k.at("old"), { recursive: true }); fs.rmSync(k.at("winter"), { recursive: true }); run("reset"); run("reset", "--out", k.at("spring")); const kept = ["replies.jsonl", "inbound.csv"].map(f => [f, fs.readFileSync(k.at(`data/${f}`))]); for (const [f] of kept) fs.copyFileSync(path.join(KIT, "data", f), k.at(`data/${f}`)); assert.match(run("demo"), /Unrecognized or edited output/); assert.ok(fs.existsSync(k.at("output/state.json"))); assert.match(run("demo", "--out", k.at("demo-only")), /All records agree/); run("reset", "--out", k.at("demo-only")); for (const [f, was] of kept) fs.writeFileSync(k.at(`data/${f}`), was); assert.equal(fs.readFileSync(k.at("do-not-contact/no-list.csv"), "utf8"), one, "reset and the demo leave it alone");
  // A folder outside the kit uses the same list.
  const far = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-far-")); t.after(() => fs.rmSync(far, { recursive: true, force: true })); assert.match(run("prepare", "--out", far), /C01 .*stop .*Do not contact/);
  // Omar's words outlived their folder. A person can still say what they meant, from any folder.
  assert.match(run("prepare"), /Refusing to overwrite unrecognized or edited output/);
  assert.match(run("prepare", "--out", k.at("fresh")), /C04 .*(stop|hold) .*may have said no/);
  assert.match(run("answer", "H1", "--skip", "--by", "Sam", "--out", k.at("fresh")), /H1: skipped/);
  assert.match(run("prepare", "--out", far), /C04 .*ready/);
});
test("a reply settled in one campaign doesn't hold up the next one. A new or changed one still does", async t => {
  const HAL = "hal@nowhere.example", held = c => c.stopped || "", drop = k => k.put("data/contacts.csv", s => s.split("\n").filter(l => !l.startsWith("C01,")).join("\n"));
  const spring = async (k, out = "spring") => { await P.prepare(await k.open("2027-01-18", out)); const c = await k.open("2027-01-18", out); yes(c); return P.send(await k.open("2027-01-18T10:00", out)); };
  // Ines said no and we knew who she was. Then a new list without her.
  const k = kit(t); await sent(k); k.mail(INES, "No thanks, please take me off your list.", "2027-01-13T14:00"); await desk(k, "2027-01-13T15:00"); drop(k);
  const r = await spring(k); assert.equal(held(r), ""); assert.ok(r.sent.length); assert.ok((await k.open("2027-01-18", "spring")).state.suppression.some(x => x.value === INES), "she stays on the list"); assert.ok(!(await owed(await k.open("2027-01-18", "spring"))).some(o => o.id === "N1"));
  fs.rmSync(k.at("output"), { recursive: true }); assert.equal(held(await spring(k, "summer")), "", "it's remembered after a reset");
  const was = fs.readFileSync(k.at("data/replies.jsonl"), "utf8"); k.put("data/replies.jsonl", s => s.replace("your list.", "every list.")); assert.match(held(await spring(k, "changed")), /can't tell who they are/);
  k.put("data/replies.jsonl", () => was); k.mail(INES, "No thanks, please take me off your list.", "2027-01-14T09:00"); assert.match(held(await spring(k, "again")), /can't tell who they are/, "the same words in a new message");
  // Nobody knows Hal. He holds every folder until a person closes it, and then none.
  const h = kit(t); await sent(h); h.mail(HAL, "Stop writing to me", "2027-01-13T14:00"); await desk(h, "2027-01-13T15:00"); assert.match(held(await spring(h)), /can't tell who they are/);
  await answer(await h.open("2027-01-18T11:00"), { id: "N1", by: "Sam", verdictIs: "no" }); assert.equal(held(await P.send(await h.open("2027-01-18T12:00", "spring"))), ""); assert.ok((await h.open("2027-01-18", "spring")).state.suppression.some(x => x.value === HAL));
});
test("bringing lists together never loses a question that was opened again", () => {
  const row = type => ({ type, value: "a@b.example", name: "X1", company: "", reason: "r", added_on: "2027-01-01" }), ask = row("ask"), shut = row("settled");
  assert.deepEqual(merge([ask, shut], [ask, shut, ask]), [ask, shut, ask]); assert.deepEqual(merge([ask, shut, ask], [ask, shut]), [ask, shut, ask]); assert.deepEqual(merge([], [ask]), [ask]);
});
test("somebody covering the job for now is still in the job. Somebody who left isn't", async t => {
  const stage = async title => { const k = kit(t); k.put("data/contacts.csv", s => s.replace("Halloran,Office Manager", `Halloran,${title}`)); const c = await k.open("2027-01-12"); await P.prepare(c); return c.state.contacts.C01.stage; };
  for (const s of ["Interim Office Manager", "Acting Facilities Manager", "Sr. Facilities Manager", "Part-time Office Manager", "Office Manager II"]) assert.equal(await stage(s), "ready", s);
  for (const s of ["Former Office Manager", "Office Manager intern", "Office Manager (left 2025)", "Assistant to the Office Manager"]) assert.equal(await stage(s), "hold", s);
});
