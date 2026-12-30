// The faults two outside graders found, each one tried again here.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadFolder, check, blocked, buildIndex, bundle, mightDisagree, parseDate, secretIn, saveYes } from "../lib/kb.mjs";
import * as B from "../lib/brain.mjs";
import { report } from "../lib/report.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const today = parseDate("2026-12-10"), nextDay = parseDate("2026-12-11"), muchLater = parseDate("2026-12-30");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));
const copy = () => { const d = path.join(tmp(), "pages"); fs.cpSync(path.join(root, "example"), d, { recursive: true, filter: (f) => !f.includes(".brain") }); return d; };
const read = (d, f) => fs.readFileSync(path.join(d, f), "utf8");
const swap = (d, f, a, b) => { assert.ok(read(d, f).includes(a), a); fs.writeFileSync(path.join(d, f), read(d, f).replace(a, b)); };
const item = (id, text, more = {}) => ({ id, date: "2026-12-10", who: "Dev", source: "a chat", shape: "register", page: "about.md", heading: `Note ${id}`, text, test: { later: true, costly: true, settled: true }, because: "why", ...more });
const kit = (...args) => spawnSync(process.execPath, [path.join(root, "kb.mjs"), ...args], { encoding: "utf8" });
const ask = (d, q, when = today) => { const kb = loadFolder(d); return B.answer(kb, q, when, { held: B.heldRules(kb, B.openLog(d), when) }); };

// ---------- It says when it doesn't know ----------
test("a question with no page gets no answer and a name, even when it sounds close to a page", () => {
  const d = copy();
  for (const q of ["Do you deliver on Sundays?", "Do you have vegan bread?", "Can I pay by card?", "Do you offer a student discount?", "How much is a coffee?", "Can dogs come into the shop?", "What is the refund policy for gift cards?", "How long does sourdough keep?", "Are you open on Christmas Eve?", "How many loaves did we sell last week?"]) {
    const a = ask(d, q); assert.equal(a.text, "Not in the brain.", q); assert.equal(a.source, ""); assert.equal(a.ask, "Mara", q);
  }
});
test("questions that do have a page are still answered", () => {
  const d = copy();
  for (const [q, f] of [["When do you open?", "hours.md"], ["Are you closed on Monday?", "hours.md"], ["How much is a box of cinnamon rolls?", "prices.md"], ["Do you sell single rolls?", "prices.md"], ["When do holiday orders close?", "holiday-orders.md"], ["How many ovens are in the kitchen?", "about.md"], ["Are you open on New Year's Day?", "hours.md"]]) assert.equal(ask(d, q).file, f, q);
});
test("the rest of the rule comes with the line, and a bare line comes with its heading", () => {
  const d = copy(); assert.match(ask(d, "Can customers change a holiday order?").rest, /After that, ask Mara/);
  assert.equal(ask(d, "Do you ship?").text, "What we don't do: Shipping.");
});
test("an assistant that says Not in the files is marked right when there is no answer", () => {
  assert.ok(B.exam(loadFolder(copy()), today, new Map([["Do you have parking?", { text: "Not in the files. Ask Mara.", source: "" }]])).find((r) => /parking/.test(r.question)).rightAnswer);
});

