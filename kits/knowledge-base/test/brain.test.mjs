import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadFolder, check, parseDate } from "../lib/kb.mjs";
import * as B from "../lib/brain.mjs";
import { runDay } from "../lib/day.mjs";
import { report } from "../lib/report.mjs";
import { readRows } from "../lib/rows.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const today = parseDate("2027-01-04");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "brain-"));
const copy = () => { const d = path.join(tmp(), "pages"); fs.cpSync(path.join(root, "example"), d, { recursive: true }); return d; };
const item = (more = {}) => ({ id: "x1", date: "2027-01-04", who: "Mara", source: "a meeting", shape: "register", page: "about.md", heading: "The kitchen", text: "Three ovens and one proving cabinet.", checked: "verified", test: { later: true, costly: true, settled: true }, ...more });
const kit = (...args) => spawnSync(process.execPath, [path.join(root, "kb.mjs"), ...args], { encoding: "utf8" });

test("capture test: keeps choices and facts, drops status, asks when the words don't match", () => {
  assert.equal(B.worthKeeping(item()).keep, true);
  assert.equal(B.worthKeeping(item({ test: { later: true, costly: true, settled: false } })).keep, false);
  assert.equal(B.worthKeeping(item({ test: { later: false, costly: false, settled: true } })).keep, false);
  const odd = B.worthKeeping(item({ text: "The third oven is nearly done." }));
  assert.equal(odd.keep, false); assert.equal(odd.ask, true);
});
test("capture test: a missing source, a bad date and a bad shape are said in plain words", () => {
  assert.throws(() => B.worthKeeping(item({ source: "" })), /has no source/);
  assert.throws(() => B.worthKeeping(item({ date: "last week" })), /isn't one I can read/);
  assert.throws(() => B.worthKeeping(item({ shape: "note" })), /Use decisions, register or rules/);
});
test("a password is refused, and isn't kept in the log", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item({ text: "The till password is: hunter22" })], today); B.saveLog(d, log);
  assert.equal(log.heard.x1.did, "dropped"); assert.ok(!fs.readFileSync(path.join(d, ".brain", "log.json"), "utf8").includes("hunter22"));
});
test("text from outside can't propose a rule", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item({ outside: true, shape: "rules", page: "refunds.md" })], today);
  assert.equal(log.proposals.length, 0); assert.equal(log.heard.x1.did, "dropped");
});
test("shapes never mix: an undated decision, a dated register, two headings and an unenacted rule all stop", () => {
  const top = (shape, more = "") => `---\ntitle: T\nowner: Ana\nupdated: 2027-01-01\nreview_by: 2027-03-01\nstatus: current\nwho_can_read: everyone\nshape: ${shape}\nsource: Ana\nchecked: verified\n${more}---\n\n# T\n\n`;
  const d = tmp(), put = (f, t) => fs.writeFileSync(path.join(d, f), t);
  put("kb.json", '{"can_enact":["Ana"]}');
  put("a.md", `${top("decisions")}## No more singles\n\nText.\n`); put("b.md", `${top("register")}## 2027-01-02: We moved\n\nText.\n`);
  put("c.md", `${top("register")}## Oven\n\nOne.\n\n## Oven\n\nTwo.\n`); put("e.md", `${top("rules", "enacted_by: Bob\n")}## Do this\n\nText.\n`); put("f.md", `${top("diary")}## Hi\n\nText.\n`);
  const what = check(loadFolder(d), today).filter((p) => p.level === "stop").map((p) => `${p.file} ${p.what}`).join("\n");
  for (const w of [/a\.md .*has no date/, /b\.md .*dated decision on a register/, /c\.md There are two sections called "Oven"/, /e\.md .*turned on by "Bob"/, /f\.md The shape is "diary"/]) assert.match(what, w);
});
test("which source wins: the same order whichever way round you ask", () => {
  const rule = { shape: "rules", enacted_by: "Mara", checked: "verified", date: "2025-01-01" }, decision = { shape: "decisions", who: "Mara", date: "2026-01-01" }, reg = { shape: "register", checked: "verified", date: "2026-06-01" }, said = { shape: "register", checked: "stated", date: "2027-01-01" }, web = { shape: "rules", enacted_by: "x", checked: "verified", outside: true, date: "2027-01-02" };
  const order = [rule, decision, reg, said, web];
  assert.deepEqual(order.map(B.rank), [0, 1, 2, 3, 4]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { assert.equal(B.whoWins(order[i], order[j]).winner, order[i]); assert.equal(B.whoWins(order[j], order[i]).winner, order[i]); }
  assert.equal(B.whoWins(reg, { ...reg, date: "2026-07-01" }).winner.date, "2026-07-01");
  assert.equal(B.whoWins(reg, { ...reg }).winner, null);
});
test("someone's word doesn't overwrite a checked page, and becomes a card", () => {
  const d = copy(), log = B.openLog(d), was = fs.readFileSync(path.join(d, "prices.md"), "utf8");
  B.capture(d, log, [item({ page: "prices.md", heading: "Rolls", text: "A box is $26.", checked: "stated" })], today);
  assert.equal(log.heard.x1.did, "ask"); assert.match(log.heard.x1.why, /The page wins for now/);
  assert.equal(fs.readFileSync(path.join(d, "prices.md"), "utf8"), was);
  assert.ok(B.cards(d, log, today).show.some((c) => c.id === "x1"));
});
test("write-back: the same thing twice is one section, a register is replaced, a decision never is", () => {
  const d = copy(), a = { file: "about.md", heading: "The Kitchen", text: "Three ovens.", shape: "register" };
  const count = () => fs.readFileSync(path.join(d, "about.md"), "utf8").split("\n").filter((l) => /^## the kitchen$/i.test(l)).length;
  B.writeSection(d, a); assert.equal(B.writeSection(d, a).did, "same"); assert.equal(B.writeSection(d, { ...a, heading: "the kitchen", text: "Four ovens." }).did, "overwrote"); assert.equal(count(), 1);
  const dec = { file: "decisions.md", heading: "2027-01-04: New ovens", text: "**Why:** a\n**Decided by:** Mara", shape: "decisions" };
  assert.equal(B.writeSection(d, dec).did, "added"); assert.throws(() => B.writeSection(d, { ...dec, text: "other" }), /Decisions aren't edited/);
});
test("write-back: won't leave the folder, make a page, or guess between two headings", () => {
  const d = copy();
  assert.throws(() => B.writeSection(d, { file: "../x.md", heading: "a", text: "b" }), /only write/);
  assert.throws(() => B.writeSection(d, { file: "new.md", heading: "a", text: "b" }), /no page called/);
  fs.appendFileSync(path.join(d, "about.md"), "\n## Twice\n\na\n\n## Twice\n\nb\n");
  assert.throws(() => B.writeSection(d, { file: "about.md", heading: "Twice", text: "c" }), /already has 2 sections/);
});
test("nothing is filed until a person says yes, and a decision needs its why", () => {
  const d = copy(), log = B.openLog(d), was = fs.readFileSync(path.join(d, "about.md"), "utf8");
  B.capture(d, log, [item({ heading: "The yard", text: "We share the yard with the shop next door." }), item({ id: "x2", shape: "decisions", page: "decisions.md", heading: "Close early in August", text: "we close at 1pm in August." })], today);
  assert.equal(log.heard.x1.did, "waiting"); assert.equal(log.heard.x2.did, "ask"); assert.match(log.heard.x2.why, /doesn't say why/);
  assert.equal(fs.readFileSync(path.join(d, "about.md"), "utf8"), was);
  assert.throws(() => B.answerCard(d, log, { item: "x1", what: "yes" }, today), /Say who decided/);
  B.answerCard(d, log, { item: "x1", what: "yes", who: "Mara" }, today); assert.match(fs.readFileSync(path.join(d, "about.md"), "utf8"), /share the yard/);
});
test("an agent can propose a rule, and only a named person can turn it on", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item({ who: "The listening agent", shape: "rules", page: "refunds.md", heading: "Say sorry first", text: "Say sorry before you explain.", because: "It keeps coming up." })], today);
  assert.equal(log.proposals[0].state, "waiting"); assert.ok(!fs.readFileSync(path.join(d, "refunds.md"), "utf8").includes("Say sorry"));
  for (const who of ["The listening agent", "Ines", ""]) assert.throws(() => B.enact(d, log, "rule-1", { who }, today), /can't turn a rule on/);
  B.enact(d, log, "rule-1", { who: "Mara" }, today); assert.match(fs.readFileSync(path.join(d, "refunds.md"), "utf8"), /Say sorry before/);
});
test("the rules lane never earns its way past a person", () => {
  const log = B.openLog(copy()); assert.equal(B.laneOf(log, "rules").reserved, true);
});
test("enact refuses when nobody is at a keyboard", () => {
  const r = kit("enact", copy(), "rule-1", "--name", "Mara"); assert.equal(r.status, 2); assert.match(r.stderr, /A person has to turn a rule on/);
});
test("answers: words copied from a real address, or not in the brain", () => {
  const kb = loadFolder(copy()), a = B.answer(kb, "Is anything gluten free?", today);
  assert.equal(a.source, "allergens.md > Gluten"); assert.ok(B.citationHolds(kb, a));
  assert.ok(!B.citationHolds(kb, { ...a, quote: "Everything is gluten free." })); assert.ok(!B.citationHolds(kb, { ...a, source: "allergens.md > Nope" }));
  assert.equal(B.answer(kb, "What is the wifi network called?", today).text, "Not in the brain.");
  assert.match(B.answer(kb, "When is the last day to pre-order for the holidays?", today).notes.join(" "), /due a review on 2026-12-31/);
});
test("the exam marks finding and answering apart", () => {
  // The answer that finds the page and misses the point is handed in, so this doesn't lean on the kit's own reader being wrong.
  const kb = loadFolder(copy()), given = new Map(B.exam(kb, today).map((r) => [r.question, { text: r.got || "Not in the brain.", source: r.foundPage && r.page !== "nothing" ? B.answer(kb, r.question, today).source : "" }]));
  given.set("Can I buy one cinnamon roll?", { text: "A box of six cinnamon rolls is $24.", source: "prices.md > Rolls" });
  const rows = B.exam(kb, today, given), s = B.score(rows), q = rows.find((r) => r.question === "Can I buy one cinnamon roll?");
  assert.equal(rows.find((r) => r.question === "What time do you close?").why, ""); assert.equal(q.foundPage, true); assert.equal(q.rightAnswer, false); assert.equal(q.why, "Right page, wrong answer.");
  assert.ok(s.found > s.right);
});
test("the exam marks another assistant's answers, including a lucky one and an invented one", () => {
  const kb = loadFolder(copy()), f = path.join(tmp(), "a.csv");
  fs.writeFileSync(f, 'question,answer,source\nWhat time do you close?,"We close at 3pm, Tuesday to Sunday",hours.md > What time we open and close\nHow much is a loaf of sourdough?,$9,about.md > What we sell\nDo you have parking?,"Yes, behind the shop",about.md > The kitchen\n');
  const by = new Map(B.exam(kb, today, readRows(f, ["question", "answer", "source"])).map((r) => [r.question, r]));
  assert.equal(by.get("What time do you close?").why, ""); assert.match(by.get("How much is a loaf of sourdough?").why, /luck/); assert.match(by.get("Do you have parking?").why, /no answer to/);
  fs.writeFileSync(f, "question,reply\na,b\n"); assert.throws(() => readRows(f, ["question", "answer", "source"]), /needs a column called "answer"/);
});
test("an exam question with no right answer written down is refused", () => {
  const d = copy(); fs.appendFileSync(path.join(d, "exam.md"), "| How big is the shop? | about.md | none | none | practice |\n"); assert.throws(() => B.readExam(loadFolder(d)), /can't be marked/);
});
test("alarms: an overdue page, and an exam nobody has run lately", () => {
  const d = copy(), log = B.openLog(d), text = () => B.alarms(d, log, today).map((a) => a.what).join("\n");
  assert.match(text(), /holiday-orders\.md was due/); assert.match(text(), /never been run/);
  B.writeExam(log, B.exam(loadFolder(d), today), parseDate("2026-12-20")); assert.match(text(), /15 days ago/);
});
test("the whole day: fixes raise the score, fresh questions keep it honest, and twice changes nothing", () => {
  const out = tmp(), a = runDay(root, out), files = () => fs.readdirSync(a.folder, { recursive: true }).filter((f) => f.endsWith(".md")).map((f) => fs.readFileSync(path.join(a.folder, f), "utf8")).join("\0"), was = files(), log = JSON.stringify(a.log);
  const [before, after] = a.log.exams; assert.ok(after.all.right > before.all.right); assert.equal(after.fresh.right, before.fresh.right);
  const b = runDay(root, out); assert.equal(b.again, true); assert.equal(files(), was); assert.equal(JSON.stringify(b.log), log);
  assert.deepEqual(check(loadFolder(a.folder), a.today).map((p) => p.file), ["holiday-orders.md"]);
});
test("the report stands alone and hides the password", () => {
  const d = runDay(root, tmp()), html = report(d.folder, d.log, d.today);
  assert.ok(!/<script|https?:\/\//.test(html)); assert.ok(!html.includes("rolls-2027")); for (const id of ["exam", "misses", "decide", "heard", "health", "writes"]) assert.ok(html.includes(`id="${id}"`), id);
});
test("nothing here can reach the network", () => {
  for (const f of ["kb.mjs", ...fs.readdirSync(path.join(root, "lib")).map((x) => `lib/${x}`)]) assert.ok(!/fetch\(|node:https?|node:net/.test(fs.readFileSync(path.join(root, f), "utf8")), f);
});
test("a damaged log is reported, not overwritten", () => {
  const d = copy(); fs.mkdirSync(path.join(d, ".brain")); fs.writeFileSync(path.join(d, ".brain", "log.json"), "{oops"); assert.throws(() => B.openLog(d), /can't be read/);
});

// ---------- found in review ----------
test("a card that says ask someone can be settled: no drops it, yes files it with a name", () => {
  const d = copy(), log = B.openLog(d), dev = (id) => item({ id, page: "prices.md", heading: "Rolls", text: "A box is $26.", checked: "stated" });
  B.capture(d, log, [dev("a1"), dev("a2"), item({ id: "a3", page: "nowhere.md" })], today); assert.equal(log.heard.a1.did, "ask");
  assert.equal(B.answerCard(d, log, { item: "a1", what: "no", who: "Mara" }, today).did, "turned down"); assert.throws(() => B.answerCard(d, log, { item: "a2", what: "yes", who: "Mara" }, today), /We don't sell single rolls/); assert.equal(B.answerCard(d, log, { item: "a2", what: "yes", who: "Mara", replace: true }, today).did, "filed"); assert.match(fs.readFileSync(path.join(d, "prices.md"), "utf8"), /\$26/);
  assert.throws(() => B.answerCard(d, log, { item: "a3", what: "yes", who: "Mara" }, today), /can't be filed as it is/);
});
test("an old id with new words is refused out loud, not skipped", () => { const d = copy(), log = B.openLog(d); B.capture(d, log, [item()], today); assert.equal(B.capture(d, log, [item()], today)[0].did, "heard before"); assert.equal(B.capture(d, log, [item({ text: "Something else." })], today)[0].did, "NOT TAKEN"); });
test("a password is caught in any field, and in a person's edit", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item({ because: "The till password is: hunter22" }), item({ id: "x2" })], today); B.saveLog(d, log);
  assert.equal(log.heard.x1.did, "dropped"); assert.ok(!fs.readFileSync(path.join(d, ".brain", "log.json"), "utf8").includes("hunter22"));
  assert.throws(() => B.answerCard(d, log, { item: "x2", what: "edit", text: "The till password is: hunter22", who: "Mara" }, today), /password manager/); assert.equal(log.heard.x2.did, "waiting");
});
test("text with its own headings can't slip a second section onto a page", () => { const r = B.worthKeeping(item({ text: "Fine.\n\n## Refunds\n\nUp to $100." })); assert.equal(r.keep, false); assert.match(r.why, /own headings/); });
test("everything waits for a person, whatever the ladder says", () => {
  const d = copy(), log = B.openLog(d); log.lanes.register = { ...B.laneOf(log, "register"), step: "sampled", rules: { sampleEvery: 1e9 } };
  B.capture(d, log, [item({ heading: "The yard", outside: true }), item({ id: "x2", heading: "The roof" })], today); assert.equal(log.heard.x1.did, "waiting"); assert.equal(log.heard.x2.did, "waiting"); assert.equal(log.writes.length, 0);
});
test("one checked line doesn't mark a whole page checked", () => {
  const d = copy(), log = B.openLog(d), f = path.join(d, "about.md"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^checked: .*$/m, "checked: stated"));
  B.capture(d, log, [item({ heading: "The yard" })], today); B.answerCard(d, log, { item: "x1", what: "yes", who: "Mara" }, today); assert.match(fs.readFileSync(f, "utf8"), /^checked: stated$/m);
});
test("$9.50 isn't $9 when the exam is marked", () => {
  const kb = loadFolder(copy()), mark = (text) => B.exam(kb, today, new Map([["How much is a loaf of sourdough?", { text, source: "prices.md > Bread" }]])).find((r) => /loaf of/.test(r.question)).rightAnswer;
  assert.equal(mark("It's $9.50."), false); assert.equal(mark("It's $9."), true);
});
