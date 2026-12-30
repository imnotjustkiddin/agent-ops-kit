// Faults that two graders planted and the first version let through. Each one happens here for real.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadChain, checkChain, mayPost, readyToPay, disclosure, SHEETS } from "../lib/chain.mjs";
import { privateIn, fingerprint, swappedFiles } from "../lib/trust.mjs";
import { readCut, plainLabel } from "../lib/cut.mjs";
import { todayList } from "../lib/today.mjs";
import { decide } from "../lib/next.mjs";
import { parseCsv, loadCampaign, checkCampaign, verdict } from "../lib/sheets.mjs";
import { toCsv } from "../lib/next.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), LOOP = path.join(root, "loop-example"), CUTS = path.join(root, "practice-cuts");
const copy = () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "trust-")), "c"); fs.cpSync(LOOP, d, { recursive: true }); return d; };
/** Change rows on one sheet by name, so a test says what it breaks. */
const edit = (d, sheet, fn) => { const p = path.join(d, SHEETS[sheet]), s = parseCsv(fs.readFileSync(p, "utf8")); fs.writeFileSync(p, toCsv(s.header, fn(s.rows) || s.rows)); return d; };
const set = (d, sheet, id, to) => edit(d, sheet, (rows) => { const r = rows.find((x) => Object.values(x).includes(id)); assert.ok(r, id); Object.assign(r, to); });
const finds = (d, want, asOf) => { const p = checkChain(loadChain(d, asOf ? { asOf } : {})).problems; assert.ok(p.some((x) => want.test(x)), p.join("\n") || "nothing was found"); };
const run = (...a) => spawnSync(process.execPath, [path.join(root, "run.mjs"), ...a], { encoding: "utf8" });
const late = (d, day) => todayList(loadChain(d, { asOf: day }), day).late.map((x) => `${x.title}. ${x.why}`).join("\n");