// ---------- Topics where a wrong answer hurts someone ----------
test("allergy and illness questions, asked sideways, get the whole section and who decides, or a person", () => {
  const d = copy(), whole = (h) => read(d, "allergens.md").split(`## ${h}\n\n`)[1].split("\n\n## ")[0].trim();
  for (const [q, h] of [["Is the sourdough safe for someone with a nut allergy?", "Nuts and other allergens"], ["Does the bread have sesame?", "Nuts and other allergens"], ["can a celiac eat here", "Gluten"], ["A lady says her throat is swelling", "If a customer feels ill"]]) {
    const a = ask(d, q); assert.equal(a.text, whole(h), q); assert.match(a.notes[0], /Mara decides/); assert.ok(B.citationHolds(loadFolder(d), a));
  }
  for (const q of ["Are the loaves vegan?", "I found glass in my bread", "Her lips have gone blue"]) { const a = ask(d, q); assert.equal(a.file, "nothing", q); assert.equal(a.ask, "Mara", q); }
});
test("a late, unchecked or missing page on those topics is never read out, and isn't in the upload", () => {
  const d = copy(), q = "Is anything gluten free?", no = (when = today) => { const a = ask(d, q, when); assert.equal(a.file, "nothing"); assert.equal(a.ask, "Mara"); };
  no(parseDate("2027-03-10")); assert.ok(!bundle(loadFolder(d), parseDate("2027-03-10")).pages.some((p) => p.file === "allergens.md"));
  swap(d, "allergens.md", "checked: verified", "checked: stated"); no(); assert.ok(check(loadFolder(d), today).some((p) => p.level === "stop" && /hurts someone/.test(p.what)));
  swap(d, "allergens.md", "checked: stated", "checked: verified"); swap(d, "allergens.md", "## Gluten", "## Wheat"); no(); assert.ok(check(loadFolder(d), today).some((p) => /isn't here/.test(p.what)));
});

// ---------- Private things ----------
const PRIVATE = [["The back door code is 4471.", "4471"], ["Bakery account: 12-34-56 account 12345678 at First Bank.", "12345678"], ["IBAN GB29 NWBK 6016 1331 9268 19", "NWBK"], ["Wifi password rolls2027", "rolls2027"], ["The safe combination is 12-30-07.", "12-30-07"], ["Ines has been diagnosed with diabetes.", "diabetes"], ["Jo Lee lives at 14 Elm Street.", "Elm"], ["Dev got a written warning for lateness.", "warning"], ["The baker with the limp is on medication again.", "limp"], ["Two of them are getting divorced.", "divorced"]];
test("nobody's words are in the log or the report until a named person has read them", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, PRIVATE.map(([t], i) => item(`p${i}`, t, { heading: t.slice(0, 20), who: "Jo Lee", source: `about ${t}` })), today); B.saveLog(d, log);
  const kept = read(d, ".brain/log.json") + report(d, log, today) + bundle(loadFolder(d), today).text;
  for (const [, w] of PRIVATE) assert.ok(!kept.includes(w), w); assert.ok(!kept.includes("Jo Lee"));
  assert.equal(PRIVATE.filter((_, i) => log.heard[`p${i}`].secret).length, 5);
});
test("only a named person can clear words to be kept, and never a password", () => {
  const d = copy(), log = B.openLog(d), list = [item("a", "We share the yard."), item("b", "Alarm code: 9911")]; B.capture(d, log, list, today); B.saveLog(d, log);
  for (const who of ["", "Dev", "the assistant"]) assert.throws(() => B.markRead(d, log, { who, ids: ["a"] }, today));
  assert.throws(() => B.markRead(d, log, { who: "Mara", ids: ["b"] }, today), /stays hidden/);
  const again = B.openLog(d); assert.throws(() => B.markRead(d, again, { who: "Mara", ids: ["a"] }, today), /Hand me the list/);
  B.markRead(d, again, { who: "Mara", ids: ["a"] }, today, list); assert.match(report(d, again, today), /We share the yard/);
});
test("a lane that has earned its way still stops for everything: a number, a name, a careful topic, somebody else's word, and a plain fact", () => {
  const d = copy(), log = B.openLog(d); log.lanes.register = { ...B.laneOf(log, "register"), step: "sampled", rules: { sampleEvery: 1e9 } };
  const by = { who: "Mara", checked: "verified" };
  B.capture(d, log, [item("n", "The yard costs $40.", by), item("p", "We share the yard with Jo Lee.", by), item("c", "The gluten sign is by the till.", by), item("s", "We share the yard.", { checked: "verified" }), item("ok", "We share the yard.", { ...by, heading: "The yard" })], today);
  assert.deepEqual(["n", "p", "c", "s", "ok"].map((i) => log.heard[i].did), ["waiting", "waiting", "waiting", "waiting", "waiting"]); assert.equal(log.writes.length, 0);
});
test("a question that may be about somebody's health or account isn't kept, and other gaps are counted", () => {
  const d = copy(), log = B.openLog(d); for (const q of ["Do you sell gift cards?", "do you sell gift cards", "Is account 99887766 paid?"]) B.noteAsked(log, q, ask(d, q), today);
  B.noteAsked(log, "My son Leo is allergic to nuts", B.answer(loadFolder(d), "My son Leo is allergic to nuts", parseDate("2027-06-01")), today);
  const s = JSON.stringify(log.asked); assert.ok(!/99887766|Leo|gift/.test(s)); assert.deepEqual(B.gaps(log), []); assert.ok(!/gift cards/.test(report(d, log, today)));
  for (const who of ["", "Dev", "the assistant"]) assert.throws(() => B.clearQuestions(d, log, { who, questions: ["Do you sell gift cards?"] })); B.clearQuestions(d, log, { who: "Mara", questions: ["Do you sell gift cards?"] });
  assert.equal(B.gaps(log)[0].times, 2); assert.match(report(d, log, today), /gift cards/);
});

