// Each part on its own: the contracts, the checks in code, the money sums, the breaker, the lessons, the locks and the sources.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, contracts, parseReply } from "../src/contracts.mjs";
import { applyChanges, checkBuild, checkPlan, checkReview, evidence, reservedTopic, tokens } from "../src/checks.mjs";
import { worstCase, actual, reserve, CeilingError } from "../src/budget.mjs";
import * as breaker from "../src/breaker.mjs";
import { level, see, CHECKS, rulesOn, rulesWithoutCheck } from "../src/lessons.mjs";
import { tryLock } from "../src/files.mjs";
import { fetchTickets } from "../src/sources/sample.mjs";
import { health } from "../src/places/sample.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "crew-parts-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const brief = (more = {}) => ({ goal: "Say when we open", lane: "page wording", risk: "small", may_change: ["a.md"], facts: [{ id: "F1", claim: "c", source: "facts", quote: "Open Tuesday, 7am to noon. Rolls: $24." }], acceptance: [{ id: "A1", must: "says 7am", file: "a.md", check: "contains", text: "7am" }], wait_for: [], watch_for: "w", ...more });

test("contracts name the exact problem", () => {
  const { gives } = contracts.reviewer, ok = { verdict: "pass", saw: [], problems: [] };
  assert.deepEqual(check(ok, gives), []);
  assert.match(check({ ...ok, verdict: "fine" }, gives)[0], /verdict must be one of/);
  assert.match(check({ verdict: "pass", saw: [] }, gives)[0], /problems is missing/);
  assert.match(check({ ...ok, run: "rm" }, gives)[0], /run was not asked for/);
  assert.match(check([], gives)[0], /must be an object/);
  assert.match(check(null, gives)[0], /must be an object/);
});

test("a builder can't mark its own work done", () => {
  const work = { changes: [{ file: "a.md", replace: "x" }], note: "n" };
  assert.deepEqual(check(work, contracts.builder.gives), []);
  for (const boast of [{ status: "done" }, { done: true }, { approved: true }]) assert.match(check({ ...work, ...boast }, contracts.builder.gives)[0], /was not asked for/);
});

test("replies must be JSON, with or without a code fence", () => {
  assert.deepEqual(parseReply('{"a":1}').value, { a: 1 });
  assert.deepEqual(parseReply('```json\n{"a":1}\n```').value, { a: 1 });
  assert.ok(parseReply('Here you go: {"a":1}').problem);
});

test("the same time or date written two ways counts as the same", () => {
  assert.deepEqual(tokens("07:00-12:00"), tokens("7am to noon"));
  assert.deepEqual(tokens("24 December 2026"), tokens("2026-12-24"));
  assert.deepEqual(tokens("December 24, 2026"), tokens("2026-12-24")); assert.notDeepEqual(tokens("24 December 2027"), tokens("24 December 2026"));
  assert.notDeepEqual(tokens("7pm"), tokens("7am"));
  assert.deepEqual(tokens("12am"), ["time 00:00"]); assert.deepEqual(tokens("$1,200"), ["1200"]);
});

test("the build check catches a number, a time and a day that no fact supports", () => {
  const go = text => checkBuild({ brief: brief(), before: { "a.md": "Hello from 1 oven" }, after: { "a.md": text } }).filter(p => p.cause === "number_without_a_fact").length;
  assert.equal(go("Rolls are $24. Come Tuesday from 7am. Still 1 oven."), 0);
  assert.equal(go("Rolls are $25. Come Monday from 8am."), 3);
});

test("the evidence table is worked out by code, before and after", () => {
  const acc = [...brief().acceptance, { id: "A2", must: "8am is gone", file: "a.md", check: "lacks", text: "8am" }];
  assert.deepEqual(evidence(acc, { "a.md": "8am" }, { "a.md": "7am" }).map(r => [r.before, r.after]), [[false, true], [false, true]]);
  assert.equal(evidence([acc[1]], {}, { "a.md": null })[0].after, false, "a page that isn't there doesn't pass by saying nothing");
});

