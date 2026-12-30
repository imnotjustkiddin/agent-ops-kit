// The parts around the pipeline: research, posts, LinkedIn, the desk, the ladder, booking, the call, past cases and learning.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { compileProfile, NOTE_COLUMNS } from "../src/research.mjs";
import { study } from "../src/study.mjs";
import { makePosts, approvePosts, syncPosts, credible, overlap } from "../src/content.mjs";
import { checkBar, grade, misses } from "../src/bar.mjs";
import { compare, learnRules, applyVoice, known, profileVoice } from "../src/voice.mjs";
import { touches, approveTouches } from "../src/touches.mjs";
import { alarms, answer, answerEarned, anythingNew, dueAt, owed, teach } from "../src/desk.mjs";
import { lanes } from "../src/ladder.mjs";
import { book, offerTimes, pickTime } from "../src/booking.mjs";
import { advance, syncStages } from "../src/stages.mjs";
import { agreed, recap, sentRecap } from "../src/handoff.mjs";
import { buildCases, closest, suggest, tuneOrLookup } from "../src/cases.mjs";
import { judge, learn, adopt } from "../src/learn.mjs";
import { cards } from "../src/health.mjs";
import { classify, NEXT } from "../src/replies.mjs";
import { readCsv, readJson } from "../src/files.mjs";
import { waitingCode } from "../src/yes.mjs";

const yes = (c, o) => P.approve(c, { by: "Sam", code: waitingCode(c), ...o });
const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const J = f => readJson(path.join(KIT, f)), notes = () => readCsv(path.join(KIT, "config/market-notes.csv"), NOTE_COLUMNS), shape = J("config/customer-profile.json");

function kit(t, change = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-j-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  for (const [file, fn] of Object.entries(change)) { const at = path.join(root, file), raw = fs.readFileSync(at, "utf8"); fs.writeFileSync(at, file.endsWith(".json") ? JSON.stringify(fn(JSON.parse(raw))) : fn(raw)); }
  const open = (date, override) => P.open({ root, outDir: path.join(root, "output"), date, env: {}, override });
  return { root, open };
}
async function posted(k) { const c = await k.open("2027-01-04T09:00"); await makePosts(c); for (const r of c.team.reps) await approvePosts(c, { by: r.name }); }
async function sent(k) {
  await P.prepare(await k.open("2027-01-12")); yes(await k.open("2027-01-12"), { all: true });
  for (const d of ["2027-01-12", "2027-01-13"]) { const c = await k.open(d); await syncPosts(c); await P.send(c); await touches(c); syncStages(c); }
}
async function on(k, at, override) { const c = await k.open(at, override); await syncPosts(c); await P.replies(c); syncStages(c); return c; }

test("only approved notes with a source and a grade become rules", () => {
  const p = compileProfile(shape, notes());
  assert.deepEqual(p.unused.map(u => u.id), ["N10", "N11"]);
  const with1 = more => () => compileProfile(shape, notes().map(n => n.id === "N01" ? { ...n, ...more } : n));
  assert.throws(with1({ grade: "" }), /no evidence behind it/);
  assert.throws(with1({ link: "" }), /without a source/);
  assert.throws(with1({ approved_by: "" }), /not by whom/);
  assert.throws(with1({ status: "proposed" }), /no approved row/);
});

test("a post is judged against its own account's normal", () => {
  const post = (a, i, text, n) => ({ url: `https://network.example/${a}${i}`, authorName: a, postedAtISO: "2026-12-01T09:00:00Z", type: "text", text, numLikes: n, numComments: 0, numShares: 0 });
  const big = Array.from({ length: 5 }, (_, i) => post("Big", i, "Plain words.", 1000)), small = [40, 10, 10, 10, 10].map((n, i) => post("Small", i, i ? "Plain words." : "3 things I check", n));
  const s = study([...big, ...small], "2027-01-04");
  assert.deepEqual(s.scored.filter(p => p.winner).map(p => p.account), ["Small"]);
  assert.equal(s.formulas.length, 0, "one winner from one account is luck, not a formula");
});