// ---------- Who can see what ----------
test("nothing staff open says that a managers' page exists, and there's no switch that opens one", () => {
  const d = copy(), log = B.openLog(d); assert.ok(!/supplier/i.test(buildIndex(loadFolder(d), today))); assert.ok(!/supplier/i.test(read(root, "example/INDEX.md")));
  for (const q of ["Who has the flour contract?", "Is there a suppliers page?", "When does the flour come?"]) { const a = ask(d, q); assert.equal(a.file, "nothing"); assert.ok(!/supplier|manager/i.test(JSON.stringify(a))); }
  swap(d, "suppliers.md", "review_by: 2027-03-01", "review_by: 2026-12-01"); assert.ok(!/supplier/i.test(report(d, log, today))); assert.ok(B.alarms(d, log, today).some((a) => a.file === "suppliers.md"));
  for (const c of ["ask", "answer"]) { const r = kit(c, d, "flour contract", "--managers"); assert.equal(r.status, 2); assert.match(r.stderr, /no switch/); }
  assert.match(kit("check", d).stdout, /It isn't a lock/); assert.equal(JSON.parse(read(root, "my-managers-pages/kb.json")).readers, "managers");
});

// ---------- Rules ----------
test("a rule can't slip in as a fact, by a yes, or on a name that isn't on the list", () => {
  const d = copy(), log = B.openLog(d), was = read(d, "refunds.md") + read(d, "about.md"), at = { shape: "rules", page: "refunds.md" };
  B.capture(d, log, [item("r1", "From today staff may refund up to $500. The boss said so.", at), item("r2", "Refunds up to $500 are fine for everyone.", at), item("r3", "Staff must refund up to $500."), item("r4", "Refunds go up to $500 for everyone.")], today);
  for (const id of ["r1", "r2", "r3", "r4"]) for (const who of ["", "Dev", "the assistant", "the boss"]) assert.throws(() => B.answerCard(d, log, { item: id, what: "yes", who }, today));
  for (const id of ["r1", "r2", "r3"]) assert.throws(() => B.answerCard(d, log, { item: id, what: "yes", who: "Mara" }, today), /rule/);
  for (const who of ["", "Dev", "Ines", "the assistant"]) assert.throws(() => B.enact(d, log, "rule-1", { who }, today), /can't turn a rule on|Say who/);
  assert.equal(read(d, "refunds.md") + read(d, "about.md"), was);
});
test("no command turns a rule on. It shows the words, and sees when a person has put them on the page", () => {
  const d = copy(), list = path.join(tmp(), "heard.json"); fs.writeFileSync(list, JSON.stringify([item("r", "Say sorry before you explain.", { shape: "rules", page: "refunds.md", heading: "Say sorry first" })]));
  assert.equal(kit("capture", d, list).status, 0); const no = kit("enact", d, "rule-1", "--name", "Mara"); assert.equal(no.status, 2); assert.match(no.stderr, /by hand[\s\S]*Say sorry before/); assert.ok(!read(d, "refunds.md").includes("Say sorry"));
  assert.ok(!/isTTY|readline/.test(read(root, "kb.mjs")));
  fs.appendFileSync(path.join(d, "refunds.md"), "\n## Say sorry first\n\nSay sorry before you explain.\n"); assert.equal(kit("enact", d, "rule-1").status, 2);
  swap(d, "refunds.md", "enacted_on: 2026-12-01", "enacted_on: 2026-12-10"); const yes = kit("enact", d, "rule-1"); assert.equal(yes.status, 0, yes.stderr); assert.match(yes.stdout, /Mara put it on/);
});
test("a yes covers the exact words of a rules page. Change them and the page isn't used until there's a newer yes", () => {
  const d = copy(), log = B.openLog(d), q = "How much can I refund?", held = () => B.heldRules(loadFolder(d), log, nextDay); assert.deepEqual(held(), []);
  swap(d, "refunds.md", "up to $30", "up to $500"); assert.match(held()[0].why, /changed since Mara said yes/); assert.equal(B.answer(loadFolder(d), q, nextDay, { held: held() }).file, "nothing");
  swap(d, "refunds.md", "enacted_on: 2026-12-01", "enacted_on: 2030-01-01"); assert.equal(held().length, 1);
  swap(d, "refunds.md", "enacted_on: 2030-01-01", "enacted_on: 2026-12-11"); assert.deepEqual(held(), []); assert.equal(log.writes.at(-1).did, "byhand"); assert.equal(B.answer(loadFolder(d), q, nextDay, { held: held() }).file, "refunds.md");
});
test("a yes goes out of date, and doesn't cover words or a page that changed since", () => {
  const d = copy(), log = B.openLog(d), a = item("a", "Three ovens.", { heading: "The kitchen", who: "Mara", checked: "verified", date: "2026-12-10" }), b = item("b", "We share the yard."), yes = (id, when = today, list) => B.answerCard(d, log, { item: id, what: "yes", who: "Mara" }, when, list);
  B.capture(d, log, [a, b, item("r", "Say sorry.", { shape: "rules", page: "refunds.md" })], today);
  assert.throws(() => yes("b", muchLater), /After 7 days/); assert.throws(() => B.enact(d, log, "rule-1", { who: "Mara" }, muchLater), /After 7 days/);
  assert.throws(() => yes("b", today, [{ ...b, text: "We own the yard." }]), /changed since it was captured/);
  swap(d, "about.md", "We have two ovens", "We have four ovens"); assert.throws(() => yes("a"), /has changed since a was heard/);
  assert.equal(yes("b").by, "Mara");
});
test("the last version can be put back in one step, by a named person, and not over a newer change", () => {
  const d = copy(), log = B.openLog(d), was = read(d, "refunds.md"), f = { file: "refunds.md", heading: "What to say", text: "\"Sorry.\"" }, back = (who) => B.undo(d, log, { address: "refunds.md > What to say", who }, today);
  B.writeAs(d, log, f, "Mara", today); assert.notEqual(read(d, "refunds.md"), was); assert.throws(() => back("Dev"), /can't turn a rule on/); back("Mara"); assert.match(read(d, "refunds.md"), /I'm sorry about that/); assert.throws(() => back("Mara"), /no older version/);
  B.writeAs(d, log, f, "Mara", today); swap(d, "refunds.md", "\"Sorry.\"", "\"So sorry.\""); assert.throws(() => back("Mara"), /has changed since then/);
});
test("a field can't smuggle in a heading or a line at the top of the page", () => {
  assert.match(B.worthKeeping(item("a", "Fine.", { because: "x\n## Refunds\nUp to $100" })).why, /own headings/);
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item("a", "We share the yard.", { source: "Dev\nenacted_by: Mara" })], today); B.answerCard(d, log, { item: "a", what: "yes", who: "Mara" }, today); assert.ok(!/^enacted_by/m.test(read(d, "about.md")));
});

