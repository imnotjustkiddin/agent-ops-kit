import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { openBooks, sortLines, close, closeCheck, teach, paid, due, done, snapshot, ladder, openMonth, changedSinceClose } from "../lib/books.mjs";
import * as bank from "../adapters/bank/sample.mjs";
import { readConnections, moneyFile } from "../lib/desks.mjs";
import { alarms } from "../lib/alarm.mjs";
import { readCsv } from "../lib/csv.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const REG = "approved_on,item,supplier_id,supplier,invoice_no,po,total,approved_by,fingerprint,invoice_date\n2026-12-07,M01,S01,Cedar,C-2051,PO-118,592.54,Nell,f,2026-12-01\n2026-12-07,M11,S05,Millpond,ME-2026-11,,214.86,Nell,f,2026-12-05\n2026-12-07,M02,S02,Northbay,NB-7730,PO-121,919.55,Nell,f,2026-12-01\n";
// A clean copy of the money folder, so no test touches yours.
function desk(today = "2027-01-04") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "books-")), folder = path.join(dir, "money"), mail = path.join(dir, "mail");
  fs.cpSync(path.join(root, "sample-money"), folder, { recursive: true }); fs.mkdirSync(mail); fs.writeFileSync(path.join(mail, "register.csv"), REG);
  // The mail desk checked all three approvals again today, which is what a payment needs.
  fs.writeFileSync(path.join(mail, "pay-list.csv"), `item,supplier_id,invoice_no,total,bank_ending,state,checked_on\nM01,S01,C-2051,592.54,4417,good,${today}\nM11,S05,ME-2026-11,214.86,8806,good,${today}\nM02,S02,NB-7730,919.55,2093,good,${today}\n`);
  const open = (day = today) => openBooks({ folder, handoff: { register: mail, waiting: mail }, bank, today: day });
  const change = (f, from, to) => { const p = path.join(folder, f), t = fs.readFileSync(p, "utf8"); assert.ok(t.includes(from), from); fs.writeFileSync(p, t.replace(from, to)); };
  const add = (f, text) => fs.appendFileSync(path.join(folder, f), `${text}\n`);
  const cli = (...a) => spawnSync(process.execPath, [path.join(root, "books.mjs"), ...a, "--folder", folder, "--mail", mail, "--mail-out", mail, "--out", path.join(dir, "out"), "--today", today], { cwd: dir, encoding: "utf8" });
  return { dir, folder, mail, open, change, add, cli, read: (f) => fs.readFileSync(path.join(folder, f), "utf8") };
}
const november = (d) => { const b = d.open("2026-12-01"); teach(b, { line: "B11-05", payee: "S05", name: "Nell" }); teach(b, { line: "B11-07", category: "Shop supplies", name: "Nell" }); close(b, { month: "2026-11", name: "Nell" }); return b; };
const pay = (b, item, amount, on = "2026-12-11") => paid(b, { item, amount, name: "Gus", on });
const line = (b, id, month = "2026-12") => sortLines(b, month).lines.find((l) => l.id === id);