test("a copied story is held, and so is an opening that runs long", async t => {
  const k = kit(t), c = await k.open("2027-01-04T09:00"), { made } = await makePosts(c), by = Object.fromEntries(made.map(p => [p.id, p]));
  assert.equal(by.S6.status, "held"); assert.match(by.S6.why, /already in Wren's post S2/);
  assert.equal(made.filter(p => p.status === "held").length, 1);
  assert.equal(overlap(by.S1.slides, by.S1.slides), 1);
  await assert.rejects(approvePosts(c, { by: "Sam" }), /that person approves it/);
  const k2 = kit(t, { "data/stories.json": s => (s[0].mistake = "I brought one single tool kit to a big class of twelve people. My mistake.", s) });
  assert.match((await makePosts(await k2.open("2027-01-04T09:00"))).made[0].why, /first slide has 15 words/);
});

test("the queue gives each rep one post a day on posting days, and approving twice adds nothing", async t => {
  const k = kit(t); await posted(k); const c = await k.open("2027-01-04T10:00");
  assert.equal((await approvePosts(c, { by: "Wren" })).length, 0);
  assert.deepEqual(Object.values(c.state.posts).filter(p => p.rep === "wren").map(p => p.slot), ["2027-01-05T08:30", "2027-01-07T08:30", "2027-01-11T08:30"]);
});

test("no invites until three relevant posts are live", async t => {
  const k = kit(t); await posted(k); await sent(k);
  const c = await on(k, "2027-01-14T09:00"); await touches(c); approveTouches(c, { by: "Sam", code: waitingCode(c) }); const r = await touches(c);
  assert.deepEqual(r.done.map(d => [d.contact_id, d.kind]), [["C06", "invite"]]);
  assert.match(r.held.find(h => h.contact_id === "C05").why, /2 of 3/);
  assert.equal(credible(c, "wren").ok, true);
  c.state.posts.S1.topic = "football"; assert.equal(credible(c, "wren").ok, false, "a post about something else doesn't count");
});

test("a link has to exist before a post counts as live", async t => {
  const k = kit(t); await posted(k);
  const c = await k.open("2027-01-12", { scheduler: { status: async () => [{ key: "S1", status: "live", at: "2027-01-05T08:30", url: "" }] } });
  await syncPosts(c); assert.equal(c.state.posts.S1.status, "queued");
});

test("LinkedIn follows the email, never the same day, and stops when somebody answers", async t => {
  const k = kit(t); await posted(k); await sent(k);
  const again = await k.open("2027-01-13"); assert.equal((await touches(again)).done.length, 0, "a second run adds no tasks");
  let c = await on(k, "2027-01-14T09:00"), r = await touches(c);
  assert.ok(r.stopped.some(s => s.contact_id === "C01")); assert.ok(r.stopped.some(s => /Do not contact/.test(s.why)));
  approveTouches(c, { by: "Sam", code: waitingCode(c) }); await touches(c);
  const note = Object.values(c.state.touches).find(x => x.kind === "invite").text;
  assert.ok(note.length < 200, `${note.length} characters`);
  c = await on(k, "2027-01-15T12:00"); r = await touches(c);
  assert.match(r.waiting.find(w => w.contact_id === "C06").why, /Needs a yes/);
  assert.throws(() => approveTouches(c, {}), /who is approving/);
  approveTouches(c, { by: "Wren", code: waitingCode(c) }); assert.equal((await touches(c)).done[0].kind, "message");
  c = await k.open("2027-01-16"); assert.match((await touches(c)).note, /No LinkedIn work on Sat/);
});

test("the copy bar refuses a test with no source and names what a draft is missing", () => {
  const bar = J("config/copy-bar.json"), profile = compileProfile(shape, notes()), x = { bar, profile, account: { signal: "Acme opened a bike park" }, postal_address: "1 Road", opt_out_line: "Reply stop" };
  assert.throws(() => checkBar({ tests: [{ ...bar.tests[0], source: "" }] }), /has no source/);
  const bad = misses(grade("We should meet. Free on Monday? Or Tuesday?", "first", x)).join(" ");
  for (const w of [/reason for writing/, /2 questions/, /easy way to say no/, /meeting/]) assert.match(bad, w);
});

test("every kind of reply has something we want, a move and a method", () => {
  const kinds = J("config/reply-moves.json").kinds; assert.equal(Object.keys(kinds).length, 7);
  for (const k of Object.keys(kinds)) assert.ok(k in NEXT, k);
  for (const [k, m] of Object.entries(kinds)) assert.ok(m.objective && m.move && m.method, k);
});

test("new reply kinds are sorted, and a no still wins", () => {
  const kind = text => classify({ subject: "Re: x", text });
  assert.equal(kind("Not right now, try next quarter."), "later"); assert.equal(kind("We already have someone for this."), "question or doubt");
  assert.equal(kind("Thursday at 14:00 works for me."), "picked a time"); assert.equal(kind("Could we talk this week?"), "wants to talk");
  assert.equal(kind("Not now, and please unsubscribe me."), "no");
});

test("edits are measured, and two sightings make a rule", () => {
  assert.equal(compare("a b c d", "a b c d").exact, true);
  assert.equal(compare("one two three four", "five six seven eight").kind, "rewrite");
  const e = (id, more) => ({ id, rep: "wren", at: "2027-01-01", draft: "Hi Ann, Thanks for your note. I can send the plan today if that helps you.", sent: "Hi Ann, Good to hear back. I can send the plan today if that helps you.", tags: ["wording"], ...more });
  assert.equal(learnRules([e("1")]).rules.length, 0); assert.equal(learnRules([e("1")]).watch.length, 1);
  assert.equal(learnRules([e("1"), e("1")]).rules.length, 0, "the same edit twice is one sighting");
  const { rules } = learnRules([e("1"), e("2")]); assert.equal(rules.length, 1);
  assert.match(applyVoice(e("1").draft, "wren", rules).text, /Good to hear back/); assert.equal(applyVoice(e("1").draft, "luca", rules).used.length, 0);
  assert.equal(learnRules([{ id: "3", rep: "odette", at: "2027-01-01", rule: { from: "Hi", to: "Hello" } }]).rules.length, 1);
  assert.equal(learnRules([e("1", { tags: ["fact"] }), e("2", { tags: ["fact"] })]).rules.length, 0, "a wrong fact is not a habit of speech");
  assert.throws(() => learnRules([e("1", { tags: ["vibes"] })]), /isn't a reason/);
});

test("the STOP file also stops answers and LinkedIn steps, and nothing is lost", async t => {
  const k = kit(t); await posted(k); await sent(k); let c = await k.open("2027-01-14T09:00"); await P.replies(c); fs.writeFileSync(path.join(k.root, "STOP"), "");
  await assert.rejects(answer(c, { id: "E01", by: "Wren" }), /STOP/); assert.deepEqual(await answerEarned(c), []); assert.match((await touches(c)).note, /STOP/); assert.ok((await owed(c)).some(o => o.id === "E01"));
});
test("a desk that never ran raises an alarm, and a later is brought back when it's due", async t => {
  const k = kit(t, { "data/replies.jsonl": s => `${s.split("\n")[0].replace("Yes please, send the plan over.", "Not right now, try me later.")}\n` }); await posted(k); await sent(k); let c = await k.open("2027-01-14T12:00");
  assert.ok((await cards(c)).show.some(x => /never run/.test(x.title))); await P.replies(c); await answer(c, { id: "E01", by: "Wren" });
  assert.ok(!(await cards(await k.open("2027-03-01"))).show.some(x => x.id === "later-E01")); assert.ok((await cards(await k.open("2027-03-15"))).show.some(x => x.id === "later-E01")); assert.ok(!(await cards(await k.open("2027-04-15"))).show.some(x => x.id === "later-E01"));
});
test("a booking needs a real time to come, and a yes to being written to", async t => {
  const k = kit(t); await posted(k); await sent(k); const c = await k.open("2027-01-19T10:00"); await P.replies(c); syncStages(c);
  for (const start of ["garbage", "2027-01-20", "2027-01-18T10:00"]) await assert.rejects(book(c, { id: "E08", start, by: "Wren" }), /still to come/, start);
  await assert.rejects(book(c, { id: "E02", start: "2027-01-21T14:00", by: "Luca" }), /do-not-contact/); assert.deepEqual(c.state.meetings, {});
});
test("stories in the wrong shape get a plain message", async t => { for (const [bad, want] of [[() => ({ a: 1 }), /should be a list/], [() => [{ id: "S1" }], /S1 needs/]]) await assert.rejects(makePosts(await kit(t, { "data/stories.json": bad }).open("2027-01-04T09:00")), want); });
test("a voice profile counts real mail and says when there's too little", () => {
  const m = (rep, text) => ({ rep, text }), p = profileVoice([m("wren", "Hi Ann,\n\nThe room is fine. See you at nine.\n\nWren"), m("luca", "Morning Bo,\n\nDone.\n\nLuca")], "wren");
  assert.equal(p.messages, 1); assert.equal(p.opens, "Hi"); assert.equal(p.enough, false); assert.equal(profileVoice([], "wren"), null);
});

test("an answer is reused only for a question it clearly fits", () => {
  const faq = J("data/answers.json"); assert.equal(known("Do we have to bring our own tools?", faq)?.id, "Q1"); assert.equal(known("Is there a bus?", faq), null);
});

test("late means eight open hours, not eight hours", () => {
  const desk = J("config/desk.json");
  assert.equal(dueAt("2027-01-12T09:00", desk), "2027-01-12T17:00");
  assert.equal(dueAt("2027-01-15T16:00", desk), "2027-01-18T16:00", "Friday afternoon runs into Monday");
});

test("a reply stays owed until its answer has gone, and is never answered twice", async t => {
  const k = kit(t); await posted(k); await sent(k); await on(k, "2027-01-14T09:00");
  const down = await k.open("2027-01-14T09:05", { replySender: { send: async () => { throw new Error("mailbox did not answer"); }, lookup: async () => ({ status: "not sent" }) } });
  assert.equal((await answer(down, { id: "E01", by: "Wren" })).still_owed, true);
  const lost = await k.open("2027-01-14T09:06", { replySender: { lookup: async () => ({ status: "unknown" }) } });
  await assert.rejects(answer(lost, { id: "E01", by: "Wren" }), /Look in the mailbox/);
  const c = await on(k, "2027-01-14T09:07"); assert.ok((await owed(c)).some(o => o.id === "E01"));
  assert.equal((await answer(c, { id: "E01", by: "Wren" })).verdict, "same");
  await assert.rejects(answer(c, { id: "E01", by: "Wren" }), /already answered/);
  assert.deepEqual(await anythingNew(c), []); assert.equal((await P.reconcile(c)).problems.length, 0);
});

test("alarms go to a person, with no draft, and orders in a reply are only text", async t => {
  const moves = J("config/reply-moves.json");
  for (const [text, want] of [["How much is it?", "price"], ["Send the contract", "contract"], ["Ask my lawyer", "legal"], ["Someone was injured", "medical"], ["Is there a partnership?", "partner"]]) assert.ok(alarms(text, moves).includes(want), text);
  const k = kit(t); await posted(k); await sent(k); const c = await on(k, "2027-01-15T12:00"), items = await owed(c);
  for (const id of ["E03", "E06"]) { const o = items.find(o => o.id === id); assert.equal(o.draft, ""); assert.equal(o.may.go, "ask"); assert.ok(o.alarms.length); }
  assert.ok(!items.some(o => o.id === "E02"), "nobody owes a person who opted out");
  await assert.rejects(answer(c, { id: "E03", by: "Odette" }), /has no draft/);
  assert.throws(() => teach(c, { asks: "What does it cost?", keys: ["cost", "class"], answer: "Forty", by: "Odette" }), /isn't saved/);
});

test("nineteen in a row still asks, twenty goes, and one edit starts again", async t => {
  const k = kit(t); await posted(k); await sent(k); let c = await on(k, "2027-01-14T09:00");
  assert.equal(lanes(c)["email replies"].streak, 19); assert.equal((await answerEarned(c)).length, 0);
  await answer(c, { id: "E01", by: "Wren" }); assert.notEqual(lanes(c)["email replies"].step, "hold");
  const k2 = kit(t); await posted(k2); await sent(k2); c = await on(k2, "2027-01-14T09:00");
  const draft = (await owed(c)).find(o => o.id === "E01").draft;
  await answer(c, { id: "E01", by: "Wren", text: draft.replace("page", "sheet") });
  assert.equal(lanes(c)["email replies"].streak, 0); assert.equal(lanes(c)["email replies"].step, "hold");
});

test("twenty good drafts that nobody answered earn nothing", async t => {
  const k = kit(t, { "data/ladder-history.jsonl": s => s.replaceAll('"good":true', '"good":false').replaceAll('"good": true', '"good": false') });
  const c = await k.open("2027-01-12"); assert.equal(lanes(c)["invite notes"].step, "hold");
});

test("unsafe sends an earned lane back to full review", async t => {
  const k = kit(t), c = await k.open("2027-01-12"); assert.notEqual(lanes(c)["invite notes"].step, "hold");
  c.state.verdicts.push({ lane: "invite notes", item: "x", verdict: "unsafe", at: c.now, why: "Wrong fact" }); assert.equal(lanes(c)["invite notes"].step, "hold");
});

test("a booking needs a free time and a calendar record", async t => {
  const k = kit(t); await posted(k); await sent(k); let c = await on(k, "2027-01-19T10:30");
  const free = await offerTimes(c, "wren"); assert.equal(free.length, 3); await answer(c, { id: "E08", by: "Wren" });
  assert.equal(pickTime("Thursday works", free), free[1]); assert.equal(pickTime("Next week works", free), null);
  c = await on(k, "2027-01-20T09:30");
  const real = c.calendar;
  c.calendar = { ...real, get: async () => null }; await assert.rejects(book(c, { id: "E10", by: "Wren" }), /isn't booked/); assert.deepEqual(c.state.meetings, {});
  c.calendar = { ...real, list: async () => [{ start: free[1], end: free[1].replace("14:00", "15:00") }] }; await assert.rejects(book(c, { id: "E10", by: "Wren" }), /was taken/);
  c.calendar = real; const one = await book(c, { id: "E10", by: "Wren" }); assert.deepEqual(await book(c, { id: "E10", by: "Wren" }), one);
  assert.equal(c.state.deals.C06.stage, "Booked"); assert.equal((await real.get(one.record)).notes, "", "a guest can read the event");
});

test("a lead can't skip a stage, and a recap admits what nobody knows", async t => {
  const k = kit(t); await posted(k); await sent(k); await answer(await on(k, "2027-01-19T10:30"), { id: "E08", by: "Wren" }); await book(await on(k, "2027-01-20T09:30"), { id: "E10", by: "Wren" });
  const early = await on(k, "2027-01-20T10:00"); assert.throws(() => recap(early, "C06"), /hasn't happened yet/); assert.throws(() => recap(early, "C05"), /no call note/);
  let c = await on(k, "2027-01-21T15:10"); const r = recap(c, "C06");
  assert.deepEqual(r.gaps, ["paperwork"]); assert.match(r.body, /I don't know this yet: paperwork/); assert.ok(r.reserved.includes("price"));
  assert.throws(() => agreed(c, { id: "C06", reply: "E10" }), /nobody has sent/); await assert.rejects(sentRecap(c, { id: "C06" }), /who read it/); await sentRecap(c, { id: "C06", by: "Wren" });
  c = await on(k, "2027-01-22T09:30"); assert.throws(() => agreed(c, { id: "C06", reply: "E10" }), /after the plan went out/);
  assert.throws(() => advance(c, "C06", "Customer", { order: "LOOP-2031" }), /can't jump/); agreed(c, { id: "C06", reply: "E11" });
  assert.throws(() => advance(c, "C06", "Customer", {}), /signed order/); assert.equal(advance(c, "C06", "Customer", { order: "LOOP-2031" }).stage, "Customer");
});

test("a past case has to be found word for word in its source", async t => {
  const k = kit(t), c = await k.open("2027-01-29"), built = await buildCases(c, "tallow-street");
  assert.equal(built.refused.length, 1);
  const s = suggest(built.cases, "They lost the room to another team and it's three days away. Can we move the session?"); assert.equal(s.hits[0].thread, "room moved"); assert.match(s.needs, /A person/);
  assert.equal(closest(built.cases, "Do you sell winter gloves?").hits.length, 0);
  assert.equal(built.cases.filter(x => x.worked === null).length, 1, "nobody wrote down how one of them ended");
  c.history = { ...c.history, read: async () => [{ id: "z", thread: "z", at: "2027-01-01", situation: "", decision: "We decided to give a refund", sources: ["H01"] }] };
  assert.match((await buildCases(c, "tallow-street")).refused[0].why, /can't be found/);
  assert.equal(tuneOrLookup({ cases: 5 }).advice, "Lookup is enough");
  assert.match(tuneOrLookup({ cases: 900, reviewed_pairs: 800, lookup_misses: 40, wants: "style or format", may_use_data: true }).advice, /small trial/);
});

test("small numbers say too early, and a lesson needs a person before it's a rule", async t => {
  const L = J("config/learning.json");
  assert.equal(judge({ reached: 8, replies: 4 }, L), "too early"); assert.equal(judge({ reached: 160, replies: 0 }, L), "not working"); assert.equal(judge({ reached: 121, replies: 6 }, L), "working");
  const k = kit(t); let c = await k.open("2027-01-29"); const out = learn(c); assert.equal(out.proposed.length, 1);
  assert.deepEqual((await k.open("2027-01-12")).profile.avoid_signals, []); assert.throws(() => adopt(c, { id: "L01" }), /who is approving/);
  adopt(c, { id: "L01", by: "Sam" }); c = await k.open("2027-01-12"); assert.deepEqual(c.profile.avoid_signals, ["prize"]);
  await P.prepare(c); assert.equal(c.state.contacts.C07.stage, "stop"); assert.match(c.state.accounts.A06.reason, /isn't a reason people answer/);
});

test("the health check notices a desk that went quiet and a reply that's late", async t => {
  const k = kit(t); await posted(k); await sent(k); let c = await on(k, "2027-01-14T09:00");
  c.state.runs.push({ system: "desk", at: "2027-01-14T09:00", state: "ok" }); c.save(); c = await k.open("2027-01-15T12:00");
  const titles = (await cards(c)).show.map(x => x.title); assert.ok(titles.includes("The reply desk hasn't run")); assert.ok(titles.some(x => /^Late: Ines/.test(x)));
});

test("reconcile notices a booking the calendar has lost", async t => {
  const k = kit(t); await posted(k); await sent(k); const c = await on(k, "2027-01-14T09:00");
  c.state.meetings.C06 = { record: "cal-9" }; assert.match((await P.reconcile(c)).problems.join(), /no record cal-9/);
});

test("every unwritten adapter says so in one sentence", async () => {
  for (const [job, fn] of [["posts", "list"], ["scheduler", "queue"], ["network", "task"], ["calendar", "create"], ["history", "read"]]) {
    const a = (await import(`../adapters/${job}/connect-here.mjs`)).default({}); await assert.rejects(a[fn](), /has not been written yet/);
  }
});