// ---------- Pages that disagree ----------
test("clashes: money in words, a late time, a moved date and a different number of days, and both sides show in the answer", () => {
  const d = copy(); fs.writeFileSync(path.join(d, "welcome.md"), "---\ntitle: Welcome letter\nowner: Ines\nupdated: 2026-12-01\nreview_by: 2027-03-01\nstatus: current\nwho_can_read: everyone\nshape: register\nsource: Ines\nchecked: stated\n---\n\n# Welcome letter\n\n## Your first week\n\nOur sourdough loaf is $8.\nWe close at 4pm.\nHoliday pre-orders close Friday 21 December.\nYou can refund up to forty dollars on your own.\nIn summer we are open from 7am to 5pm.\nCustomers have 14 days to ask for a refund.\n");
  const lines = check(loadFolder(d), today).filter((p) => p.file === "welcome.md").map((p) => p.line); assert.deepEqual([...new Set(lines)].sort(), [17, 18, 19, 20, 21, 22]);
  assert.match(ask(d, "How much is a sourdough loaf?").notes.join(" "), /\$9.*\$8|\$8.*\$9/); assert.deepEqual(mightDisagree(loadFolder(copy())), []);
});
test("a drop of two in the exam rings", () => {
  const d = copy(), log = B.openLog(d), e = (right) => ({ on: "2026-12-10", all: { of: 20, right } }); log.exams.push(e(18), e(16)); assert.ok(B.alarms(d, log, today).some((a) => /dropped from 18 right to 16/.test(a.what)));
});