test("a line matches only when the name, the cent and the dates all fit", () => {
  const d = desk(); november(d); const b = d.open();
  assert.equal(line(b, "B12-04").code, "no_payment", "paid at the bank, and nobody wrote it down");
  pay(b, "M01", "592.54"); assert.equal(line(b, "B12-04").pay.item, "M01");
  d.change("bank-2026-12.csv", "CEDAR SONS PADDLES,,592.54", "CEDAR SONS PADDLES,,592.55"); assert.equal(line(b, "B12-04").code, "no_payment", "one cent off is off");
  d.change("bank-2026-12.csv", ",592.55", ",592.54"); d.change("bank-2026-12.csv", "B12-04,2026-12-14", "B12-04,2026-12-10"); assert.equal(line(b, "B12-04").code, "no_payment", "the bank can't be earlier than the payment");
});
test("the same bill paid twice at the bank is a question, not a match", () => {
  const d = desk(); november(d); d.add("bank-2026-12.csv", "B12-12,2026-12-16,CEDAR SONS PADDLES,,592.54"); const b = d.open(); pay(b, "M01", "592.54");
  assert.ok(line(b, "B12-04").pay); assert.equal(line(b, "B12-12").code, "no_payment"); assert.match(line(b, "B12-12").idea, /paid twice/);
});
test("an unknown line stays UNKNOWN until a person answers, and a taught one is settled next time", () => {
  const d = desk(); let b = d.open("2026-12-01");
  assert.equal(line(b, "B11-07", "2026-11").code, "UNKNOWN"); assert.equal(line(b, "B11-05", "2026-11").code, "name"); assert.equal(line(b, "B12-08").code, "UNKNOWN");
  november(d); b = d.open(); pay(b, "M11", "214.86");
  assert.equal(line(b, "B12-08").category, "Shop supplies"); assert.equal(line(b, "B12-08").taught, "B11-07");
  assert.equal(line(b, "B12-06").pay.item, "M11"); assert.equal(line(b, "B12-06").taught, "B11-05");
});
test("an answer needs a name, a real category and a real supplier, and can be for one line only", () => {
  const d = desk(), b = d.open("2026-12-01"), t = (o) => () => teach(b, { line: "B11-07", name: "Nell", ...o });
  assert.throws(t({ category: "Shop supplies", name: "" }), /who is answering/); assert.throws(t({ category: "Shopping" }), /isn't one of your categories/); assert.throws(t({ payee: "S99" }), /can't add a supplier/); assert.throws(t({}), /not both/); assert.throws(t({ line: "B99-01", category: "Rent" }), /can't find a bank line/);
  t({ category: "Shop supplies", once: true })(); assert.equal(line(b, "B12-08").code, "UNKNOWN", "one line isn't a rule");
});
test("a new answer that disagrees with a rule is refused unless you say so, and the newer one wins", () => {
  const d = desk(); november(d); const b = d.open();
  assert.throws(() => teach(b, { line: "B12-08", category: "Rent", name: "Gus" }), /Nell taught me/);
  teach(b, { line: "B12-08", category: "Memberships", name: "Gus", replace: true });
  assert.equal(line(b, "B12-08").category, "Memberships"); assert.equal(line(b, "B11-07").category, "Shop supplies", "a closed month stays as it was");
  assert.throws(() => teach(b, { line: "B11-02", category: "Rent", name: "Nell" }), /closed/);
});
test("writing down a payment: approved, exact, once, and by somebody else", () => {
  const d = desk(), b = d.open(), p = (o) => () => paid(b, { item: "M01", amount: "592.54", name: "Gus", on: "2026-12-11", ...o });
  assert.throws(p({ item: "M07" }), /isn't approved/); assert.throws(p({ name: "Nell" }), /doesn't pay bills/); assert.throws(p({ amount: "592.45" }), /approved 592.54/); assert.throws(p({ on: "2027-02-01" }), /happened yet/); assert.throws(p({ on: "Friday" }), /happened yet/);
  b.start.payers.push("Nell"); assert.throws(p({ name: "Nell" }), /somebody else has to pay/);
  p()(); assert.ok(p()().again); assert.equal(b.payments.filter((x) => x.item === "M01").length, 1);
});
test("the close refuses an open month before it, an unfinished month, the payer and a stranger", () => {
  const d = desk(), b = d.open(), c = (month, name = "Nell") => () => close(b, { month, name });
  assert.throws(c("2026-12"), /November 2026 is still open/); assert.throws(c("2026-11", "Gus"), /can't close a month/); assert.throws(c("2026-11", "Mallory"), /can't close/); assert.throws(c("November"), /Say which month/);
  november(d); const later = d.open("2026-12-20"); assert.throws(() => close(later, { month: "2026-12", name: "Nell" }), /isn't over/);
});
test("the close refuses a question, a payment with no reason, a missing line and a wrong opening balance", () => {
  let d = desk(); assert.throws(() => close(d.open(), { month: "2026-11", name: "Nell" }), /UNKNOWN/);
  november(d); let b = d.open(); for (const [i, a] of [["M01", "592.54"], ["E-33", "259.70"], ["M11", "214.86"]]) pay(b, i, a);
  pay(b, "M02", "919.55", "2026-12-31"); teach(b, { line: "B12-09", category: "Memberships", name: "Nell" });
  assert.throws(() => close(b, { month: "2026-12", name: "Nell" }), /P-M02.*Nobody has said why/s);
  assert.throws(() => teach(b, { line: "P-M02", why: "timing", name: "Nell" }), /three words/);
  teach(b, { line: "P-M02", why: "Paid on the 31st, arrives in January", name: "Nell" });
  const before = d.read("bank-2026-12.csv"); d.change("bank-2026-12.csv", "B12-03,2026-12-08,CLEARPATH CARD DEPOSIT,377.25,\n", ""); assert.throws(() => close(b, { month: "2026-12", name: "Nell" }), /377.25 away/); fs.writeFileSync(path.join(d.folder, "bank-2026-12.csv"), before);
  d.change("statements.csv", "2026-12,10975.38", "2026-12,10975.00"); assert.throws(() => close(d.open(), { month: "2026-12", name: "Nell" }), /statement opens at 10975.00/); d.change("statements.csv", "2026-12,10975.00", "2026-12,10975.38");
  b = d.open(); const c = close(b, { month: "2026-12", name: "Nell" }); assert.equal(c.left, 0); assert.equal(c.waiting, 91955); assert.equal(c.closing - c.waiting, c.booksEnd);
  assert.ok(close(b, { month: "2026-12", name: "Nell" }).again); assert.equal(b.closes.length, 2);
});
test("a month with no bank file is unread, not empty", () => {
  const d = desk(); november(d); fs.rmSync(path.join(d.folder, "bank-2026-12.csv")); assert.match(closeCheck(d.open(), "2026-12").stop[0], /unread/);
  const r = d.cli("check"); assert.equal(r.status, 1); assert.match(r.stdout, /UNREAD/);
});
test("a closed month that changes later is noticed", () => {
  const d = desk(); november(d); assert.deepEqual(changedSinceClose(d.open()), []); d.change("bank-2026-11.csv", "HARBOR HARDWARE 114", "HARBOR HARDWARE 115");
  assert.deepEqual(changedSinceClose(d.open()), ["2026-11"]); assert.equal(d.cli("report", "--month", "2026-11").status, 0); assert.match(fs.readFileSync(path.join(d.dir, "out/close-2026-11.html"), "utf8"), /was closed, and has changed since/); assert.throws(() => close(d.open(), { month: "2026-12", name: "Nell" }), /changed since/);
});
test("due soon: 21, 7 and 1 days, once each, and late ones every time", () => {
  const d = desk(), tier = (day) => Object.fromEntries(due(d.open(day)).rows.filter((r) => r.fresh).map((r) => [r.id, r.tier]));
  assert.equal(tier("2026-12-20")["O-1"], undefined, "22 days is too early"); assert.equal(tier("2026-12-21")["O-1"], 21); assert.equal(tier("2026-12-22")["O-1"], undefined, "told once");
  assert.equal(tier("2027-01-04")["O-1"], 7); assert.equal(tier("2027-01-10")["O-1"], 1); assert.equal(tier("2027-01-12")["O-1"], "late"); assert.equal(tier("2027-01-13")["O-1"], "late", "late comes back");
  assert.equal(due(d.open()).rows.find((r) => r.id === "M02").due, "2027-01-15"); assert.ok(!due(d.open()).rows.some((r) => r.id === "O-5"), "done, with proof");
});
test("nothing is done without proof, and a bill with no date is asked about, not guessed", () => {
  const d = desk(); assert.throws(() => done(d.open(), { id: "O-3", name: "Nell" }), /Without proof/); done(d.open(), { id: "O-3", name: "Nell", proof: "Receipt 5512" }); assert.ok(!due(d.open()).rows.some((r) => r.id === "O-3"));
  fs.writeFileSync(path.join(d.mail, "register.csv"), REG.replace("f,2026-12-01\n2026-12-07,M11", "f,1 Dec\n2026-12-07,M11")); assert.match(due(d.open()).unknown.join(), /M01.*no invoice date/);
});
test("the snapshot never carries an old number forward", () => {
  const d = desk(), rows = snapshot(d.open()), card = rows.find((r) => r.source === "Business credit card"); assert.equal(card.state, "unread"); assert.equal(card.amount, "");
  snapshot(d.open()); assert.equal(d.open().snapshots.length, 3, "twice on one day is one snapshot");
  fs.rmSync(path.join(d.folder, "balances.csv")); assert.ok(snapshot(d.open()).every((r) => r.state === "unread" && !r.amount));
});
test("the alarm hears silence: late, never run, never finished and a month left open", () => {
  const jobs = [{ job: "mail intake", every_days: 7 }], ask = (runs, today = "2026-12-15", openMonth = "2026-12") => alarms({ jobs, runs, today, closeBy: 5, openMonth }).map((a) => a.why).join();
  assert.match(ask([]), /never run/); assert.match(ask([{ job: "mail intake", at: "2026-12-07", state: "partial" }]), /1 day late/); assert.equal(ask([{ job: "mail intake", at: "2026-12-08", state: "ok" }]), ""); assert.match(ask([{ job: "mail intake", at: "2026-12-14", state: "failed" }]), /never finished/);
  assert.match(ask([{ job: "mail intake", at: "2027-01-06", state: "ok" }], "2027-01-06"), /December 2026 should have been closed/);
});
test("the ladder counts lines nobody corrected, only in closed months", () => {
  const d = desk(); assert.equal(ladder(d.open()).streak, 0); november(d); const l = ladder(d.open()); assert.equal(l.streak, 2, "B11-08 and B11-09, after the last correction"); assert.equal(l.step, "hold"); assert.equal(openMonth(d.open()), "2026-12");
});
test("the two desks can't be joined: no bank for the mail desk, no mail for the money desk", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "desk-")), "c.json"); fs.writeFileSync(f, '{"mail":{"mailbox":"sample","bank":"sample"}}'); assert.throws(() => readConnections(f), /can't also reach the money/); fs.writeFileSync(f, '{"money":{"mailbox":"sample"}}'); assert.throws(() => readConnections(f), /refused/);
  for (const n of ["messages.csv", "attachments/a.txt", "../sample/messages.csv", "readings.csv", "review.md"]) assert.throws(() => moneyFile("x", n), /doesn't open/);
  const code = (x) => fs.readFileSync(path.join(root, x), "utf8"), mail = ["intake.mjs", "lib/filter.mjs", "lib/read.mjs", "lib/match.mjs", "lib/model.mjs"], money = ["books.mjs", "lib/books.mjs", "lib/report.mjs", "lib/asks.mjs", "lib/alarm.mjs"];
  for (const x of mail) assert.doesNotMatch(code(x), /books\.mjs|adapters\/bank|payments\.csv/, x); for (const x of money) assert.doesNotMatch(code(x), /messages\.csv|attachments\/|adapters\/(mailbox|pdf)|filter\.mjs|read\.mjs"/, x);
  for (const x of fs.readdirSync(path.join(root, "adapters"), { recursive: true }).filter((x) => x.endsWith(".mjs"))) assert.doesNotMatch(code(`adapters/${x}`), /\bfetch\(|node:(net|http|https|tls)/, x);
});
test("the handoff carries ids, codes and amounts, and none of a stranger's words", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hand-")), r = spawnSync(process.execPath, [path.join(root, "intake.mjs"), "run", "--out", dir, "--today", "2026-12-07"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const t = fs.readFileSync(path.join(dir, "waiting.csv"), "utf8"); assert.match(t, /M08,S02,,,hold,lookalike/); assert.doesNotMatch(t, /@|URGENT|today|please/i); assert.equal(fs.readFileSync(path.join(dir, "runs.csv"), "utf8").trim().split("\n").length, 2);
});
test("connect-here files refuse until somebody writes them", async () => {
  const at = (x) => import(`../adapters/${x}/connect-here.mjs`); await assert.rejects((await at("mailbox")).newMessages({}), /hasn't been written/); await assert.rejects((await at("pdf")).toText("x"), /hasn't been written/); assert.throws((await at("bank")).lines, /unread/);
});
test("a PDF is read only from words somebody checked, and waits without them", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-")), f = path.join(d, "s"); fs.cpSync(path.join(root, "sample"), f, { recursive: true }); fs.rmSync(path.join(f, "register.csv"), { force: true }); fs.writeFileSync(path.join(f, "messages.csv"), fs.readFileSync(path.join(f, "messages.csv"), "utf8").replace("cedar-C-2051.txt", "cedar.pdf")); fs.writeFileSync(path.join(f, "attachments/cedar.pdf"), "%PDF");
  const show = () => spawnSync(process.execPath, [path.join(root, "intake.mjs"), "show", "--item", "M01", "--folder", f, "--out", d], { encoding: "utf8" }).stdout;
  assert.match(show(), /ON HOLD[\s\S]*can't read cedar\.pdf/); fs.copyFileSync(path.join(f, "attachments/cedar-C-2051.txt"), path.join(f, "attachments/cedar.pdf.txt")); assert.match(show(), /READY/);
});
test("broken files get plain words", () => {
  const says = (f, from, to, want) => { const d = desk(); d.change(f, from, to); const r = d.cli("check"); assert.equal(r.status, 2, r.stdout); assert.match(r.stderr, want); assert.doesNotMatch(r.stderr, /at .*\.mjs:/); };
  says("bank-2026-11.csv", "id,date,text,in,out", "id,date,words,in,out", /needs a column called "text"/); says("bank-2026-11.csv", "1284.00,", "1284.0,", /isn't an amount/); says("bank-2026-11.csv", "B11-02,", "B11-01,", /there twice/); says("bank-2026-11.csv", "B11-02,2026-11-04", "B11-02,2026-12-04", /file for 2026-11/); says("payments.csv", "P-E-32", "P-E-31", /twice/);
  const d = desk(); assert.match(d.cli("check", "--colour", "red").stderr, /don't know the option/); assert.match(d.cli("sing").stderr, /don't know "sing"/);
});
test("the whole run: a message id reaches the bank line, and a second run gives the same report", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "whole-")), out = path.join(d, "output"), go = () => { const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), "demo", out], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return fs.readFileSync(path.join(out, "close-2026-12.html"), "utf8"); };
  const sampleRegister = () => (fs.existsSync(path.join(root, "sample/register.csv")) ? fs.readFileSync(path.join(root, "sample/register.csv"), "utf8") : ""), was = sampleRegister();
  const one = go(), two = go(); assert.equal(one, two); assert.match(one, /December 2026 is closed/); assert.match(one, />M01<[\s\S]{0,400}B12-04/); assert.match(one, /unread/); assert.doesNotMatch(one, /<script|https?:\/\/|undefined|NaN/);
  assert.equal(fs.readFileSync(path.join(out, "money/closes.csv"), "utf8").trim().split("\n").length, 3); assert.equal(sampleRegister(), was, "the demo leaves sample/ alone, whatever you've approved in it");
});

