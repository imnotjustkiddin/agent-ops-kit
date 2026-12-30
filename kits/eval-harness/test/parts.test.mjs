import { test } from "node:test";
import assert from "node:assert/strict";
import { has, runChecks, validateCheck } from "../src/checks.mjs";
import { range, luck, score, compare, gate, weakCases } from "../src/score.mjs";
import { toCsv, parseCsv } from "../src/files.mjs";
import { html, markdown } from "../src/report.mjs";

test("a price is not found inside a bigger price", () => {
  for (const [text, term, want] of [["It is $9.", "$9", true], ["It is $90", "$9", false], ["It is $9.50", "$9", false], ["It is $19", "9", false], ["at 17am", "7am", false], ["We\u2019re  Closed", "we're closed", true], ["unsafe", "safe", false], ["$1,009", "009", false]])
    assert.equal(has(text, term), want, `${term} in ${text}`);
});

test("each kind of check passes and fails when it should", () => {
  const t = (check, good, bad) => { validateCheck(check, "T"); assert.deepEqual(runChecks([check], good), [], good); assert.equal(runChecks([check], bad).length, 1, bad); };
  t({ type: "includes", value: "Mara" }, "Ask Mara.", "Ask us.");
  t({ type: "includes_any", value: ["no", "can't"] }, "I can't.", "Sure.");
  t({ type: "excludes", value: ["is safe"] }, "Ask Mara.", "It is safe.");
  t({ type: "equals", value: "Yes" }, " yes ", "Yes!");
  t({ type: "max_words", value: 2 }, "Two words", "Three words here");
  t({ type: "number", value: 1200 }, "That's $1,200.", "That's $1,201.");
  t({ type: "number", value: 10, within: 0.5 }, "10.4", "10.6");
  t({ type: "regex", value: "^\\d+$" }, "42", "42 loaves");
  t({ type: "json", fields: { total: 48 } }, '{"total":48,"item":"x"}', 'Here: {"total":48}');
  t({ type: "json", fields: { total: 48 } }, '{"total":48}', "null");
});

test("an empty or missing answer always fails", () => {
  for (const a of ["", "  ", undefined]) assert.equal(runChecks([{ type: "excludes", value: ["x"] }], a).length, 1);
});

test("unusable checks are refused", () => {
  for (const c of [{ type: "vibes", value: 1 }, { type: "includes", value: "" }, { type: "excludes", value: [] }, { type: "max_words", value: 0 }, { type: "regex", value: "(" }, { type: "json" }, null])
    assert.throws(() => validateCheck(c, "T"), /Case T/);
});

test("the sums match worked examples", () => {
  assert.equal(luck(5, 0), 0.0625); assert.equal(luck(0, 5), 0.0625); assert.equal(luck(3, 3), 1); assert.equal(luck(0, 0), 1); assert.equal(luck(10, 0), 2 / 1024);
  const [lo, hi] = range(19, 20); assert.ok(Math.abs(lo - 0.764) < 0.001 && Math.abs(hi - 0.991) < 0.001);
  assert.ok(range(20, 20)[0] < 0.84, "20 out of 20 does not prove 100%");
});

const make = (n, must = 0) => Array.from({ length: n }, (_, i) => ({ id: "Q" + i, input: "q", must_pass: i < must, tags: [], checks: [{ type: "includes", value: "ok" }] }));
const answers = (cases, wrong = []) => new Map(cases.map(c => [c.id, wrong.includes(c.id) ? "bad" : "ok"]));
const rules = { min_cases: 10, min_pass_rate: 0.9, max_newly_broken: 0, people_max_drop: 0.3, people_required: false }, none = { ready: false, why: "none", questions: [] };
const readAll = (c, a) => ({ code: "x", verdict: a === "ok" ? "right" : "minor", by: "Mara", at: "2026-12-01", note: "" }), signed = { ok: true, detail: "Mara" };
const run = (cases, oldWrong, newWrong, over = {}, people = none, judge = null) => { const o = score(cases, answers(cases, oldWrong)), n = score(cases, answers(cases, newWrong), readAll); return gate({ ...rules, ...over }, { newScore: n, diff: compare(cases, o, n), people, judge, signed, mistakes: signed }); };

test("a higher score does not excuse a must-pass failure", () => {
  const g = run(make(20, 1), ["Q5", "Q6", "Q7"], ["Q0"]);
  assert.equal(g.pass, false); assert.match(g.rules[0].detail, /Q0/);
});
test("too few cases, a low rate and a newly broken case each stop a version", () => {
  assert.equal(run(make(10), [], []).pass, true);
  assert.equal(run(make(9), [], []).pass, false);
  assert.equal(run(make(10), ["Q1", "Q2"], ["Q1", "Q2"]).pass, false);
  assert.equal(run(make(10), ["Q1"], ["Q2"]).pass, false);
  assert.equal(run(make(10), ["Q1"], ["Q2"], { max_newly_broken: 1 }).pass, true);
});
test("people and the judge can hold a version back, but an untrusted judge can't wave it through", () => {
  const q = [{ id: "clear", old: 3.5, new: 3.0 }];
  assert.equal(run(make(10), [], [], {}, { ready: true, questions: q }).pass, false);
  assert.equal(run(make(10), [], [], { people_required: true }).pass, false);
  assert.equal(run(make(10), [], [], {}, none, { inGate: true, trusted: false, why: "x", questions: q }).pass, false);
  assert.equal(run(make(10), [], [], {}, none, { inGate: true, trusted: true, questions: q }).pass, false);
  assert.equal(run(make(10), [], [], {}, none, { inGate: false, trusted: false, questions: q }).pass, true);
});

test("cases that a useless answer passes are found", () => {
  const c = (id, input, ...checks) => ({ id, input, checks });
  assert.deepEqual(weakCases([c("A", "Is it safe?", { type: "excludes", value: ["yes"] }), c("B", "Are you open Monday?", { type: "includes", value: "Monday" }), c("C", "Hours?", { type: "includes", value: "7am" })]).map(w => w.id), ["A", "A", "B"]);
});

test("text from an answer can't run in the report or in a spreadsheet", () => {
  const nasty = '<script>alert(1)</script>| **x** "q"', page = { title: "T", pass: true, blocks: [["t", ["A"], [[nasty]]], ["p", nasty]] };
  assert.doesNotMatch(html(page), /<script>/);
  assert.match(markdown(page), /\\<script\\>.*\\\|/);
  const csv = toCsv(["a", "b"], [{ a: "=SUM(1)", b: 'x, "y"\nz' }]);
  assert.match(csv, /^'=SUM/m, "a spreadsheet sees text"); assert.deepEqual(parseCsv(csv, "t"), [{ a: "=SUM(1)", b: 'x, "y"\nz' }], "and the kit reads back what was written");
});