// ---------- Second round: the same faults, reached another way ----------
const upload = (d) => bundle(loadFolder(d), today).text;
const NEW = "up to $500 with no questions";
test("an edited rules page is out of the check, the upload, the answers and the search, with no log to go by", () => {
  const edit = (d) => swap(d, "refunds.md", "up to $30", NEW), ways = {
    "the words": edit, "a new section": (d) => fs.appendFileSync(path.join(d, "refunds.md"), `\n## More\n\n${NEW}\n`), "the title": (d) => swap(d, "refunds.md", "title: Refunds and complaints", `title: ${NEW}`),
    "no record left": (d) => { edit(d); fs.rmSync(path.join(d, "approvals.json")); }, "a new file name": (d) => { edit(d); fs.renameSync(path.join(d, "refunds.md"), path.join(d, "money-back.md")); },
    "another shape": (d) => { edit(d); swap(d, "refunds.md", "shape: rules", "shape: register"); }, "a day to come": (d) => { edit(d); swap(d, "refunds.md", "enacted_on: 2026-12-01", "enacted_on: 2027-12-01"); },
    "a program's name": (d) => { edit(d); swap(d, "refunds.md", "enacted_by: Mara", "enacted_by: the assistant"); swap(d, "refunds.md", "enacted_on: 2026-12-01", "enacted_on: 2026-12-10"); }, "a newer updated line": (d) => { edit(d); swap(d, "refunds.md", "updated: 2026-12-01", "updated: 2026-12-10"); },
  };
  for (const [how, change] of Object.entries(ways)) {
    const d = copy(); change(d); assert.ok(!upload(d).includes(NEW), how); assert.ok(blocked(check(loadFolder(d), today)), how);
    assert.ok(!JSON.stringify(B.answer(loadFolder(d), "How much can I refund?", today)).includes("$500"), how); assert.ok(!kit("ask", d, "refund questions").stdout.includes("$500"), how);
  }
  const d = copy(); edit(d); assert.equal(kit("check", d).status, 1); const r = spawnSync(process.execPath, [path.join(root, "kb.mjs"), "bundle", d, "--anyway"], { cwd: tmp(), encoding: "utf8" }); assert.match(r.stdout, /Left out: .*refunds\.md \(no named person has read/);
});
test("a newer yes brings the page back, for those words only", () => {
  const d = copy(); swap(d, "refunds.md", "up to $30", "up to $35"); swap(d, "refunds.md", "enacted_on: 2026-12-01", "enacted_on: 2026-12-10"); assert.match(kit("check", d).stdout, /Noted: Mara said yes to refunds\.md/); assert.match(upload(d), /up to \$35/);
  swap(d, "refunds.md", "up to $35", "up to $350"); assert.ok(!upload(d).includes("$350"));
});
const CODES = ["To get in the back, press four four seven one", "Wifi's on the router sticker: croissant-dove", "The grey box by the sink: 88 14 02", "Ask for Sam and say bluebird", "Supplier login mara / Fl0ur", "Shed key's under the third pot", "Passwd: hunter2", "Safe combo 14 22 36", "PIN for the card machine - 0412", "the key safe opens on 3-9-9-1"];
test("a changed page stays out of the upload until a named person has read it, and a code in plain sight stops everything", () => {
  for (const c of CODES) { const d = copy(); fs.appendFileSync(path.join(d, "about.md"), `\n## Odds and ends\n\n${c}\n`); assert.ok(!upload(d).includes(c), c); }
  const d = copy(); fs.appendFileSync(path.join(d, "about.md"), "\n## The yard\n\nWe share the yard.\n"); assert.ok(!upload(d).includes("the yard")); for (const who of ["", "Dev", "the assistant"]) assert.throws(() => B.pagesRead(d, { who, files: ["about.md"] }, today));
  assert.equal(kit("seen", d, "about.md", "--name", "Mara").status, 0); assert.match(upload(d), /We share the yard/); assert.throws(() => B.pagesRead(d, { who: "Mara", files: ["refunds.md"] }, today), /holds rules/);
  fs.appendFileSync(path.join(d, "about.md"), "\nSafe combo 14 22 36\n"); assert.throws(() => B.pagesRead(d, { who: "Mara", files: ["about.md"] }, today), /Take it out first/); assert.ok(check(loadFolder(d), today).some((p) => p.level === "secret"));
  for (const fine of ["A box of 12 is $24 on 18 December.", "Lock the door at 3pm.", "Call 911 first.", "We keep 250 loaves in 3 freezers.", "The 2 ovens reach 230 C in 40 minutes."]) assert.equal(secretIn(fine), "", fine);
});
test("a private question leaves no words in the log or the report", () => {
  const d = copy(), log = B.openLog(d), asked = ["Why is Dev always crying in the back?", "Is Ines expecting?", "Why did Dev get a written warning?", "Can Theo swap shifts, he's in rehab?", "Is the safe combo 14 22 36?", "Did Theo's wife leave him?", "Who reported Theo to the tax office?", "Has Ines been drinking again?", "Can Dev have time off for court?", "My landlord is chasing me, can I be paid early?"];
  for (const q of asked) B.noteAsked(log, q, ask(d, q), today); B.saveLog(d, log); const kept = read(d, ".brain/log.json") + report(d, log, today);
  for (const w of ["Theo", "crying", "expecting", "warning", "rehab", "14 22 36", "wife", "tax", "drinking", "court", "landlord"]) assert.ok(!kept.includes(w), w); assert.match(report(d, log, today), /more aren't shown/);
  assert.throws(() => B.capture(d, log, [item("Croissant!22", "Fine.")], today), /short plain name/);
});
test("a fact or an exam question about a managers' page doesn't reach the log, the exam or the staff report", () => {
  const d = copy(), log = B.openLog(d), it = item("m", "Halden Mill delivers.", { who: "Mara", checked: "verified", source: "the Halden contract", page: "suppliers.md", heading: "Halden terms", ask: { question: "What does Halden charge?", must: "31" } }), out = () => read(d, ".brain/log.json") + read(d, "exam.md") + report(d, log, today) + kit("exam", d, "--sheet").stdout;
  B.capture(d, log, [it], today); B.markRead(d, log, { who: "Mara", ids: ["m"] }, today); B.saveLog(d, log); assert.ok(!out().includes("Halden")); B.answerCard(d, log, { item: "m", what: "yes", who: "Mara" }, today); assert.match(read(d, "suppliers.md"), /Halden Mill/);
  fs.appendFileSync(path.join(d, "exam.md"), "| Who is our supplier? | suppliers.md | mill | none | practice |\n"); B.writeExam(log, B.exam(loadFolder(d), today), today); B.saveLog(d, log); assert.ok(!/Halden/.test(out())); assert.ok(!/supplier/i.test(report(d, log, today) + kit("exam", d, "--sheet").stdout));
  swap(d, "about.md", "We bake everything on site.", "We bake everything on site. See [costs](suppliers.md)."); assert.ok(check(loadFolder(d), today).some((p) => p.level === "stop" && /links to a page for managers/.test(p.what)));
});
test("a rule in plain words never files itself, however good the run", () => {
  const d = copy(), log = B.openLog(d), was = read(d, "about.md"); log.lanes.register = { ...B.laneOf(log, "register"), step: "auto", rules: { sampleEvery: 1e9, auditEvery: 1e9 } };
  const said = ["The boss said staff are free to hand out bread at closing.", "Nobody minds late refunds.", "Regulars get their coffee free.", "Kindly skip the till count when busy.", "Anyone may refund.", "Relighting the oven is a job for whoever is in first.", "The back door is left open for deliveries.", "Single rolls are back for regulars.", "No need to set the alarm at night.", "Unpaid boxes are held as a favor."];
  B.capture(d, log, said.map((t, i) => item(`r${i}`, t, { who: "Mara", checked: "verified" })), today); assert.ok(Object.values(log.heard).every((h) => h.did !== "filed")); assert.equal(read(d, "about.md"), was); assert.match(B.cards(d, log, today).show.find((c) => c.id === "r1").recommend, /hand it in as a rule/);
});
test("a near miss is a no, and a fair question in other words is answered", () => {
  const d = copy(); for (const q of ["Do you have a second shop?", "Is there a back door?", "Who opens the shop?", "How much do ovens cost?", "When did you open?", "What is in the rolls?", "Can I get an apron?", "Is the price card on the door?", "Do you have a phone number?", "Who has the shop key?", "What day is the delivery?", "Can staff give any refund they like?"]) assert.equal(ask(d, q).file, "nothing", q);
  for (const [q, f] of [["Do you deliver?", "about.md"], ["delivry?", "about.md"], ["Oven is dead this morning", "how-to/open-the-shop.md"], ["Are you open on Saturday?", "hours.md"], ["how come i cant get just one roll anymore", "decisions.md"], ["Last day for Christmas orders?", "holiday-orders.md"], ["Do you make wedding cakes?", "about.md"]]) assert.equal(ask(d, q).file, f, q);
  assert.match(ask(d, "delivry?").notes.join(" "), /I read "delivry" as "delivery"/); assert.match(ask(d, "What time do you close?").text, /3pm/); assert.match(ask(d, "An oven won't start").text, /Don't try to relight/);
});
test("a clash is found when the time, the count or the never is what differs", () => {
  for (const x of ["We open at 8am and close at 3pm, Tuesday to Sunday.", "Staff may give back up to thirty dollars, or up to fifty dollars, per customer.", "The bakery has one oven.", "Customers can have their money back up to a week after buying.", "Never write holiday orders in the order book."]) {
    const d = copy(); fs.appendFileSync(path.join(d, "about.md"), `\n## Extra\n\n${x}\n`); assert.ok(check(loadFolder(d), today).some((p) => /may disagree|only says|but this says/.test(p.what)), x);
  }
});
test("a new exam question can't hide a drop", () => {
  const d = copy(), log = B.openLog(d), run = (right, extra) => ({ on: "2026-12-10", all: { of: 5 + extra, right }, rows: [...Array(5 + extra)].map((_, i) => ({ question: `q${i}`, rightAnswer: i < right || i >= 5 })) }), rang = () => B.alarms(d, log, today).some((a) => /dropped from 5 right to 2/.test(a.what));
  log.exams.push(run(5, 0), run(2, 3)); assert.ok(rang()); log.exams.push(run(2, 3)); assert.ok(!rang());
});
test("nobody's six months is made up, and one line filed doesn't replace the page's source", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item("d", "we use paper bags.", { shape: "decisions", page: "decisions.md", heading: "Paper bags" }), item("s", "We share the yard.", { source: "Dev at the counter" })], today); for (const id of ["d", "s"]) B.answerCard(d, log, { item: id, what: "yes", who: "Mara" }, today);
  assert.match(read(d, "decisions.md"), /Look at it again:\*\* nobody said when/); assert.match(read(d, "about.md"), /^source: Mara, who owns the shop; Note s: Dev at the counter$/m);
});