// ---------- found in review ----------
test("a payment made before the first month and cleared inside it still ties to zero", () => {
  const d = desk(); d.add("earlier-bills.csv", "E-30,S01,Cedar & Sons Paddles,C-2031,100.00,2026-10-05,Nell,2026-10-09"); d.add("payments.csv", "P-E-30,E-30,S01,C-2031,100.00,2026-10-30,Gus");
  d.add("bank-2026-11.csv", "B11-10,2026-11-02,CEDAR SONS PADDLES,,100.00"); d.change("statements.csv", "2026-11,9480.25", "2026-11,9580.25"); const b = november(d); assert.equal(b.closes[0].books_end, "10975.38");
});
test("a rule about money going out doesn't sort money coming in", () => { const d = desk(); november(d); d.add("bank-2026-12.csv", "B12-13,2026-12-29,HARBOR HARDWARE 114,23.90,"); assert.equal(line(d.open(), "B12-13").code, "UNKNOWN"); });
test("a slow payment is asked about, and a person can say it's the one", () => {
  const d = desk(); november(d); d.change("bank-2026-12.csv", "B12-04,2026-12-14", "B12-04,2026-12-29"); const b = d.open(); pay(b, "M01", "592.54");
  assert.equal(line(b, "B12-04").code, "slow"); teach(b, { line: "B12-04", payee: "S01", once: true, name: "Nell" }); assert.equal(line(b, "B12-04").pay.item, "M01");
});
test("last month's reason doesn't excuse a payment that still hasn't arrived a month later", () => {
  const d = desk(); november(d); const b = d.open(); pay(b, "M02", "919.55", "2026-12-31"); teach(b, { line: "P-M02", why: "Paid on the 31st, arrives later", name: "Nell" });
  assert.ok(!closeCheck(b, "2026-12").stop.some((s) => s.includes("P-M02"))); fs.writeFileSync(path.join(d.folder, "bank-2027-01.csv"), "id,date,text,in,out\n"); d.add("statements.csv", "2027-01,11203.13,11203.13"); assert.ok(closeCheck(d.open("2027-02-01"), "2027-01").stop.some((s) => s.includes("P-M02")));
});
test("a payment can't be slipped into a closed month, and a balance can be below zero", () => {
  const d = desk(); november(d); const b = d.open(); assert.throws(() => pay(b, "M01", "592.54", "2026-11-29"), /November 2026 is closed/); assert.deepEqual(changedSinceClose(b), []);
  d.change("balances.csv", "2027-01-04,11031.41", "2027-01-04,-25.10"); assert.equal(snapshot(d.open())[0].amount, "-25.10");
});
test("the demo won't clear a folder it didn't make", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mine-")); fs.mkdirSync(path.join(dir, "money")); fs.writeFileSync(path.join(dir, "money/precious.txt"), "x");
  const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), "demo", dir], { encoding: "utf8" }); assert.equal(r.status, 2); assert.ok(fs.existsSync(path.join(dir, "money/precious.txt")));
});