test("changes outside the scope, or that fit in two places, are refused", () => {
  const files = { "a.md": "one two two", "new.md": null }, bad = c => applyChanges(files, [c]).bad[0];
  assert.match(bad({ file: "b.md", replace: "x" }), /outside this ticket's scope/);
  assert.match(bad({ file: "a.md", find: "two", replace: "x" }), /appear 2 times/);
  assert.match(bad({ file: "a.md", find: "ten", replace: "x" }), /appear 0 times/);
  assert.match(bad({ file: "a.md", replace: "x" }), /already exists/);
  assert.equal(applyChanges(files, [{ file: "a.md", find: "one", replace: "$& $1" }]).after["a.md"], "$& $1 two two");
});

test("a brief is refused for an invented quote, a file it may not touch, a missing scope or too many words", () => {
  const ctx = { sources: [{ name: "facts", text: "Open Tuesday,\n7am to noon. Rolls: $24.", trusted: true }], known: f => f.endsWith(".md"), lanes: ["page wording"], reserved: { files: ["prices.json"], lanes: ["prices"] } };
  const go = b => checkPlan({ decision: "build", brief: b }, ctx).join(" ");
  assert.equal(go(brief()), "");
  assert.match(go(brief({ facts: [{ id: "F1", claim: "c", source: "facts", quote: "Open Monday" }] })), /quote is not in/);
  assert.match(go(brief({ facts: [{ id: "F1", claim: "c", source: "elsewhere", quote: "Open" }] })), /was not given/);
  for (const f of ["../secret.md", "/etc/x.md", "a\\..\\b.md", "C:x.md", "x.exe"]) assert.match(go(brief({ may_change: ["a.md", f] })), /not a file this crew looks after/, f);
  assert.match(go(brief({ may_change: ["b.md"] })), /not in may_change/);
  assert.match(go(brief({ lane: "anything" })), /lane must be one of/);
  assert.match(go(brief({ goal: "word ".repeat(180) })), /The limit is 180/);
  assert.match(checkPlan({ decision: "ask" }, ctx)[0], /"ask" is needed/);
});

test("an outsider can't set a price, and money is always a person's call", () => {
  const rules = { files: ["prices.json"], lanes: ["prices"] }, b = brief({ may_change: ["prices.json"], acceptance: [{ id: "A1", must: "m", file: "prices.json", check: "contains", text: "1" }], facts: [{ id: "F1", claim: "c", source: "ticket", quote: "now $1" }] });
  const go = trusted => checkPlan({ decision: "build", brief: b }, { sources: [{ name: "ticket", text: "Bread is now $1", trusted }], known: () => true, lanes: ["page wording"], reserved: rules }).join(" ");
  assert.match(go(false), /An outsider can ask, but can't set that/); assert.equal(go(true), "");
  assert.match(reservedTopic(b, rules), /reserved list/); assert.match(reservedTopic(brief({ may_change: ["Prices.json"] }), rules), /reserved list/);
  assert.match(reservedTopic(brief({ goal: "Offer a refund" }), rules), /refund/);
  assert.equal(reservedTopic(brief(), rules), null);
});

test("a reviewer must show what it saw", () => {
  const rec = { brief: brief(), after: { "a.md": "Open at 7am" } };
  assert.deepEqual(checkReview({ verdict: "pass", saw: [{ test: "A1", quote: "at 7am" }], problems: [] }, rec), []);
  assert.match(checkReview({ verdict: "pass", saw: [], problems: [] }, rec)[0], /must quote what it saw/);
  assert.match(checkReview({ verdict: "pass", saw: [{ test: "A1", quote: "at 9am" }], problems: [] }, rec)[0], /not in the result/);
  assert.match(checkReview({ verdict: "fix", saw: [], problems: [] }, rec)[0], /at least one problem/);
});

test("the cost sum is right, and a refused reserve touches neither account", () => {
  const p = { usd_per_million_input: 4, usd_per_million_output: 20 };
  assert.equal(actual(p, { input_tokens: 1000, output_tokens: 500 }), 0.014);
  assert.ok(worstCase(p, "x".repeat(4000), 500) > 0.014);
  const a = { calls: 0, spent_usd: 0 }, b = { calls: 0, spent_usd: 0.9 };
  assert.throws(() => reserve([{ state: a, max_calls: 9, ceiling_usd: 1, name: "ticket" }, { state: b, max_calls: 9, ceiling_usd: 1, name: "run" }], 0.2), CeilingError);
  assert.equal(a.calls, 0); assert.equal(b.calls, 0);
});

test("the breaker opens at two different tickets, lets one through after six hours, and shuts again if it fails", () => {
  let b = breaker.fail(undefined, { ticket: "T-1", at: "2026-12-07T08:00" });
  b = breaker.fail(b, { ticket: "T-1", at: "2026-12-07T08:01" }); assert.equal(breaker.ask(b, "2026-12-07T08:02", "T-3"), "closed", "one ticket failing twice is one failure");
  b = breaker.fail(b, { ticket: "T-2", at: "2026-12-07T09:00" });
  assert.equal(breaker.ask(b, "2026-12-07T14:59", "T-3"), "open"); assert.equal(breaker.ask(b, "2026-12-07T15:00", "T-3"), "trial");
  b = breaker.startTrial(b, "T-3"); assert.equal(breaker.ask(b, "2026-12-07T15:01", "T-4"), "open"); assert.equal(breaker.ask(b, "2026-12-07T15:01", "T-3"), "trial");
  b = breaker.fail(b, { ticket: "T-3", at: "2026-12-07T15:02" }); assert.equal(breaker.ask(b, "2026-12-07T20:00", "T-4"), "open"); assert.equal(breaker.ask(b, "2026-12-07T21:02", "T-4"), "trial");
  assert.ok(!breaker.gaveUp(b)); const twice = breaker.fail(breaker.startTrial(b, "T-4"), { ticket: "T-4", at: "2026-12-07T21:03" }); assert.ok(breaker.gaveUp(twice)); assert.equal(breaker.ask(twice, "2026-12-20T08:00", "T-4"), "open", "after two failed trials only a person can open it"); assert.equal(breaker.ask(breaker.fixed(twice), "2026-12-20T08:00", "T-4"), "trial");
  assert.equal(breaker.ask(breaker.fixed(b), "2026-12-07T15:03", "T-4"), "trial"); assert.equal(breaker.ask(undefined, "2026-12-07T15:03", "T-4"), "closed");
});

test("one sighting is a note, three a guideline, five a rule, and taste stops at guideline", () => {
  const climb = taste => { let l = [], seen = []; for (let i = 1; i <= 6; i++) { l = see(l, { cause: "c", text: "t", ticket: `T-${i}`, at: "d", taste }).lessons; seen.push(level(l[0])); } return seen; };
  assert.deepEqual(climb(false), ["note", "note", "guideline", "guideline", "rule", "rule"]);
  assert.deepEqual(climb(true), ["note", "note", "guideline", "guideline", "guideline", "guideline"]);
  assert.equal(level({ sightings: [1, 2, 3, 4, 5, 6], exceptions: ["T-9"] }), "guideline");
  const one = see([], { cause: "c", text: "t", ticket: "T-1", at: "d" }).lessons; assert.equal(see(one, { cause: "c", text: "t", ticket: "T-1", at: "d" }).lessons[0].sightings.length, 1);
});

test("a check sleeps until its lesson is a rule, and a rule with no check is named", () => {
  const l = (cause, n) => ({ cause, text: "t", sightings: Array(n).fill({}), exceptions: [] });
  assert.equal(rulesOn([l("hours_not_readable", 4)]).length, 0); assert.equal(rulesOn([l("hours_not_readable", 5)]).length, 1);
  assert.deepEqual(rulesWithoutCheck([l("something_else", 5), l("hours_not_readable", 5)]), ["something_else"]);
  const c = CHECKS.hours_not_readable.build; assert.equal(c({ after: { "hours.json": '{"mon":"7am"}' } }).length, 1); assert.equal(c({ after: { "hours.json": '{"mon":"07:00-12:00","tue":"closed"}' } }).length, 0); assert.equal(c({ after: { "hours.json": "{" } }).length, 1);
});

test("only one worker can hold a claim, and a dead worker's claim is taken over", t => {
  const f = path.join(temp(t), "claims", "T-1.json"), a = tryLock(f);
  assert.ok(a.holds()); assert.equal(tryLock(f), null);
  a.release(); const b = tryLock(f); assert.ok(b); b.release();
  fs.writeFileSync(f, JSON.stringify({ pid: 2 ** 22 + 12345, token: "x" })); const c = tryLock(f); assert.ok(c, "its owner is gone"); c.release();
  const old = tryLock(f); fs.utimesSync(f, new Date(0), new Date(0)); const d = tryLock(f, {}, { leaseMinutes: 60 }); assert.ok(d); assert.equal(old.holds(), false, "the slow worker can tell that it lost the claim"); old.release(); assert.ok(d.holds(), "and it can't remove the new one");
});

test("three kinds of source come out as one shape, oldest first, and nothing from the future", () => {
  const all = fetchTickets(path.join(KIT, "data/tickets"), "2026-12-07T08:00");
  assert.equal(all.length, 12); assert.deepEqual([...new Set(all.map(x => x.source))].sort(), ["calendar", "email", "staff form"]);
  assert.deepEqual(all.map(x => x.received), all.map(x => x.received).sort());
  assert.ok(all.filter(x => x.source === "email").every(x => x.trusted === false));
});

test("the health check reads hours, prices and links", () => {
  const ok = { "hours.json": '{"mon":"closed"}', "prices.json": '{"loaf":9}', "index.md": "[a](pages/a.md)", "pages/a.md": "hi" };
  assert.deepEqual(health(ok), []);
  assert.match(health({ ...ok, "hours.json": '{"mon":"noon"}' })[0], /can't read/); assert.match(health({ ...ok, "prices.json": '{"loaf":0}' })[0], /no real price/);
  const gone = { ...ok }; delete gone["pages/a.md"]; assert.match(health(gone)[0], /isn't there/);
});