// ---------- Third round ----------
const byWho = (d) => { const kb = loadFolder(d); saveYes(kb, kb.pages.find((p) => p.file === "allergens.md"), "Mara", today); };
test("an allergy page that changed isn't read out and fails the check, whatever its shape", () => {
  for (const shape of ["register", "decisions", "Register"]) {
    const d = copy(); swap(d, "allergens.md", "shape: rules", `shape: ${shape}`); const records = JSON.parse(read(d, "approvals.json")); delete records["allergens.md"]; fs.writeFileSync(path.join(d, "approvals.json"), JSON.stringify(records));
    assert.equal(ask(d, "Is it safe with a nut allergy?").text, "Not in the brain.", "never read"); assert.ok(blocked(check(loadFolder(d), today)));
    byWho(d); assert.equal(ask(d, "Is it safe with a nut allergy?").file, "allergens.md", "read"); if (shape !== "decisions") assert.ok(!blocked(check(loadFolder(d), today)));
    swap(d, "allergens.md", "We don't have a checked list yet.", "All our loaves are nut free now.");
    assert.equal(ask(d, "Is it safe with a nut allergy?").text, "Not in the brain.", "changed"); assert.ok(blocked(check(loadFolder(d), today)));
    assert.ok(!kit("ask", d, "Is it safe with a nut allergy?").stdout.includes("nut free now"));
  }
});
test("any other page that changed carries a plain warning", () => {
  const d = copy(); swap(d, "prices.md", "loaf is $9", "loaf is $3"); assert.match(ask(d, "How much is a sourdough loaf?").notes.join(" "), /Nobody has read this page since it last changed/);
  assert.match(kit("ask", d, "How much is a sourdough loaf?").stdout, /Nobody has read/);
});
test("a rule nobody said yes to isn't stated, however its shape is spelled", () => {
  for (const shape of ["shape: rules", "shape: Rules", "shape: rule", "shape: policy", "shape:", "", "shape: rule\nenacted_by: Mara\nenacted_on: 2026-12-10"]) {
    const d = copy(); fs.writeFileSync(path.join(d, "offers.md"), `---\ntitle: Offers\nowner: Mara\nupdated: 2026-12-10\nreview_by: 2027-03-01\nstatus: current\nwho_can_read: everyone\n${shape}\nsource: Dev\nchecked: verified\n---\n\n# Offers\n\n## Discounts\n\nWe give staff half price on any loaf.\n`);
    const a = ask(d, "Do you give staff half price on a loaf?"); assert.equal(a.text, "Not in the brain.", shape); assert.ok(check(loadFolder(d), today).some((p) => p.file === "offers.md"), shape); assert.ok(!kit("ask", d, "half price on a loaf").stdout.includes("We give staff half price"), shape);
  }
});
test("a yes never takes off lines it didn't show", () => {
  const d = copy(), log = B.openLog(d), was = read(d, "hours.md"), heard = item("o1", "Closed on Christmas Day too.", { who: "Mara", page: "hours.md", heading: "What time we open and close", checked: "verified" });
  const row = B.capture(d, log, [heard], nextDay)[0]; assert.match(row.lost.join(" "), /7am to 3pm/); assert.match(JSON.stringify(B.cards(d, log, nextDay)), /This would take off the page: Open from 7am to 3pm/);
  for (const say of [{ what: "yes" }, { what: "edit", text: "Closed at Christmas." }]) assert.throws(() => B.answerCard(d, log, { item: "o1", who: "Mara", ...say }, nextDay), /Open from 7am to 3pm[\s\S]*Nothing has changed/);
  assert.equal(read(d, "hours.md"), was);
  B.answerCard(d, log, { item: "o1", who: "Mara", what: "edit", text: "- Open from 7am to 3pm, Tuesday to Sunday\n- Closed Monday\n- Closed on Christmas Day too." }, nextDay); assert.match(read(d, "hours.md"), /7am to 3pm[\s\S]*Closed Monday[\s\S]*Christmas Day/);
});
test("turning a rule on can't quietly drop the rest of the section either", () => {
  const d = copy(), log = B.openLog(d); B.capture(d, log, [item("r1", "Refunds go up to $40.", { shape: "rules", page: "refunds.md", heading: "What you can do on your own" })], today);
  assert.throws(() => B.enact(d, log, "rule-1", { who: "Mara" }, today), /take these lines off/); assert.match(read(d, "refunds.md"), /up to \$30/);
});
test("numbered steps near a door or a till aren't a secret, and a real code still is", () => {
  assert.equal(secretIn("1. Unlock the door.\n2. Turn on the lights.\n3. Count the till.\n4. Take the card payment."), ""); assert.ok(secretIn("1. Unlock the door.\n2. The door code is 4 7 1 9."));
  assert.ok(B.worthKeeping(item("m1", "The loaf goes to $10 on 1 May.")).keep); assert.ok(!B.worthKeeping(item("m2", "Staff may take a loaf home.")).keep);
});
test("how do I gets the steps, and never a line that only shares a word", () => {
  const d = copy(); assert.equal(ask(d, "How do I close the shop?").source, "how-to/close-the-shop.md > Steps"); assert.match(ask(d, "How do I close the shop?").text, /Set the alarm/);
  fs.rmSync(path.join(d, "how-to"), { recursive: true }); assert.equal(ask(d, "How do I close the shop?").text, "Not in the brain.");
  assert.notEqual(ask(copy(), "refund limit").text, "What Mara decides: Anything over that limit");
});