// ---------- found by two outside graders ----------
test("a payment needs a yes the mail desk checked today", () => {
  const d = desk(), write = (state, day = "2027-01-04", total = "592.54") => fs.writeFileSync(path.join(d.mail, "pay-list.csv"), `item,supplier_id,invoice_no,total,bank_ending,state,checked_on\nM01,S01,C-2051,${total},4417,${state},${day}\n`);
  for (const s of ["changed", "too_old", "gone"]) { write(s); assert.throws(() => pay(d.open(), "M01", "592.54"), /no longer counts/); } write("good", "2027-01-03"); assert.throws(() => pay(d.open(), "M01", "592.54"), /hasn't checked this yes today/); write("good", "2027-01-04", "692.54"); assert.throws(() => pay(d.open(), "M01", "592.54"), /no longer counts/);
  fs.rmSync(path.join(d.mail, "pay-list.csv")); assert.throws(() => pay(d.open(), "M01", "592.54"), /hasn't checked/); write("good"); assert.equal(pay(d.open(), "M01", "592.54").amount, "592.54");
});
test("a firm of one pays on a later day than the yes, and start.json has to say it's a firm of one", () => {
  const d = desk(), b = d.open(), p = (on) => () => paid(b, { item: "M01", amount: "592.54", name: "Nell", on }); b.start.payers.push("Nell"); assert.throws(p("2026-12-08"), /somebody else/); b.start.works_alone = "Nell"; assert.throws(p("2026-12-07"), /later day/); p("2026-12-08")();
});
test("two payments for one amount are asked about, and so is one transfer for several bills", () => {
  const d = desk(); november(d); d.add("payments.csv", "P-A,A,S01,C-1,592.54,2026-12-11,Gus\nP-B,B,S01,C-2,592.54,2026-12-11,Gus"); let b = d.open(); assert.equal(line(b, "B12-04").code, "which");
  teach(b, { line: "B12-04", payments: "P-B", name: "Nell" }); assert.equal(line(b, "B12-04").pay.pay_id, "P-B"); assert.deepEqual(sortLines(b, "2026-12").uncleared.map((p) => p.pay_id), ["P-A"]);
  const e = desk(); november(e); e.add("payments.csv", "P-A,A,S01,C-1,500.00,2026-12-11,Gus\nP-B,B,S01,C-2,92.54,2026-12-11,Gus"); b = e.open(); assert.equal(line(b, "B12-04").code, "lump");
  assert.throws(() => teach(b, { line: "B12-04", category: "Stock", name: "Nell" }), /still waiting for the bank/); assert.throws(() => teach(b, { line: "B12-04", payments: "P-A", name: "Nell" }), /come to 500\.00/); teach(b, { line: "B12-04", payments: "P-A, P-B", name: "Nell" }); assert.equal(line(b, "B12-04").pays.length, 2); assert.equal(sortLines(b, "2026-12").uncleared.length, 0);
  assert.throws(() => teach(b, { line: "B12-05", payments: "P-A,P-B", name: "Nell" }), /come to 592\.54/);
});
test("a payment that doesn't fit names the one it nearly fits, and by how much", () => {
  const d = desk(); november(d); d.add("payments.csv", "P-A,A,S01,C-1,600.00,2026-12-11,Gus"); assert.match(line(d.open(), "B12-04").why, /P-A, for 600\.00\. That's 7\.46 more/);
});
test("the due list uses the date printed on the bill, and shows bills on hold", () => {
  const d = desk(); fs.writeFileSync(path.join(d.mail, "register.csv"), REG.replace("invoice_date\n", "invoice_date,due_date\n").replace("Nell,f,2026-12-01\n", "Nell,f,2026-12-01,2026-12-09\n")); fs.writeFileSync(path.join(d.mail, "waiting.csv"), "item,supplier_id,invoice_no,total,state,reason,invoice_date,due_date\nM03,S03,RW-310,351.77,hold,total_wrong,2026-12-02,\n");
  const rows = due(d.open()).rows; assert.equal(rows.find((r) => r.id === "M01").due, "2026-12-09"); assert.equal(rows.find((r) => r.id === "hold-M03").due, "2027-01-01");
});
test("the accountant gets one table with the tax, the category, the day it was paid and the file", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "acct-")), money = path.join(d, "money"), mail = path.join(d, "mail"); fs.cpSync(path.join(root, "sample-money"), money, { recursive: true }); fs.mkdirSync(mail);
  fs.writeFileSync(path.join(mail, "register.csv"), "approved_on,item,supplier_id,supplier,invoice_no,po,total,approved_by,fingerprint,invoice_date,tax,file\n2026-12-07,M01,S01,Cedar & Sons Paddles,C-2051,PO-118,592.54,Nell,f,2026-12-01,33.54,cedar-C-2051.txt\n");
  fs.appendFileSync(path.join(money, "payments.csv"), "P-M01,M01,S01,C-2051,592.54,2026-12-11,Gus\n");
  const r = spawnSync(process.execPath, [path.join(root, "books.mjs"), "report", "--month", "2026-12", "--folder", money, "--mail", mail, "--mail-out", mail, "--out", d, "--today", "2027-01-04"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const rows = readCsv(path.join(d, "accountant-2026-12.csv")), row = rows.find((x) => x.item === "M01"); assert.deepEqual([row.tax, row.category, row.paid_on, row.file, row.money_out, row.approved_by, row.paid_by], ["33.54", "Stock", "2026-12-11", "cedar-C-2051.txt", "592.54", "Nell", "Gus"]); assert.equal(rows.length, 11);
});

// ---------- a bank fee, or part of a payment, has an answer that lets the month close ----------
const ready = (d) => { november(d); const b = d.open(); pay(b, "M01", "592.54"); pay(b, "M11", "214.86"); return b; };
const settleDecember = (b) => { for (const l of sortLines(b, "2026-12").lines.filter((l) => l.month === "2026-12" && l.how === "question")) teach(b, { line: l.id, category: "Memberships", once: true, name: "Nell" }); };
const bankSays = (d, out) => { d.change("bank-2026-12.csv", "CEDAR SONS PADDLES,,592.54", `CEDAR SONS PADDLES,,${out}`); const s = d.read("statements.csv"), old = /2026-12,[^,]+,([^\n,]+)/.exec(s)[1], now = (Number(old) + 592.54 - Number(out)).toFixed(2); d.change("statements.csv", old, now); };
test("a payment with a bank fee on top is settled, the fee has its own category, and the month closes to zero", () => {
  const d = desk(); bankSays(d, "604.54"); let b = ready(d); assert.match(line(b, "B12-04").idea, /--rest "Bank charges"/);
  const t = (o) => () => teach(b, { line: "B12-04", payments: "P-M01", why: "The bank took a wire fee", name: "Nell", ...o });
  assert.throws(t({}), /--rest/); assert.throws(t({ rest: "Bank charges", why: "fee" }), /three words/); assert.throws(t({ rest: "Bank charges", name: "Gus" }), /made that payment/); assert.throws(t({ rest: "Fees" }), /isn't one of your categories/); assert.throws(t({ part: true }), /isn't a part/); assert.throws(t({ part: true, rest: "Bank charges" }), /not both/);
  t({ rest: "Bank charges" })(); settleDecember(b); const l = line(b, "B12-04"); assert.equal(l.pay.item, "M01"); assert.deepEqual(l.rest, { cents: -1200, category: "Bank charges" });
  const c = close(b, { month: "2026-12", name: "Nell" }); assert.equal(c.left, 0);
  assert.equal(d.cli("report", "--month", "2026-12").status, 0); const rows = readCsv(path.join(d.dir, "out/accountant-2026-12.csv")).filter((r) => r.bank_line === "B12-04"); assert.deepEqual(rows.map((r) => [r.money_out, r.category]), [["592.54", "Stock"], ["12.00", "Bank charges"]]);
});
test("an answer about a difference covers that exact difference, and a big one is never a fee", () => {
  const d = desk(); bankSays(d, "604.54"); const b = ready(d); teach(b, { line: "B12-04", payments: "P-M01", rest: "Bank charges", why: "The bank took a wire fee", name: "Nell" });
  d.change("bank-2026-12.csv", ",,604.54", ",,605.54"); assert.equal(line(d.open(), "B12-04").how, "question", "one dollar more is a new question");
  const e = desk(); bankSays(e, "692.54"); const x = ready(e); assert.throws(() => teach(x, { line: "B12-04", payments: "P-M01", rest: "Bank charges", why: "The bank took a wire fee", name: "Nell" }), /100\.00.*25\.00/);
});
test("part of a payment is settled, the rest keeps waiting, and both months close", () => {
  const d = desk(); bankSays(d, "400.00"); let b = ready(d); assert.match(line(b, "B12-04").idea, /--part/);
  teach(b, { line: "B12-04", payments: "P-M01", part: true, why: "Split in two at the bank", name: "Nell" }); settleDecember(b);
  assert.deepEqual(sortLines(b, "2026-12").uncleared.map((p) => [p.pay_id, p.amount]), [["P-M01", "192.54"]]); assert.throws(() => close(b, { month: "2026-12", name: "Nell" }), /192\.54.*Nobody has said why/);
  teach(b, { line: "P-M01", why: "The rest arrives in January", name: "Nell" }); const c = close(b, { month: "2026-12", name: "Nell" }); assert.deepEqual([c.left, c.waiting], [0, 19254]);
  const end = d.read("closes.csv").trim().split("\n").at(-1).split(",")[3]; d.add("statements.csv", `2027-01,${end},${(Number(end) - 192.54).toFixed(2)}`); fs.writeFileSync(path.join(d.folder, "bank-2027-01.csv"), "id,date,text,in,out\nB01-01,2027-01-05,CEDAR SONS PADDLES,,192.54\n");
  b = d.open("2027-02-02"); let l = line(b, "B01-01", "2027-01"); if (l.how === "question") { teach(b, { line: "B01-01", payments: "P-M01", name: "Nell" }); l = line(b, "B01-01", "2027-01"); }
  assert.equal(l.pay.amount, "192.54"); assert.equal(close(b, { month: "2027-01", name: "Nell" }).left, 0);
});
test("a payment can't be used up twice", () => {
  const d = desk(); bankSays(d, "400.00"); d.add("bank-2026-12.csv", "B12-12,2026-12-20,CEDAR SONS PADDLES,,300.00"); const b = ready(d), t = (line, more) => teach(b, { line, payments: "P-M01", why: "Split in two at the bank", name: "Nell", ...more });
  t("B12-04", { part: true }); assert.throws(() => t("B12-12", { part: true }), /come to 192\.54/); assert.throws(() => t("B12-12", {}), /come to 192\.54/);
});
test("a bill with a day nobody could read is asked about, and your usual days are never used for it", () => {
  const d = desk(); fs.writeFileSync(path.join(d.mail, "register.csv"), "approved_on,item,supplier_id,supplier,invoice_no,po,total,approved_by,fingerprint,invoice_date,due_date\n2026-12-07,M01,S01,Cedar,C-2051,PO-118,592.54,Nell,f,2026-12-01,unread\n2026-12-07,M11,S05,Millpond,ME-2026-11,,214.86,Nell,f,2026-12-05,\n"); const r = due(d.open("2026-12-08"));
  assert.ok(!r.rows.some((x) => x.id === "M01")); assert.match(r.unknown.join(), /M01.*couldn't read it/); assert.match(d.cli("due").stdout, /M(11|illpond).*by your usual 21 days/);
});
