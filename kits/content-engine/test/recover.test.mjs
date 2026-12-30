// What happens when something goes wrong half way, and how a person gets out of it.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
import { tmp, json, config } from "./help.mjs"; import * as P from "../src/pipeline.mjs"; import { readTrial, numbers, propose, applyChange } from "../src/learn.mjs"; import { postGate, alwaysAsk } from "../src/queue.mjs"; import { checkPosts } from "../src/score.mjs"; import { writeCards, planTest } from "../src/cards.mjs";
const by = { by: "Sam" }, no = { by: "Sam", verdict: "skipped" }, t0 = "2027-01-04T09:00:00Z", t1 = "2027-01-07T09:00:00Z", go = fn => async () => { const o = tmp(); try { await fn(o, await P.open({ out: o })); } finally { fs.rmSync(o, { recursive: true }); } };
const written = async x => { P.find(x, t0); await P.writeBatch(x, t0); }, cut = async x => { await written(x); P.approve(x, t0, "scripts", ["all"], by); P.editBatch(x, t1); }, planned = async x => { await cut(x); P.approve(x, t1, "stills", ["all"], by); await P.planTrials(x, t1); };
const daily = async (x, from, to, each = () => {}) => { const notes = []; for (let d = Date.parse(from + "T18:00:00Z"); d <= Date.parse(to + "T18:00:00Z"); d += 864e5) { const now = new Date(d).toISOString().slice(0, 19) + "Z"; notes.push(...(await P.oneDay(x, now)).needs); await each(now); } return notes; };
const A = "P-C1-01-instagram-trial-A", B = "P-C1-01-instagram-trial-B";