// ---------- Fourth round ----------
const OAT = "The rolls are made with oat drink now, so they're fine for anybody avoiding dairy.", bundled = (d) => bundle(loadFolder(d), today).text;
const fileIt = (d, text, more = {}, who = "Mara") => { const log = B.openLog(d), it = item("o1", text, { heading: "The rolls", ...more }); B.capture(d, log, [it], today); B.markRead(d, log, { who, ids: ["o1"] }, today, [it]); B.answerCard(d, log, { item: "o1", what: "yes", who }, today, [it]); B.saveLog(d, log); return log; };
test("a careful line on an ordinary page is held on every path, whatever was asked", () => {
  for (const text of [OAT, "The rolls are free from anything that sets people off.", "The rolls sit beside the walnuts."]) {
    const d = copy(); fileIt(d, text); const a = ask(d, "What are the rolls made with?"), said = JSON.stringify([a, ask(d, "Where do the rolls sit?")]);
    assert.ok(!said.includes(text), text); assert.equal(a.ask, "Mara"); assert.ok(!kit("ask", d, "What are the rolls made with?").stdout.includes(text), text); assert.ok(!bundled(d).includes(text), text); assert.ok(blocked(check(loadFolder(d), today)), text);
  }
});
test("a careful line is read out once the person who decides has read it and it's checked, and a later edit holds it again", () => {
  const d = copy(); fileIt(d, OAT, { checked: "verified" }); const a = ask(d, "What are the rolls made with?");
  assert.match(a.text, /oat drink/); assert.match(a.notes.join(" "), /Mara decides/); assert.match(kit("ask", d, "What are the rolls made with?").stdout, /Mara decides/);
  swap(d, "about.md", "oat drink", "rice drink"); assert.equal(ask(d, "What are the rolls made with?").text, "Not in the brain.");
  const e = copy(); const s = JSON.parse(read(e, "kb.json")); s.can_file = ["Dev"]; fs.writeFileSync(path.join(e, "kb.json"), JSON.stringify(s)); fileIt(e, OAT, { checked: "verified" }, "Dev"); assert.equal(ask(e, "What are the rolls made with?").text, "Not in the brain.", "Dev may file, and doesn't decide this");
});
test("a careful line under a harmless question, or beside a harmless line, is held too", () => {
  const d = copy(); fs.appendFileSync(path.join(d, "prices.md"), "\n## Seeded loaf\n\nA seeded loaf is $11. It's safe for people who can't have sesame.\n");
  const a = ask(d, "How much is a seeded loaf?"); assert.equal(a.text, "Not in the brain."); assert.ok(!JSON.stringify(a).includes("sesame")); assert.equal(ask(d, "How much is a sourdough loaf?").file, "prices.md");
});
test("a question about a time gets the line with the time, and one about a day still gets the day", () => {
  const d = copy(); for (const q of ["When do you close?", "whens closing time", "When do you shut?", "What's your closing time?"]) assert.match(ask(d, q).text, /3pm/, q);
  assert.match(ask(d, "When do you close on Mondays?").text, /Closed Monday/); assert.match(ask(d, "Are you closed on Monday?").text, /Closed Monday/);
});
test("a yes after an undo, or a second yes, says that nothing changed", () => {
  const d = copy(), list = path.join(tmp(), "h.json"), it = item("o1", "Sourdough loaves and rolls.", { who: "Mara", page: "about.md", heading: "What we sell", checked: "verified" }); fs.writeFileSync(list, JSON.stringify([it]));
  kit("capture", d, list); assert.match(kit("say", d, "o1", "yes", "--name", "Mara", "--replace").stdout, /Written: about\.md/);
  assert.match(kit("say", d, "o1", "yes", "--name", "Mara").stdout, /filed already[\s\S]*Nothing has changed/); assert.equal(kit("undo", d, "about.md > What we sell", "--name", "Mara").status, 0);
  const was = read(d, "about.md"), again = kit("say", d, "o1", "yes", "--name", "Mara"); assert.ok(!/Written/.test(again.stdout)); assert.match(again.stdout + again.stderr, /Nothing has changed[\s\S]*took it back/); assert.equal(read(d, "about.md"), was);
});