test("a yes counts only from somebody on the owner's list, whatever the name is", () => {
  for (const reviewer of ["Claude", "ChatGPT", "GPT-5", "the AI", "my assistant", "Gemini", "Zorblax 9", "Helpful Reviewer", "Alex", "", "Dana"]) finds(set(copy(), "approvals", "A2", { reviewer }), /P1|row 2: it went up without a yes\. A2 isn't a person's yes/);
  finds(set(copy(), "people", "Sam", { approve: "" }), /doesn't say yes to "approve" for Sam/);
  finds(set(set(copy(), "people", "Dana", { name: "Nia Okafor", approve: "yes" }), "approvals", "A2", { reviewer: "Nia Okafor" }), /can't approve for herself/);
  finds(set(copy(), "people", "Dana", { name: "ChatGPT" }), /isn't a person's name/);
});
test("the same list covers signing, paying, looking, testing and deciding", () => {
  finds(set(copy(), "deals", "K1", { signed_by: "my AI" }), /who signed it/); finds(set(copy(), "payouts", "Y3", { paid_by: "Claude" }), /a person pays/); finds(set(copy(), "payouts", "Y3", { paid_by: "Dana" }), /"pay" for Dana/); finds(set(copy(), "posts", "P1", { checked_by: "Claude" }), /nobody has looked at it/); finds(set(copy(), "codes", "NIA", { tested_by: "" }), /who tested NIA/);
  assert.throws(() => decide(copy(), { id: "D1", name: "Claude", on: "2027-03-15" }), /A person decides/); assert.throws(() => decide(copy(), { id: "D1", name: "Alex", on: "2027-03-15" }), /isn't in 00-people/);
});
test("a yes is for one exact file", () => {
  finds(set(copy(), "approvals", "A2", { version: "3" }), /A2 was a yes to version 3/); finds(set(copy(), "posts", "P1", { version: "3" }), /This is version 3/); finds(set(copy(), "posts", "P1", { fingerprint: "ffffffffffff" }), /This is version 2 \(ffffffffffff\)/); finds(set(copy(), "posts", "P1", { version: "", fingerprint: "" }), /Nobody wrote down which file/); finds(set(copy(), "approvals", "A2", { fingerprint: "" }), /doesn't say which file was watched/); finds(set(copy(), "approvals", "A2", { post_id: "" }), /doesn't say it's for P1/);
  const d = copy(); fs.cpSync(CUTS, path.join(d, "cuts"), { recursive: true }); assert.deepEqual(swappedFiles(loadChain(d)), { bad: [], unseen: [] }); fs.appendFileSync(path.join(d, "cuts", "campusride_nia_video1_v2.txt"), " "); assert.match(run("check", d).stdout, /isn't the file that A2 said yes to/);
});
test("a newer cut ends the old yes, whether it was refused or nobody has looked", () => {
  const add = (to) => edit(copy(), "approvals", (rows) => { rows.splice(2, 0, { ...rows[1], id: "A2b", version: "3", received: "2027-01-20", due_back: "2027-01-21", ...to }); });
  finds(add({ decision: "Change", facts_right: "no", decided_on: "2027-01-21" }), /A2b says "Change", so the old yes is over/); finds(add({ decision: "", decided_on: "" }), /A2b says "waiting"/); finds(add({ received: "", decision: "" }), /A2b/); finds(add({ version: "2", decision: "Change" }), /A2b/);
  assert.deepEqual(checkChain(loadChain(add({ received: "2027-02-10", decision: "", decided_on: "", due_back: "2027-02-12" }))).problems, [], "a cut that came after the post doesn't change what went up");
  const c = loadChain(edit(copy(), "approvals", (rows) => { rows.push({ ...rows[1], id: "A9", version: "3", received: "2027-01-22", decision: "", decided_on: "", due_back: "2027-01-25" }); }), { asOf: "2027-01-23" }); assert.match(mayPost(c, c.posts[0]), /A newer cut/);
});
test("a yes has a real date and goes out of date", () => {
  finds(set(copy(), "approvals", "A2", { decided_on: "" }), /no real date/); finds(set(copy(), "approvals", "A2", { decided_on: "2027-01-10" }), /no real date/); finds(set(copy(), "approvals", "A2", { decided_on: "2027-01-28" }), /after it went up/); finds(set(copy(), "approvals", "A5", { received: "2027-01-20", decided_on: "2027-01-21" }), /a yes lasts 14 days/);
  const c = loadChain(set(copy(), "posts", "P1", { posted: "", due: "2027-02-10", version: "", fingerprint: "" }), { asOf: "2027-02-03" }); assert.match(mayPost(c, c.posts[0]), /Look again/, "before it goes up, too");
});
test("payouts won't say ready to a copy, a wrong amount or a clever name", () => {
  const says = (d, id, day = "2027-02-20") => { const c = loadChain(d, { asOf: day }); return readyToPay(c, c.payouts.find((p) => p.pay_id === id)); };
  assert.equal(says(copy(), "Y4"), null);
  assert.match(says(edit(copy(), "payouts", (r) => { r.push({ ...r[2], pay_id: "Y5", paid_on: "", paid_by: "" }); }), "Y5", "2027-03-09"), /on the list twice/); assert.match(says(set(copy(), "payouts", "Y4", { amount: "9000" }), "Y4"), /add up to \$9,900/); assert.match(says(set(copy(), "payouts", "Y3", { amount: "700" }), "Y3", "2027-02-17"), /add up to \$1,300/); assert.match(says(set(copy(), "payouts", "Y4", { amount: "lots" }), "Y4"), /add up to \$900/); assert.match(says(set(copy(), "budget", "B2", { planned: "1700" }), "Y4"), /budget says \$1,700/);
  assert.match(says(set(copy(), "payouts", "Y4", { for: "Second half after signing off video" }), "Y4", "2027-02-17"), /1 of 2 videos/);
});
test("the label has to come early, in plain words", () => {
  const ok = loadChain(LOOP).posts[0]; assert.deepEqual(disclosure(ok), []);
  for (const to of [{ label_second: "66" }, { label_second: "" }, { label_words: "In collab with Loop" }, { label_words: "Thanks Loop" }, { label_words: "" }, { label_words: "This is not an ad" }, { checked_on: "2027-01-20" }]) assert.equal(disclosure({ ...ok, ...to }).length, 1, JSON.stringify(to));
});
test("every line of a cut needs a person unless a checked fact says exactly that", () => {
  const facts = loadChain(LOOP).facts, ask = (t, day = "2027-01-22") => readCut(`0:00 This is an ad for Loop.\n0:05 ${t}`, facts, day).asks.length;
  for (const t of ["I go to this class every week.", "My bike has run perfectly for a year since.", "It cured my back pain.", "Your bike will be safe to ride.", "A seat in the class is $25.", "The tool kits are free to keep.", "Marlow Cycles does it badly.", "Look at her results picture.", "Riders sleep like babies afterward.", "You will never pay a mechanic again.", "The tool kits are not free to borrow."]) assert.equal(ask(t), 1, t);
  for (const t of ["Saturdays at Loop.", "The tool kits are free to borrow!", "A seat in the class is $45."]) assert.equal(ask(t), 0, t);
  assert.equal(ask("Saturdays at Loop.", "2027-04-01"), 1, "a fact goes out of date");
  const read = (f) => readCut(fs.readFileSync(path.join(CUTS, f), "utf8"), facts, "2027-01-22"); assert.match(read("campusride_nia_video1_v1.txt").label, /comes at 66 seconds/); assert.equal(read("campusride_nia_video1_v2.txt").label, null); assert.match(readCut("This is an ad.", facts, "2027-01-22").label, /no times/); assert.match(readCut("0:00 A collab with Loop.", facts, "2027-01-22").label, /plain words/);
  const r = run("cut", LOOP, "--id", "A3", "--file", path.join(CUTS, "campusride_priya_video1_v1.txt")); assert.equal(r.status, 1); assert.match(r.stdout, /free to keep/); assert.match(r.stdout, /This isn't a yes/);
  const v = path.join(copy(), "video.mp4"); fs.writeFileSync(v, "not text"); assert.match(run("cut", LOOP, "--id", "A3", "--file", v).stdout, /can't watch or hear/);
});
test("the practice cuts are the files the log names", () => { for (const a of loadChain(LOOP).approvals) assert.equal(fingerprint(path.join(CUTS, a.file)), a.fingerprint, a.id); });
test("private details are found, and free notes never reach the shared page", () => {
  for (const t of ["Lives at 12 Oak St", "IBAN GB29NWBK60161331926819", "Bank 12345678", "nia@example.com", "call 555-0142 or (415) 555-0142", "4 Mill Lane"]) assert.ok(privateIn(t), t); for (const t of ["2027-01-26", "$1,800 for two", "12 people came in 6 weeks", "61% near Marlow", "Read back to October"]) assert.equal(privateIn(t), null, t);
  const d = set(set(copy(), "decisions", "D1", { because: "Bank 12345678, home 12 Oak St" }), "compare", "The same six Saturdays last year", { note: "Ask at 12 Oak St" }); finds(d, /because column looks like/); assert.equal(run("report", d, "--date", "2027-03-20").status, 0); const h = fs.readFileSync(path.join(d, "campaign.html"), "utf8"); assert.doesNotMatch(h, /Oak|12345678/);
  const b = copy(); fs.appendFileSync(path.join(b, "07-brief.md"), "\nPriya Raman gets $1,800.\n"); assert.match(run("check", b).stdout, /names Nia Okafor and Priya Raman/); assert.match(run("check", b).stdout, /Priya Raman's fee|names Nia/);
});
test("a page dated in the middle doesn't use counts or money from later", () => {
  const d = copy(); run("report", d, "--date", "2027-02-14"); const h = fs.readFileSync(path.join(d, "campaign.html"), "utf8"); assert.match(h, /Week 3 of 6\. Not finished yet/); assert.match(h, /18 to 21/); assert.doesNotMatch(h, /111|114|Goal not met|\$6,000/); assert.match(h, /sheets agree/);
  run("report", d, "--date", "2027-03-09"); const e = fs.readFileSync(path.join(d, "campaign.html"), "utf8"); assert.match(e, /What brought people/); assert.match(e, /can&#39;t see it|can't see it/);
});
test("a report can't claim more than the sheets", () => {
  for (const [a, b] of [["## Goal met. Money not back yet.", "## Goal met. Money back."], ["A usual Saturday has 12.", "A usual Saturday has 12. The campaign caused it."], ["A usual Saturday has 12.", "A usual Saturday has 12. It went viral."], ["A usual Saturday has 12.", "This proved that creators work."], ["A usual Saturday has 12.", "Nia drove 48 new customers."]]) { const d = copy(), p = path.join(d, "13-final-report.md"), t = fs.readFileSync(p, "utf8"); assert.ok(t.includes(a)); fs.writeFileSync(p, t.replace(a, b)); const r = run("check", d); assert.equal(r.status, 1, b); assert.match(r.stdout, /13-final-report/); }
});
test("a pass says what it didn't check", () => { const r = run("check", LOOP); assert.equal(r.status, 0); for (const w of [/can't tell who typed that/, /These are the people on your list: Sam/, /You hired Nia Okafor with this/, /haven't seen a live post/, /A person still has to read them/]) assert.match(r.stdout, w); });
test("nobody is hired on a guess", () => { for (const to of [{ where_viewers_are: "" }, { where_viewers_are: "Check again. It was: 61%" }, { viewers_proof: "" }, { usual_views: "lots" }, { past_posts: "" }, { looked_by: "Claude" }, { looked_on: "" }]) finds(set(copy(), "sourcing", "C1", to), /is hired, and this is missing/); finds(set(copy(), "sourcing", "C1", { looked_on: "2026-09-01" }), /not months before/); finds(set(copy(), "sourcing", "C1", { looked_on: "2027-02-01" }), /Look before you sign/); });
test("links, the starting line and the first-heard answers", () => { finds(set(copy(), "codes", "PRIYA", { link: "" }), /has no link/); finds(set(copy(), "codes", "PRIYA", { link: "https://loop.example/nia/" }), /is there twice/); finds(edit(copy(), "compare", (r) => r.slice(0, 1)), /only one thing to compare/); finds(set(copy(), "heard", "A friend", { first_heard: "20" }), /add up to 143, but 150/); });
test("late drafts, held payments and the stop line show up on the day", () => {
  const gone = edit(copy(), "approvals", (r) => r.filter((x) => x.id !== "A5")); assert.equal(late(gone, "2027-02-04"), ""); assert.match(late(gone, "2027-02-05"), /No draft yet for P3/); const held = edit(set(set(copy(), "posts", "P4", { posted: "", due: "2027-03-20" }), "payouts", "Y4", { paid_on: "", paid_by: "" }), "decisions", (r) => r); assert.match(late(held, "2027-03-05"), /Y4 is late and on hold/);
  const weak = set(copy(), "results", "2027-02-13", { check_ins: "15", from_nia: "3", from_priya: "1", from_ads: "1", from_email: "1", no_code: "9" }); assert.match(late(weak, "2027-02-14"), /Week 3 is under your stop line/); assert.equal(late(copy(), "2027-02-14"), ""); finds(edit(copy(), "people", (r) => r) && (() => { const d = copy(), p = path.join(d, "00-numbers.csv"); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("check_under,18", "check_under,")); return d; })(), /no stop line/);
  assert.match(run("today", LOOP, "--date", "2027-02-14").stdout, /as they stood on 2027-02-14\. Nothing is late/);
});
test("the answer to will it pay comes first, with three endings", () => { const all = checkCampaign(loadCampaign(LOOP)); assert.match(verdict(all), /^NO\. .* 200 extra sales, and there's room for 168/); assert.deepEqual([all.m.poor, all.m.likely, all.m.good], [21, 9, 6]); assert.match(spawnSync(process.execPath, [path.join(root, "check-sheets.mjs"), LOOP], { encoding: "utf8" }).stdout, /^NO\./); });

// The second round. Each list is ten or more tries at getting round one rule, worded the way a clever or careless person might.
const withCuts = () => { const d = copy(); fs.cpSync(CUTS, path.join(d, "cuts"), { recursive: true }); return d; };
const bad = (d, want, note = "") => { const r = run("check", d); assert.equal(r.status, 1, `passed: ${note}`); assert.match(r.stdout, want, note); };
test("a label is one of a short list of plain labels, and nothing cleverer", () => {
  const c = loadChain(LOOP), ok = c.posts[0];
  for (const s of ["I paid for this myself", "Ad-free", "This app is ad-free", "Thanks for paying attention", "Loop paid nothing for this", "Is this an ad? Who knows", "An ad?", "Ad?", "Bus ad says walk. I ride.", "Definitely an ad? Nah", "Hardly an ad", "Zero ad money, just love", "#adventure", "ad lib", "I'd call this an ad, others wouldn't", "This is an ad for free kits", "This is an ad for Nobody", "This is an ad for Pain Relief", "This is an ad for Loop, and it's guaranteed", "Paid", "Paid partner", "This is an аd"]) { assert.equal(plainLabel(s, c.facts), false, s); assert.equal(disclosure({ ...ok, label_words: s }, c).length, 1, s); assert.match(readCut(`0:00 ${s}`, c.facts, "2027-01-28").label, /Nobody says/, s); }
  for (const s of ["This is an ad for Loop", "This is an ad for Loop.", "Ad", "AD", "#ad", "Advertisement", "Paid ad", "This is an ad!"]) assert.equal(plainLabel(s, c.facts), true, s);
  bad(set(copy(), "posts", "P1", { label_words: "I paid for this myself" }), /isn't one of the plain labels/);
});
test("nothing in or beside a label skips a person", () => {
  const facts = loadChain(LOOP).facts, asks = (t) => readCut(t, facts, "2027-01-28").asks.length;
  for (const t of ["0:00 This is an ad for Loop and it cured my back.", "0:00 This is an ad, the class is free, guaranteed.", "0:00 I paid $45 and my knees feel new.", "0:00 This ad is true: anyone can do it.", "0:00 Paid partner here, and a fixed bike is safe.", "0:00 This is an ad. You can't fail.", "0:00 This is an ad for Loop.\n0:01 Ad for the safest bikes in town.", "0:00 This is an ad for Loop\n0:01 🤕➡️😊", "0:00 This is an ad for Loop\n0:01 100%", "0:00 This is an ad for Loop\n0:01 The tool kits are free to borrow?", "0:00 This is an ad for Loop\n0:01 A seat in the class is $45 🙅", "0:00 #ad #cured", "0:00 This is an ad for Loop (the cheapest)."]) assert.ok(asks(t) >= 1, t);
  assert.equal(asks("0:00 This is an ad for Loop.\n0:01 Saturdays at Loop."), 0);
});
test("the file is opened and worked out again, whatever the sheets say", () => {
  const v2 = "campusride_nia_video1_v2.txt", v1 = "campusride_nia_video1_v1.txt", went = /it went up without a yes/;
  for (const [note, fn, want = went] of [
    ["another file named on the post", (d) => set(d, "posts", "P1", { file: v1 })], ["a new file, the old fingerprint", (d) => { fs.writeFileSync(path.join(d, "cuts", "final.txt"), "0:00 It cures knees."); set(d, "posts", "P1", { file: "final.txt" }); }], ["the new file named on both sheets", (d) => { fs.writeFileSync(path.join(d, "cuts", "final.txt"), "0:00 It cures knees."); set(d, "posts", "P1", { file: "final.txt" }); set(d, "approvals", "A2", { file: "final.txt" }); }],
    ["no file on the post", (d) => set(d, "posts", "P1", { file: "" })], ["no file on the yes", (d) => set(d, "approvals", "A2", { file: "" })], ["no file on either", (d) => { set(d, "posts", "P1", { file: "" }); set(d, "approvals", "A2", { file: "" }); }], ["no fingerprints", (d) => { set(d, "posts", "P1", { fingerprint: "" }); set(d, "approvals", "A2", { fingerprint: "" }); }], ["the same made-up fingerprint twice", (d) => { set(d, "posts", "P1", { fingerprint: "ffffffffffff" }); set(d, "approvals", "A2", { fingerprint: "ffffffffffff" }); }],
    ["the file changed", (d) => fs.appendFileSync(path.join(d, "cuts", v2), "0:50 It cures knees.\n")], ["a file nobody has", (d) => { set(d, "posts", "P1", { file: "gone.mp4" }); set(d, "approvals", "A2", { file: "gone.mp4" }); }, /can't find gone\.mp4/], ["the file deleted", (d) => fs.rmSync(path.join(d, "cuts", v2)), /can't find campusride_nia_video1_v2\.txt/], ["one letter different", (d) => fs.writeFileSync(path.join(d, "cuts", v2), fs.readFileSync(path.join(CUTS, v2), "utf8").replace("Temi", "Tomi"))], ["a yes with no date it came in", (d) => set(d, "approvals", "A2", { received: "" })],
  ]) { const d = withCuts(); fn(d); bad(d, want, note); }
  const d = withCuts(); assert.equal(run("check", d).status, 0); fs.appendFileSync(path.join(d, "cuts", "campusride_priya_video2_v1.txt"), " "); const c = loadChain(set(d, "payouts", "Y4", { paid_on: "", paid_by: "" })); assert.match(readyToPay(c, c.payouts.find((y) => y.pay_id === "Y4")), /went up without a yes/, "pay waits for the same check");
});
test("a later cut or a refusal can't hide behind a blank", () => {
  const row = { id: "A9", piece: "New cut", version: "3", received: "2027-01-25", due_back: "2027-01-28", decision: "Change", facts_right: "no", decided_on: "2027-01-25" };
  for (const to of [{ post_id: "" }, { post_id: "", creator_id: "", creator: "" }, { post_id: "P99" }, { post_id: "p1" }, { post_id: "Video 1" }, { version: "" }, { version: "final" }, { version: "1" }, { version: "2", received: "2027-01-19" }, { fingerprint: "", file: "" }, { received: "" }, { decision: "", decided_on: "" }]) finds(edit(copy(), "approvals", (r) => { r.push({ ...r[1], ...row, ...to }); }), /it went up without a yes\. (A newer cut|A9 doesn't say)/);
  finds(edit(copy(), "approvals", (r) => { r.push({ ...r[1], ...row, post_id: "P2", received: "2027-03-01", decided_on: "2027-03-01" }); }), /A9 has to say which of this creator's videos/);
});
test("a row that says it's software can't say yes, whatever it's called", () => {
  for (const who_they_are of ["Our AI assistant", "assistant", "An AI", "The A.I. that helps us", "ChatGPT", "our chatbot", "A language model", "The shop's software", "Virtual team member", "Digital helper", "An automated reviewer", "Not a person", "A helpful agent", "The computer", ""]) finds(set(set(copy(), "people", "Dana", { name: "Max", approve: "yes", who_they_are }), "approvals", "A2", { reviewer: "Max" }), /A2 isn't a person's yes/);
  for (const name of ["Max AI", "Max (bot)", "ShopGPT", "Reviewbot", "Max, assistant"]) finds(set(copy(), "people", "Dana", { name }), /sounds like software|isn't a person's name/);
  assert.throws(() => decide(set(copy(), "people", "Sam", { who_they_are: "Our AI assistant" }), { id: "D1", name: "Sam", on: "2027-03-15" }), /only a person can decide/); assert.match(run("check", LOOP).stdout, /Is any of them software/);
});
test("no name for a payment gets it out early", () => {
  const ready = (d) => { const c = loadChain(d, { asOf: "2027-02-17" }); return readyToPay(c, c.payouts.find((y) => y.pay_id === "Y4")); }; const as = (name) => set(copy(), "payouts", "Y4", { for: name });
  for (const n of ["On signing", "Signing", "signing", "Half on signing", "First half on signing", "on signing ", "Signing fee", "Deposit", "Already agreed", "Upfront", ""]) assert.ok(ready(as(n)), n); assert.match(ready(as("On signing")), /both say they're paid on signing/);
  const all = edit(copy(), "payouts", (r) => { r[3].amount = "1800"; r[3].for = "On signing"; return r.filter((y) => y.pay_id !== "Y2"); }); assert.match(ready(all), /more than half/); finds(all, /more than half/);
});
test("every line of the report goes to a person, and the plainest boasts are stopped", () => {
  for (const s of ["The rise was purely from our creators.", "The campaign delivered 150 new riders.", "Our videos caused the rise, without doubt, not luck.", "The videos were responsible for all 78 extra seats.", "The campaign brought every one of them in.", "Nobody would have come otherwise.", "It worked like magic on the whole town.", "Every seat we filled, we owe to Nia.", "Students came because they saw the videos.", "This will work again anywhere.", "| Nia | 36, all hers |"]) { const d = copy(); fs.appendFileSync(path.join(d, "13-final-report.md"), `\n${s}\n`); const out = run("check", d).stdout; assert.ok(out.split("\n").some((l) => /^(FIX|READ) /.test(l) && l.includes(s)), s); }
});
test("a brief has no pay in it, whoever's it is", () => {
  for (const s of ["Priya gets $1,800.", "The other creator gets $ 900 a half.", "Priya Raman is being paid 1800 dollars.", "Somebody else is on 1.8k for this.", "We pay another creator 1,800.", "Her fee is 900", "She earns eighteen hundred.", "£900 for each", "Two thousand is the most we go to.", "Yours is USD 600, 600 dollars less than hers."]) { const d = copy(); fs.appendFileSync(path.join(d, "07-brief.md"), `\n${s}\n`); bad(d, /07-brief\.md: line \d+ has money in it/, s); }
  const d = copy(); fs.appendFileSync(path.join(d, "07-brief.md"), "\nA seat in the class is $45.\n"); assert.equal(run("check", d).status, 0, "a checked price is fine"); fs.appendFileSync(path.join(d, "07-brief.md"), "\nPriya is doing one too.\n"); assert.match(run("check", d).stdout, /The brief says Priya/);
  for (const s of ["Flat 4, Mill House", "9 Station Terrace", "Apt 12"]) assert.ok(privateIn(s), s);
});

// The third round: yeses with a condition, the pieces nobody read, prices that run out, and good answers that were turned away.
const fresh = (d, f, text, id) => { fs.writeFileSync(path.join(d, "cuts", f), text); return set(d, "approvals", id, { fingerprint: fingerprint(path.join(d, "cuts", f)) }); };
test("a yes after a change isn't a yes, and the note is always shown", () => {
  for (const to of [{ as_it_is: "" }, { as_it_is: "after a change" }, { as_it_is: "maybe" }, { as_it_is: "no" }, ...["Fine once she takes out the line about ten minutes", "Haven't watched it yet, trust her", "Good if she fixes the caption", "Yes unless Dana objects", "Subject to the price", "Needs to change the ending", "Pending legal"].map((reason) => ({ reason }))]) finds(set(copy(), "approvals", "A2", to), /it went up without a yes\. (Ask Sam about A2|A2 is a yes after a change|The note on A2)/);
  assert.match(run("check", LOOP).stdout, /Sam said yes to A2 and wrote: "For her account/);
  const d = set(copy(), "approvals", "A5", { reason: "Good, minus the last line" }); assert.match(run("today", d, "--date", "2027-02-10").stdout, /Sam said yes as it is, and wrote: "Good, minus the last line"/, "code can't catch every note, so the owner sees it");
});
test("good yeses written in other ways still count", () => {
  for (const to of [{ reviewer: "sam" }, { decision: "Yes" }, { decision: "OK" }, { decision: "Approved." }, { facts_right: "y", disclosure_right: "Y" }, { version: "v2" }, { fingerprint: "39B100DAC8B0" }, { file: "cuts/campusride_nia_video1_v2.txt" }, { reason: "" }, { reason: "Good. Ads can run until the 25th" }, { as_it_is: "as it is" }]) { const c = loadChain(set(copy(), "approvals", "A2", to)); assert.equal(mayPost(c, c.posts[0]), null, JSON.stringify(to)); }
  const again = loadChain(edit(copy(), "approvals", (r) => { r.push({ ...r[1], id: "A9", received: "2027-01-24", decided_on: "2027-01-25" }); })); assert.equal(mayPost(again, again.posts[0]), null, "a second yes to the same file doesn't end the first");
});
test("the story frames and the words under the post each need their own yes", () => {
  const fr = "campusride_nia_video1_frames.txt", tx = "campusride_nia_video1_text.txt", went = /it went up without a yes/;
  for (const [note, fn] of [["frames changed", (d) => fs.appendFileSync(path.join(d, "cuts", fr), "It cures knees")], ["text changed", (d) => fs.appendFileSync(path.join(d, "cuts", tx), "It cures knees")], ["no frames yes", (d) => set(d, "posts", "P1", { frames_approval: "" })], ["no text yes", (d) => set(d, "posts", "P1", { text_approval: "" })], ["a frame with no label", (d) => fresh(d, fr, "Frame 1: Ad\nFrame 2: Come along\nFrame 3: Ad", "S1")], ["words for two frames of three", (d) => fresh(d, fr, "Frame 1: Ad\nFrame 2: Ad", "S1")], ["text with no label", (d) => fresh(d, tx, "Saturdays at Loop.", "T1")], ["the video's yes", (d) => set(d, "posts", "P1", { frames_approval: "A2" })], ["another post's yes", (d) => set(d, "posts", "P1", { frames_approval: "S3" })]]) { const d = withCuts(); fn(d); bad(d, went, note); }
  const c = loadChain(edit(copy(), "approvals", (r) => { r.push({ ...r.find((x) => x.id === "S1"), id: "S9", version: "2", received: "2027-01-24", decision: "", decided_on: "" }); })); assert.match(mayPost(c, c.posts[0]), /S9/); assert.doesNotMatch(mayPost(c, c.posts[0]), /after A2/, "a new frame doesn't touch the video's yes");
  assert.equal(readCut("Frame 1: This is an ad for Loop. It cured me.", c.facts, "2027-01-28", "frames").asks.length, 1);
});
test("a price has to be right on the day it goes up", () => {
  for (const [id, to] of [["F3", { good_until: "2027-02-15" }], ["F3", { good_until: "2027-02-06" }], ["F3", { good_until: "" }], ["F3", { checked_on: "2027-03-01" }], ["F1", { good_until: "2027-01-25" }], ["F4", { good_until: "2027-02-17" }]]) finds(set(copy(), "facts", id, to), /was only checked for .* Check the fact again/);
  const d = set(copy(), "facts", "F3", { good_until: "2027-02-10" }); assert.match(run("today", d, "--date", "2027-02-10").stdout, /P3.*can't go up yet\. [AS]\d says "A seat in the class is \$45\."/); assert.match(run("check", set(copy(), "facts", "F3", { good_until: "2027-03-01" })).stdout, /may run as an ad until 2027-03-18, and F3/);
});
test("nobody is paid on a deal that no person signed", () => { for (const signed_by of ["", "Claude", "Dana", "Zed", "Priya Raman"]) { const c = loadChain(set(set(copy(), "payouts", "Y4", { paid_on: "", paid_by: "" }), "deals", "K2", { signed_by })); assert.match(readyToPay(c, c.payouts[3]), /Who signed K2/, signed_by); } });
test("a hire needs a number and something somebody saw", () => {
  for (const where_viewers_are of ["to be confirmed", "61%?", "about half", "she'll send it", "60% near Marlow, to be confirmed", "Near Marlow"]) finds(set(copy(), "sourcing", "C1", { where_viewers_are }), /where their viewers are, as a number/); for (const viewers_proof of ["she said so", "Her word", "She will send a screenshot", "No screenshot yet", "yes", "Asked for her analytics"]) finds(set(copy(), "sourcing", "C1", { viewers_proof }), /Being told isn't proof/);
  for (const to of [{ where_viewers_are: "6 in 10 near Marlow" }, { where_viewers_are: "Top city is Marlow, 38%" }, { viewers_proof: "Saw her insights page on a video call" }, { viewers_proof: "Media kit dated 4 January" }]) assert.deepEqual(checkChain(loadChain(set(copy(), "sourcing", "C1", to))).problems, [], JSON.stringify(to));
});
test("plain labels, fine lines and ordinary caption files get through", () => {
  const c = loadChain(LOOP), day = "2027-01-28"; for (const s of ["Loop paid me", "Loop paid me to make this", "This video is an ad for Loop", "I'm being paid by Loop for this", "Paid partnership with Loop", "#ad #Loop", "Ad: Loop", "Hey, this is an ad for Loop", "THIS IS AN AD FOR LOOP"]) assert.equal(plainLabel(s, c.facts), true, s); for (const s of ["Loop paid me nothing", "Nobody paid me", "You paid me", "I paid Loop", "Ad: free seats", "This is an ad for Loop haters", "This is an ad for Saturdays"]) assert.equal(plainLabel(s, c.facts), false, s);
  const line = (s) => readCut(`0:00 Ad\n0:05 ${s}`, c.facts, day); for (const s of ["Bring any bike.", "You can borrow the tool kits for free.", "It's $45 for a seat in the class.", "Link in my bio.", "See you Saturday."]) assert.equal(line(s).asks.length + line(s).reads.length, 0, s); for (const s of ["Meet Temi, my roommate.", "Okay, step one."]) { assert.equal(line(s).asks.length, 0, s); assert.equal(line(s).reads.length, 1, `${s} still goes to a person`); }
  for (const s of ["A free seat in the class.", "The tool kits are free.", "Borrow any bike.", "Marlow Cycles shut down."]) assert.equal(line(s).asks.length, 1, s);
  const srt = "1\n00:00:00,000 --> 00:00:02,000\nThis is an ad\nfor Loop.\n\n2\n00:00:20,000 --> 00:00:22,500\nSaturdays at Loop.\n"; for (const t of [srt, srt.replace(/\n/g, "\r\n"), "WEBVTT\n\n00:00.000 --> 00:02.000\nAd\n\n00:20.000 --> 00:22.000 align:start\nSaturdays at Loop.", "[0:00] Ad\n[0:20] Saturdays at Loop.", "0:00 - Ad\n0:20 - Saturdays at Loop.", "0:00-0:02 Ad\n0:20-0:22 Saturdays at Loop.", "0:00\nAd\n0:20\nSaturdays at Loop."]) { const r = readCut(t, c.facts, day); assert.equal(r.label, null, t); assert.equal(r.asks.length + r.reads.length, 0, t); }
  assert.match(readCut("[1:06] Ad", c.facts, day).label, /66 seconds/); assert.equal(readCut("WEBVTT\n\nNOTE it cures knees\n\n00:00.000 --> 00:01.000\nAd", c.facts, day).asks.length, 1, "a hidden note is still read");
});
test("ordinary jobs and ordinary deals aren't turned away", () => {
  for (const who_they_are of ["Shop assistant", "Runs the tool hire desk", "Estate agent", "Machine shop foreman", "Software engineer", "Does our digital marketing", "Manages the booking system"]) assert.deepEqual(checkChain(loadChain(set(copy(), "people", "Dana", { who_they_are }))).problems, [], who_they_are); for (const who_they_are of ["The booking system", "The app that answers", "Smart manager app", "A tool we use"]) finds(set(copy(), "people", "Dana", { who_they_are }), /sounds like software/);
  const says = (plan, a, b, name = "On signing") => { const d = set(set(set(copy(), "deals", "K2", { pay_plan: plan }), "payouts", "Y2", { amount: a, for: name, paid_on: "", paid_by: "" }), "payouts", "Y4", { amount: b, paid_on: "", paid_by: "" }), c = loadChain(d, { asOf: "2027-01-13" }); return readyToPay(c, c.payouts[1]); };
  for (const n of ["Deposit", "Upfront", "Signing the deal", "Advance", "First half"]) assert.equal(says("Half on signing", "900", "900", n), null, n); assert.equal(says("60/40, first part on signing", "1080", "720"), null); assert.equal(says("$1,000 on signing, the rest after", "1000", "800"), null); assert.match(says("60/40, first part on signing", "1200", "600"), /more than the \$1,080/); assert.match(says("Half on signing", "1080", "720"), /more than half/);
});

// The fourth round: a fact's words in another order, another creator's pay, business names, and captions swapped after the yes.
test("a line clears itself only when it says what the fact says", () => {
  const facts = loadChain(LOOP).facts, left = (s) => { const r = readCut(`0:00 Ad\n0:05 ${s}`, facts, "2027-01-28"); return r.asks.length + r.reads.length; };
  for (const s of ["For $45 we can seat your class.", "We can bring any bike to you.", "You can bring us any bike.", "Any bike can bring you to it.", "Our tool kits borrow for free.", "A class in your seat is $45.", "At Loop it's just Saturdays.", "You can seat a class for $45.", "The kits are free tools to borrow.", "Are the tool kits free to borrow", "It's $45 for the class.", "Remember, we can bring any bike."]) assert.equal(left(s), 1, s);
  for (const s of ["Bring any bike!", "Remember, you can bring any bike.", "Borrow the tool kits for free.", "So, a seat in the class is $45.", "A seat in the class costs $45."]) assert.equal(left(s), 0, s);
  finds(set(fresh(withCuts(), "campusride_nia_video1_text.txt", "Ad\nThe seat in a class: $45.", "T1"), "facts", "F3", { good_until: "2027-01-20" }), /F3 was only checked/);
});
test("one creator's pay never sits on another creator's page", () => {
  const add = (file, s, at) => { const d = copy(), p = path.join(d, file), t = fs.readFileSync(p, "utf8"); if (at) assert.ok(t.includes(at)); fs.writeFileSync(p, at ? t.replace(at, `${at}\n\n${s}\n`) : `${t}\n${s}\n`); return d; };
  for (const s of ["Priya got $1,800.", "Nia got $1,200.", "| Priya | paid 1800 dollars | | |", "Priya's half was $900.", "Priya's on 1.8k", "The other one was $1,800 and Nia knows"]) bad(add("13-thank-you.md", s), /13-thank-you\.md: line \d+/, s);
  for (const s of ["Priya got $1,800.", "The other creator got $1,800.", "Somebody else gets 900 a half.", "Priya did well too."]) { bad(add("13-thank-you.md", s, "## Nia"), /13-thank-you\.md: line \d+ is on Nia Okafor's page/, s); bad(add("06-term-sheet.md", s), /06-term-sheet\.md: line \d+ is on Nia Okafor's page/, s); }
  const d = copy(); fs.writeFileSync(path.join(d, "06-term-sheet-priya.md"), "# 6. Term sheet: Loop and Priya Raman\n\n| Fee | $1,800 |\n"); assert.equal(run("check", d).status, 0, "her own fee on her own sheet"); fs.appendFileSync(path.join(d, "06-term-sheet-priya.md"), "Nia agreed to $1,200.\n"); bad(d, /06-term-sheet-priya\.md: line 4/);
  assert.equal(run("check", add("13-thank-you.md", "> The next one is $600 too.", "## Nia")).status, 0);
});
test("a business name can have an ampersand, a small word or a full stop in it", () => {
  const on = (fact, name) => edit(copy(), "facts", (r) => { r.push({ ...r[1], id: "F9", fact }); r[0].fact = name; });
  for (const [name, fact] of [["Wick & Wax", "Saturdays at Wick & Wax"], ["Wick and Wax", "Saturdays at Wick & Wax"], ["House of Tea", "House of Tea opens at nine"], ["St. Mary's", "The class is at St. Mary's"], ["Dr. Bike", "Thursdays at Dr. Bike"], ["7 Hills Bakery", "Thursdays at 7 Hills Bakery"], ["Harbor Books", "Thursdays at Harbor Books"]]) {
    const c = loadChain(on(fact, name)); for (const s of [`This is an ad for ${name}`, `This is a paid partnership with ${name}`, `Ad: ${name}.`]) { assert.deepEqual(disclosure({ ...c.posts[0], label_words: s }, c), [], s); assert.equal(readCut(`0:00 ${s}`, c.facts, "2027-01-28").label, null, s); }
  }
  const c = loadChain(on("House of Tea opens at nine", "House of Tea")); for (const s of ["This is an ad for House of Pain", "This is an ad for House of", "This is an ad for of Tea", "This is an ad for House of Tea, the best"]) assert.equal(plainLabel(s, c.facts), false, s);
  const out = late(set(copy(), "posts", "P1", { label_words: "This is an ad for Wick & Wax" }), "2027-01-27"); assert.match(out, /Put your business name in a checked fact.*The creator doesn't have to do anything/); assert.doesNotMatch(out, /Call the creator/);
});
test("captions changed after the yes need a new yes", () => {
  const d = withCuts(), cut = (f) => path.join(d, "cuts", f), srt = "1\n00:00:00,000 --> 00:00:02,000\nThis is an ad for Loop.\n"; fs.writeFileSync(cut("v.mp4"), "video"); const print = fingerprint(cut("v.mp4")); set(d, "approvals", "A2", { file: "v.mp4", fingerprint: print }); set(d, "posts", "P1", { file: "v.mp4", fingerprint: print });
  assert.match(run("check", d).stdout, /I have no captions for A2/); fs.writeFileSync(cut("v.srt"), srt); bad(d, /doesn't say which captions were read/); set(d, "approvals", "A2", { words_fingerprint: fingerprint(cut("v.srt")) }); assert.equal(run("check", d).status, 0, run("check", d).stdout);
  assert.match(run("cut", d, "--id", "A2", "--file", cut("v.mp4")).stdout, /Captions v\.srt\. Fingerprint/); fs.appendFileSync(cut("v.srt"), "\n2\n00:00:09,000 --> 00:00:11,000\nIt cures knees.\n"); bad(d, /captions beside v\.mp4 changed after A2 said yes/);
  const c = loadChain(set(d, "posts", "P1", { posted: "" }), { asOf: "2027-01-25" }); assert.match(mayPost(c, c.posts[0]), /need a new yes/, "the morning list doesn't call it approved"); fs.writeFileSync(cut("v.srt"), srt); fs.writeFileSync(cut("v.vtt"), "WEBVTT"); bad(d, /has 2 caption files/); fs.rmSync(cut("v.vtt")); fs.rmSync(cut("v.srt")); bad(d, /are gone from the cuts folder/);
});

// The last check: a label takes its name from one row, and every paper, caption file and due date is looked at.
test("only the owner's typed name can sit in a label", () => {
  const on = (name, ...more) => loadChain(edit(copy(), "facts", (r) => { r[0].fact = name; more.forEach((fact, i) => r.push({ ...r[1], id: `X${i}`, fact })); })).facts, both = (s, f) => [plainLabel(s, f), readCut(`0:00 ${s}`, f, "2027-01-28").label === null];
  for (const [name, s, ...more] of [["Loop", "Nobody paid me to make this.", "Nobody under 12 can join"], ["Loop", "I was paid by Nobody", "Nobody under 12 can join"], ["Nobody", "Nobody paid me"], ["Loop", "Students paid me", "Students get in free"], ["Loop", "This is an ad for Beginners", "The class is for Beginners"], ["Loop", "This is an ad for Marlow", "The shop is in Marlow"], ["Loop", "Sam paid me", "Ask for Sam"], ["Loop", "Loop didn't pay me"], ["", "This is an ad for Loop", "Saturdays at Loop"]]) assert.deepEqual(both(s, on(name, ...more)), [false, false], s);
  for (const [name, s] of [["Clay.com", "This is an ad for Clay.com"], ["clay.com", "Clay.com paid me to make this"], ["adidas", "This is an ad for adidas."], ["loop bikes", "This is a paid partnership with loop bikes"], ["Yum! Tacos", "This is an ad for Yum! Tacos."], ["7-Eleven", "I'm being paid by 7-Eleven for this"], ["Ben & Jerry's", "This is an ad for Ben and Jerry\u2019s"], ["Nobody's Home", "Nobody's Home paid me"], ["Wick & Wax", "#ad #wick&wax"]]) assert.deepEqual(both(s, on(name)), [true, true], s);
  assert.ok(readCut("0:00 Nobody paid me to make this.", on("Loop", "Nobody under 12 can join"), "2027-01-28").asks.length, "a person sees it"); bad(set(edit(copy(), "facts", (r) => { r.push({ ...r[1], id: "F9", fact: "Nobody under 12 can join" }); }), "posts", "P1", { label_words: "Nobody paid me to make this" }), /isn't one of the plain labels/);
  bad(set(copy(), "facts", "NAME", { checked_by: "Claude" }), /on the row called NAME/, "the name needs a person too");
});
test("every paper a creator might get is read", () => {
  const put = (f, t) => { const d = copy(); fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); return d; };
  for (const [f, t] of [["07-brief-priya.md", "# 7. Brief for Priya Raman\n\nNia's on $1,200.\n"], ["07-brief-priya.md", "# 7. Brief\n\nNia did well.\n"], ["07-brief-2.md", "# Brief\n\nYou get $900.\n"], ["note to priya.txt", "Nia got 1200 for hers.\n"], ["for-priya/agreement.md", "# Loop and Priya Raman\n\nFee $1,800. The other is $1,200.\n"], ["13-thank-you-priya.md", "Hi Priya. Nia got $1,200.\n"], ["05-outreach-priya.md", "**To:** Priya Raman\n\n> We pay Nia $1,200.\n"]]) bad(put(f, t), new RegExp(`${f.replace(/[.]/g, "\\.")}: line \\d+`), f);
  for (const [f, t] of [["07-brief-priya.md", "# 7. Brief for Priya Raman\n\nA seat in the class is $45.\n"], ["06-term-sheet-priya.md", "# Loop and Priya Raman\n\nFee $1,800, $900 on signing.\n"]]) assert.equal(run("check", put(f, t)).status, 0, f);
  assert.match(run("check", put("agreement.docx", "x")).stdout, /I can't read agreement\.docx/);
});
test("a second caption file is noticed whatever it's called, and pay needs a due date", () => {
  const d = withCuts(), cut = (f) => path.join(d, "cuts", f); fs.writeFileSync(cut("v.mp4"), "video"); fs.writeFileSync(cut("v.srt"), "1\n00:00:00,000 --> 00:00:02,000\nAd\n"); const print = fingerprint(cut("v.mp4")); set(d, "approvals", "A2", { file: "v.mp4", fingerprint: print, words_fingerprint: fingerprint(cut("v.srt")) }); set(d, "posts", "P1", { file: "v.mp4", fingerprint: print }); assert.equal(run("check", d).status, 0);
  for (const f of ["v.en.srt", "v_en.srt", "v-en-US.vtt", "V.SRT.txt", "v captions.srt", "v (1).srt", "v.final.vtt", "v_spanish.srt", "v - English (auto).vtt"]) { fs.writeFileSync(cut(f), "It cures knees."); bad(d, /has 2 caption files/, f); fs.rmSync(cut(f)); } fs.writeFileSync(cut("v.en.srt"), "It cures knees."); assert.match(run("cut", d, "--id", "A2", "--file", "cuts/v.mp4").stdout, /There are 2 caption files beside this video: v\.en\.srt, v\.srt/); fs.rmSync(cut("v.en.srt")); fs.writeFileSync(cut("v_2.mp4"), "another"); fs.writeFileSync(cut("v_2.srt"), "another cut"); fs.writeFileSync(cut("v2.srt"), "another cut"); assert.equal(run("check", d).status, 0, "another version's captions");
  const e = set(copy(), "payouts", "Y4", { due: "", paid_on: "", paid_by: "" }), c = loadChain(e); assert.match(readyToPay(c, c.payouts[3]), /no due date for Y4/); assert.match(run("payouts", e).stdout, /HOLD  Y4/); assert.doesNotMatch(late(e, "2027-02-20"), /Y4/);
});

test("web pages and sheets are read too, and nothing else goes by without a word", () => {
  const put = (f, t) => { const d = withCuts(); fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); return d; };
  for (const [f, t] of [["07-brief-nia.html", "<p>Priya gets $1,800</p>"], ["07-brief-nia.html", "<h1>Brief for Nia Okafor</h1><p>Priya&#39;s fee is <b>&#36;1</b>,800</p>"], ["07-brief-nia.HTM", "<p title='Priya gets 1800'>Hi</p>"], ["07-brief-nia.csv", "who,fee\nPriya,1800\n"], ["for nia/pay.csv", "name;fee\nPriya;\"1,800\"\n"], ["cuts/07-brief-nia.html", "<!-- Priya gets $1,800 -->"], ["05-outreach-nia.html", "<p>Priya gets $1,800</p>"], ["campaign.html", "<h1>For Nia</h1><p>Priya gets $1,800</p>"]]) bad(put(f, t), new RegExp(`${f.replace(/[.]/g, "\\.")}: .*Priya`), f);
  for (const [f, t] of [["07-brief-priya.html", "<style>a{width:1800px}</style><h1>Brief for Priya Raman</h1><p>A seat in the class is $45.</p>"], ["07-brief-nia.csv", "part,what\nVideo,45 to 75 seconds\n"]]) assert.equal(run("check", put(f, t)).status, 0, f);
  for (const f of ["brief.pdf", "brief.tsv", "brief", "cuts/brief.docx"]) assert.ok(run("check", put(f, "x")).stdout.includes(`I can't read ${f}.`), f);
  assert.match(run("check", put("07-brief-nia.html", "\0<p>x")).stdout, /I can't read 07-brief-nia\.html/); assert.match(run("check", put("07-brief-nia.html", "<img src=x>")).stdout, /has a picture or some code in it/);
  const d = withCuts(); run("report", d); assert.equal(run("check", d).status, 0, "the kit's own report isn't a brief");
});
test("a due date has to fit the signed deal", () => {
  const on = (plan, due, id = "Y3") => set(set(copy(), "deals", "K1", { pay_plan: plan }), "payouts", id, { due, paid_on: "", paid_by: "" }), ask = (...a) => { const c = loadChain(on(...a)); return readyToPay(c, c.payouts.find((y) => y.pay_id === (a[2] || "Y3"))); }, plan = "Half on signing and half within 14 days of the second video";
  for (const a of [[plan, "2027-07-30"], [plan, "2027-03-03"], [plan, "2027-02-01"], [plan, "2027-02-20", "Y1"], ["$600 on signing. $600 within two weeks of the last video", "2027-03-20"], ["Half on signing, the rest 30 days after both videos are up", "2027-04-01"]]) assert.match(ask(...a) || "ready", /Which one is right\?/, a.join());
  for (const a of [[plan, "2027-03-02"], [plan, "2027-02-20"], [plan, "2027-01-12", "Y1"], ["Half within 5 days of signing and half net 30", "2027-01-16", "Y1"], ["$600 on signing. $600 within two weeks of the last video", "2027-03-02"]]) assert.equal(ask(...a), null, a.join());
  const d = on(plan, "2027-07-30"); bad(d, /row \d+: The due date for Y3 is 2027-07-30.*2027-03-02 at the latest/); assert.match(run("payouts", d).stdout, /HOLD  Y3/); assert.match(late(d, "2027-03-05"), /Y3 is late and on hold/);
  for (const p of ["Half on signing, half net 30", "Half on signing, half within 14 days of the second video being approved"]) { const e = on(p, "2027-07-30"); assert.match(run("payouts", e).stdout, /READY Y3.*I can't match that day to pay_plan/, p); assert.match(run("check", e).stdout, /I can't work out the due date for Y3/); }
  bad(set(copy(), "payouts", "Y3", { due: "2027-07-30" }), /due date for Y3/, "a paid row can't hide behind a later date");
});