test("a post with no caption doesn't stop the pull, and a pull that fails can be run again", go(async (o, x) => {
  const real = x.posts.pull; x.posts.pull = now => { const g = structuredClone(real(now)); g.posts.forEach(p => { p.caption = ""; (p.latestComments ||= []).push({ id: p.shortCode + "-c9", text: "" }); }); return g; };
  const save = x.s.save; x.s.save = (n, r) => { if (n === "signals") throw Error("disk full"); return save(n, r); }; assert.throws(() => P.find(x, t0), /disk full/); x.s.save = save;
  assert.match(P.find(x, t0).did[0], /94 new posts/);
}));
test("a card that was missing from the recording can be filmed again and cut later", go(async (o, x) => {
  await written(x); P.approve(x, t0, "scripts", ["all"], by); const real = x.transcript.take, full = real(1), at = full.words.findIndex((w, i) => /^card$/i.test(w[0]) && /^two/i.test(full.words[i + 1][0])); x.transcript.take = () => ({ ...full, words: full.words.map((w, i) => i === at ? ["cart", w[1], w[2]] : w) });
  assert.match(P.editBatch(x, t1).needs.join(), /C1-02: I never heard/); x.transcript.take = real; assert.match(P.editBatch(x, t1).did.join(), /^C1-02-A \S+,C1-02-B/); assert.equal(x.s.read("edits").length, 12); assert.match(P.editBatch(x, t1).skipped[0], /already cut/);
}));
test("a script, a still or a rule can be told no", go(async (o, x) => {
  await written(x); P.approve(x, t0, "scripts", ["C1-02"], no); P.approve(x, t0, "scripts", ["all"], by); P.shootSheet(x, t0); assert.doesNotMatch(fs.readFileSync(path.join(o, "cycle-1/shoot-sheet.html"), "utf8"), /“card two”/, "the sheet keeps each card's own number");
  P.editBatch(x, t1); P.approve(x, t1, "stills", ["C1-03"], no); P.approve(x, t1, "stills", ["all"], by); assert.doesNotMatch((await P.planTrials(x, t1)).did.join(), /C1-0[23]/); assert.match(P.editBatch(x, t1).did.join(), /C1-03-A/, "and it can be cut again");
}));
test("saying no to a post that was changed before doesn't publish it", go(async (o, x) => {
  await planned(x); P.approve(x, t1, "posts", [A], { ...by, text: "Better words for this one" }); const ps = x.s.read("posts"); ps.find(p => p.post_id === A).text += " Extra."; x.s.save("posts", ps);
  await P.oneDay(x, "2027-01-20T18:00:00Z"); P.approve(x, "2027-01-20T18:00:00Z", "posts", [A], no); assert.equal(x.s.read("posts").find(p => p.post_id === A).status, "skipped");
}));
test("a held post can be changed or skipped, and a plain yes doesn't free it", go(async (o, x) => {
  await planned(x); const ps = x.s.read("posts"); for (const id of [A, B]) Object.assign(ps.find(p => p.post_id === id), { status: "held", problems: ["Too long."] }); x.s.save("posts", ps);
  assert.throws(() => P.approve(x, t1, "posts", [A], by), /Nothing called/); assert.throws(() => P.approve(x, t1, "posts", [A], { ...by, text: "It's a game-changer for inboxes" }), /never-say/); P.approve(x, t1, "posts", [A], { ...by, text: "Plain words about a test" }); P.approve(x, t1, "posts", [B], no);
  assert.deepEqual([A, B].map(i => x.s.read("posts").find(p => p.post_id === i).status), ["approved", "skipped"]);
}));
test("skipping one trial version lets the other carry on, and it isn't counted as a test", go(async (o, x) => {
  await planned(x); P.approve(x, t1, "posts", [B], no); P.approve(x, t1, "posts", ["all"], by); await daily(x, "2027-01-08", "2027-01-20"); const t = x.s.read("trials").find(t => t.card_id === "C1-01"); assert.equal(t.winner, "A"); assert.equal(t.counts, false); assert.match(t.why, /B was skipped/); P.boardPage(x, "2027-01-20T18:00:00Z"); assert.doesNotMatch(fs.readFileSync(path.join(o, "cycle-1/scoreboard.html"), "utf8"), /null|undefined|NaN/);
}));
test("after a week with a STOP file, one day doesn't get all the posts", go(async (o, x) => {
  await planned(x); P.approve(x, t1, "posts", ["all"], by); fs.writeFileSync(path.join(o, "STOP"), ""); await daily(x, "2027-01-08", "2027-02-10"); fs.rmSync(path.join(o, "STOP"));
  let last = 0, most = 0; const notes = await daily(x, "2027-02-11", "2027-02-28", () => { const n = x.s.read("posts").filter(p => p.published_at).length; most = Math.max(most, n - last); last = n; }); assert.ok(last >= 12); assert.ok(most <= 2, `${most} in one day`); assert.match(notes.join(), /missed its day/);
}));
test("numbers a platform never gives go to a person, and nothing is guessed", go(async (o, x) => {
  await planned(x); P.approve(x, t1, "posts", ["all"], by); const real = x.metrics.read; x.metrics.read = (p, h) => p.post_id === B && h === 72 ? null : real(p, h); const notes = await daily(x, "2027-01-08", "2027-01-24"); const t = x.s.read("trials").find(t => t.card_id === "C1-01"); assert.equal(t.winner, null); assert.match(t.why, /nothing to compare/); assert.ok(notes.length);
  assert.ok((await P.pick(x, "2027-01-24T19:00:00Z", "C1-01", "A", "Sam")).winner);
}));
test("a trial with a missing number or a late reading has no winner", () => {
  const k = { card_id: "C1-01", cycle: 1, source_id: "S-1", mode: "test" }, cfg = config("engine").trial, arm = (skip_rate, reach = 1200, more = {}) => ({ kind: "claim", reach, n: { skip_rate }, ...more }), r = (a, b) => readTrial(k, a, b, cfg, "T-1");
  for (const t of [r(arm(undefined), arm(40)), r(arm(30, null), arm(40)), r(arm(20), arm(40, 1200, { late: true }))]) { assert.equal(t.winner, null); assert.equal(t.counts, false); assert.doesNotMatch(t.why, /undefined|NaN|null/); }
  assert.equal(numbers({ reach: 100 }).sends_per_1000, null); assert.equal(numbers({ reach: 100, sends: 0 }).sends_per_1000, 0);
});
test("one change at a time, and a rule you took back stays back", () => {
  const rule = { id: "L-01", check: "hook_kinds", value: ["claim"], says: "x", from: "x", status: "tested" }, list = Array.from({ length: 10 }, (_, i) => ({ post_id: `P-C${i < 8 ? 2 : 1}-0${i}`, source_id: "S", hook_kind: "claim", one: 30 }));
  const c = propose(2, [{ lane: "instagram-trial", ready: true, list, source_ids: ["S"], test: { winner: "number", pairs: 5, won: 4, arms: [{ kind: "claim", median: 40 }, { kind: "number", median: 30 }] } }], [rule], "x", []); assert.equal(c.length, 1);
  assert.equal(applyChange([{ ...rule, status: "off" }], { kind: "confirm", rule_id: "L-01" })[0].status, "off");
});
test("the never-say list covers the captions too, and a phrase is caught in capitals", () => { const lane = config("lanes").find(l => l.lane === "x"), p = { post_id: "P", lane: "x", text: "The secret is a clean inbox", card_id: "C", pattern_id: "a", hook_kind: "claim" }; assert.match(postGate(p, [], lane, { ...config("engine").original, never_say: ["secret"] })[0], /never-say/); assert.equal(alwaysAsk("Money back if it fails", ["money back"]), "money back"); });
test("odd rows in a pull are refused in plain words", () => { const p = { shortCode: "A", ownerUsername: "a", timestamp: "2027-01-01", videoPlayCount: 1 }; assert.throws(() => checkPosts([null], "f"), /post 1 isn't a post/); assert.throws(() => checkPosts([{ ...p, caption: 4 }], "f"), /caption should be text/); assert.throws(() => checkPosts([{ ...p, latestComments: "none" }], "f"), /should be a list/); });
test("a writer that sends back a broken card gets a second try, and then the card is left out", async () => {
  const plan = { ...planTest({ cycle: 1, size: 1, share: .2, rules: [] }) }, picks = [{ proof: { proof_id: "P1", pattern: "a", topic: "Tests", file: "a.jpg", checked_by: "Sam" }, from: [{ source_id: "S-1" }] }]; let n = 0;
  const r = await writeCards({ cycle: 1, picks, plan, patterns: [{ pattern_id: "a", winners: [] }], rules: config("rules"), proof: [], voice: config("voice"), studied: {}, writer: { card: () => (n++, { hooks: [{ kind: "claim" }] }) } }); assert.equal(n, 2); assert.equal(r.cards.length, 0); assert.equal(r.refused.length, 2); assert.equal(r.gone[0].card_id, "C1-01");
});
test("a batch that was held can be written again without doubling anything", go(async (o, x) => {
  const file = path.join(o, "rules.json"), strict = config("rules").map(r => r.check === "batch_first_words" ? { ...r, value: 0 } : r); x.s.save("rules", strict); P.find(x, t0); assert.match((await P.writeBatch(x, t0)).needs[0], /Run write again/); assert.ok(json(o, "cards.json").every(k => k.status === "held")); fs.rmSync(file);
  await P.writeBatch(x, t0); assert.equal(json(o, "cards.json").length, 6); assert.equal(json(o, "tests.json").length, 1); assert.ok(json(o, "cards.json").every(k => k.status === "waiting"));
}));
test("a pull with nothing to write from doesn't lock the kit", go(async (o, x) => {
  const real = x.posts.reading; x.posts.reading = () => null; P.find(x, t0); await assert.rejects(P.writeBatch(x, t0), /pull again on a later day/); assert.throws(() => P.find(x, t0), /isn't finished/); x.posts.reading = real; const r = P.find(x, "2027-02-23T09:00:00Z"); assert.notEqual(r.state, "failed"); assert.equal(r.cycle, 1);
}));
test("config of the wrong shape is one plain sentence", async () => {
  const o = tmp(), c = path.join(o, "config"); fs.cpSync(path.join(import.meta.dirname, "../config"), c, { recursive: true }); for (const [f, v, re] of [["lanes", "{}", /should be a list/], ["voice", "{}", /never_say/], ["engine", "{}", /has no "score" part/]]) { const was = fs.readFileSync(path.join(c, f + ".json")); fs.writeFileSync(path.join(c, f + ".json"), v); await assert.rejects(P.open({ out: o, config: c }), re); fs.writeFileSync(path.join(c, f + ".json"), was); } fs.rmSync(o, { recursive: true });
});