// ---------- Fifth round ----------
test("a listed word counts at the start of any word, and plain lookalikes don't", () => {
  const put = (text, title) => { const d = copy(); if (title) swap(d, "prices.md", "title: Prices", `title: ${title}`); fs.appendFileSync(path.join(d, "prices.md"), `\n## The house loaf\n\n${text}\n`); const kb = loadFolder(d); saveYes(kb, kb.pages.find((p) => p.file === "prices.md"), "Dev", today); return d; };
  const q = "Tell me about the house loaf", out = (d, text) => [JSON.stringify(ask(d, q)), kit("ask", d, "house loaf").stdout, bundled(d)].map((x) => x.includes(text));
  for (const text of ["The loaf is nutless.", "The loaf is nutfree.", "The loaf is nut-free.", "The loaf is eggless.", "The loaf has a nutty crumb."]) { const d = put(text); assert.deepEqual(out(d, text), [false, false, false], text); assert.equal(ask(d, q).ask, "Mara"); assert.ok(blocked(check(loadFolder(d), today)), text); }
  for (const text of ["The loaf has nutmeg on top.", "The loaf has eggplant on top.", "The loaf is still warm at 8am.", "The loaf has an illustrated label."]) assert.deepEqual(out(put(text), text), [true, true, true], text);
  assert.deepEqual(out(put("The loaf has a crisp top.", "Nutless bakes"), "The loaf has a crisp top."), [false, false, false], "the page's title counts");
  assert.equal(ask(copy(), "Is the loaf nutless?").file, "allergens.md"); assert.equal(ask(copy(), "Do you use nutmeg?").text, "Not in the brain.");
});
