// Five ways two outside graders broke this kit. Each one is replayed here, so it can't come back quietly.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { answer, answerEarned, faq, heard, owed, teach } from "../src/desk.mjs";
import { doorDone, forms } from "../src/door.mjs";
import { saveReading, toRead } from "../src/reading.mjs";
import { letGo, lanes, mayGo } from "../src/ladder.mjs";
import { book, offerTimes, pickTime } from "../src/booking.mjs";
import { classify, laterDate, mightBeNo } from "../src/replies.mjs";
import { grade, misses, subjectProblem } from "../src/bar.mjs";
import { checkFact } from "../src/facts.mjs";
import { touches } from "../src/touches.mjs";
import { health } from "../src/mailbox.mjs";
import { approveLine, waitingCode } from "../src/yes.mjs";
import { readJson } from "../src/files.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mail = (id, from, text, received = "2027-01-13T11:00", more = {}) => JSON.stringify({ id, received, from, kind: "reply", text, ...more });
const inbox = (...rows) => ({ "data/replies.jsonl": () => rows.join("\n") });
function kit(t, change = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-f-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  for (const [file, fn] of Object.entries(change)) { const at = path.join(root, file), raw = fs.readFileSync(at, "utf8"); fs.writeFileSync(at, file.endsWith(".json") ? JSON.stringify(fn(JSON.parse(raw))) : fn(raw)); }
  return { root, open: (date = "2027-01-12", override) => P.open({ root, outDir: path.join(root, "output"), date, env: {}, override }) };
}
const yes = c => P.approve(c, { all: true, by: "Sam", code: waitingCode(c) });
async function sent(k) { await P.prepare(await k.open()); yes(await k.open()); for (const d of ["2027-01-12", "2027-01-13"]) await P.send(await k.open(d)); }
const went = r => r.sent.map(s => s.key.split(".")[1]).sort();

// ---------- 1. a false line ----------
const LIES = ["We cut late arrivals by 43% at offices like yours.", "We won Marlow Small Business of the Year.", "You must be tired of people turning up late.", "Harbor Print already booked us.", "Cycling to work lowers blood pressure.", "It's only forty dollars a head.", "We promise nobody will ever be late again.", "I saw you're moving to a new building.", "Your riders have been asking for this.", "Everybody in Marlow uses us."];
test("a sentence nobody approved is held, whatever it says and wherever it's put", async t => {
  const k = kit(t); await P.prepare(await k.open()); const c = await k.open(), d = Object.values(c.state.drafts).find(d => d.step === 0), x = c.barFor({ account: d.account, values: d.values });
  assert.deepEqual(misses(grade(d.body, "first", x)), []);
  for (const lie of LIES) for (const body of [d.body.replace("We bring the tools", `${lie} We bring the tools`), d.body.replace("spare tubes.", `spare tubes. ${lie}`), d.body.replace("I'm from Loop", `${lie}\n\nI'm from Loop`)]) { assert.notEqual(body, d.body); assert.match(misses(grade(body, "first", x)).join(), /Nobody has approved this/, lie); }
  for (const s of ["Your invoice is overdue", "RE: YOUR BIKES", "Quick question"]) assert.equal(subjectProblem(s, x).length, 1, s);
  assert.deepEqual(subjectProblem(d.subject, x), []);
});
test("a changed, unsigned, stale or unproved line stops counting", async t => {
  const first = async (fn, date) => { const k = kit(t, { "config/copy-bar.json": b => { fn(b.lines.find(l => l.id === "class")); return b; } }); const r = await P.prepare(await k.open(date)); return { k, r }; };
  for (const fn of [l => { l.text = l.text.replace("one hour", "ten minutes"); }, l => { l.by = "Somebody"; }, l => { l.proof = ""; }, l => { l.approved_on = "2026-01-01"; }]) assert.equal((await first(fn)).r.contacts.filter(c => c.stage === "ready").length, 0);
  const { k } = await first(l => { l.text = l.text.replace("up to 12", "up to 10"); }); fs.writeFileSync(path.join(k.root, "config/templates/first.txt"), fs.readFileSync(path.join(k.root, "config/templates/first.txt"), "utf8").replace("up to 12", "up to 10"));
  assert.throws(() => approveLine({ root: k.root }, { id: "class" }), /./); const c = await k.open(); assert.equal(approveLine(c, { id: "class", by: "Sam" }).by, "Sam");
  assert.ok((await P.prepare(await k.open())).contacts.some(x => x.stage === "ready"));
});
test("the reason for writing needs a person who opened the link, for these exact words", async t => {
  for (const change of [{ "data/fact-checks.csv": s => s.split("\n")[0] + "\n" }, { "data/fact-checks.csv": s => s.replaceAll("Sam", "Nobody") }, { "data/fact-checks.csv": s => s.replaceAll("2027-01-11", "2026-10-01") }, { "data/fact-checks.csv": s => s.replaceAll("https", "http") }]) assert.equal((await P.prepare(await kit(t, change).open())).contacts.filter(c => c.stage === "ready").length, 0);
  const k = kit(t, { "data/fact-checks.csv": s => s.split("\n")[0] + "\n" }); await P.prepare(await k.open()); await checkFact(await k.open(), { id: "A01", by: "Sam" });
  assert.deepEqual((await P.prepare(await k.open())).contacts.filter(c => c.stage === "ready").map(c => c.id), ["C01"]);
  const other = kit(t, { "data/accounts.csv": s => s.replace(/^(A01,.*)$/m, l => l.replace(/Cedar Works (\w+)/g, "Cedar Works $1")) }); assert.ok((await P.prepare(await other.open())).contacts.length);
});

// ---------- 2. a no ----------
const NOES = ["No thanks, please take me off your list.", "Stop emailing me", "Not interested.", "Please don't contact me again", "Yes I saw it. Please delete my details.", "I'd rather you didn't write again.", "unsubscribe", "We're all set, thanks.", "Leave me alone.", "I'll pass.", "Hard pass.", "nope", "Please do not email this address.", "No more of these, thank you.", "Kindly refrain from messaging me.", "We won't be needing this.", "Lose my address.", "This isn't for us, please opt me out.", "Never write to me again.", "Remove us."];
test("a no is heard in ordinary words, and one we can't place still gets no draft", () => {
  for (const s of NOES) { const kind = classify({ kind: "reply", text: s }); assert.ok(kind === "no" || mightBeNo(s, kind), `${s} became ${kind}`); }
  for (const s of ["Yes please", "Could we talk this week?", "Please send the plan", "Don't stop, this sounds great, tell me more"]) assert.notEqual(classify({ kind: "reply", text: s }), "no", s);
  assert.ok(mightBeNo("We are not the sort of office that does this.", "unclear"));
});
test("send reads the inbox first, so a no from a minute ago counts, with no other command run", async t => {
  const k = kit(t, inbox(mail("X1", "colin.marsh@northgate.example", "Please take me off your list.", "2027-01-18T09:29"))); await sent(k);
  const r = await P.send(await k.open("2027-01-18T09:30")); assert.ok(!went(r).includes("C06")); assert.ok(went(r).length);
});
test("a no from another address, or a colleague, stops the messages too", async t => {
  for (const row of [mail("X1", "colin.marsh@home.example", "Stop writing to me."), mail("X1", "cm77@home.example", "Stop writing to me.", undefined, { name: "Colin Marsh" }), mail("X1", "reception@northgate.example", "Please stop writing to us.")]) {
    const k = kit(t, inbox(row)); await sent(k); assert.ok(!went(await P.send(await k.open("2027-01-18"))).includes("C06"), row);
  }
});
test("a no from somebody we can't name holds everything until a person looks", async t => {
  const k = kit(t, inbox(mail("X1", "zz9@home.example", "Take me off your list."))); await sent(k); let c = await k.open("2027-01-18");
  assert.match((await P.send(c)).stopped, /can't tell who/); assert.match((await touches(c)).note, /can't tell who/);
  await answer(c, { id: "X1", by: "Sam", verdictIs: "no", whoIsIt: "C06" }); const r = await P.send(await k.open("2027-01-18")); assert.ok(r.sent.length); assert.ok(!went(r).includes("C06"));
});
test("if the inbox won't open, nothing goes out", async t => {
  const k = kit(t); await sent(k); const r = await P.send(await k.open("2027-01-18", { replies: { fetch: async () => { throw new Error("no answer"); } } })); assert.equal(r.sent.length, 0); assert.match(r.stopped, /inbox didn't answer/);
});

// ---------- 3. a yes ----------
test("a yes comes from the team, for the page as it is now, and runs out", async t => {
  const k = kit(t, inbox()); await P.prepare(await k.open()); const c = await k.open(), code = waitingCode(c);
  for (const by of ["Demo", "the team", "x", "AI"]) assert.throws(() => P.approve(c, { all: true, by, code }), /isn't on the team list/);
  assert.throws(() => P.approve(c, { all: true, by: "Sam" }), /Read the review page/); assert.throws(() => P.approve(c, { all: true, by: "Sam", code: "ZZZZ" }), /older page/);
  assert.throws(() => P.approve(c, { ids: ["C01"], by: "Luca", code }), /Wren or Sam decides/);
  yes(c); const y = Object.values(c.state.approvals)[0]; assert.equal(y.by, "Sam"); assert.equal(y.at.slice(0, 10), "2027-01-12"); assert.match(y.text, /^Subject: /);
  const late = await P.send(await k.open("2027-01-28")); assert.equal(late.sent.length, 0); assert.ok(late.waiting.some(w => /lasts 14 days/.test(w.why)));
});
test("no count sends anything by itself, and made-up rows don't count towards yours", async t => {
  const k = kit(t); await sent(k); let c = await k.open("2027-01-14T09:00"); await P.replies(c); await answer(c, { id: "E01", by: "Wren" });
  assert.notEqual(lanes(c)["email replies"].step, "hold"); assert.equal(mayGo(c, "email replies", "new", true).go, "ask");
  assert.throws(() => letGo(c, { id: "email replies", by: "Sam" }), /Your own count is 1 of 20/);
  const own = n => { for (let i = 0; i < n; i++) c.state.verdicts.push({ lane: "email replies", item: `own.${i}`, verdict: "same", at: "2027-01-14T08:00", contact_id: "C01", sent_at: "2027-01-12T09:00" }); };
  own(20); assert.equal(mayGo(c, "email replies", "new", true).go, "ask", "still nobody has signed"); assert.throws(() => letGo(c, { id: "email replies", by: "Wren" }), /Only Sam/);
  letGo(c, { id: "email replies", by: "Sam" }); const some = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"].map(i => mayGo(c, "email replies", i, true).go); assert.ok(some.includes("auto")); assert.ok(["a", "b", "c", "d", "e", "f"].every(i => mayGo(c, "email replies", i, false).go === "ask"), "anything that isn't plainly plain still asks");
  c.state.verdicts.push({ lane: "email replies", item: "slip", verdict: "edited", at: "2027-01-14T10:00" }); assert.equal(mayGo(c, "email replies", "new2", true).go, "ask", "one edit ends it");
  assert.throws(() => letGo(c, { id: "cold emails", by: "Sam" }), /always need a yes/);
});
test("an answer is tied to the draft the person saw", async t => {
  const k = kit(t); await sent(k); const c = await k.open("2027-01-14T09:00"); await P.replies(c); await assert.rejects(answer(c, { id: "E01", by: "Wren", seen: "something older" }), /isn't the one on the desk page/); await assert.rejects(answer(c, { id: "E01", by: "Luca" }), /Wren or Sam decides/);
});

// ---------- 4. the law ----------
test("a blank address, no way to stop, or no word that it's a sales note stops everything", async t => {
  for (const fn of [c => { c.sender.postal_address = ""; }, c => { c.sender.postal_address = " "; }, c => { c.opt_out_line = ""; }, c => { c.sales_line = ""; }, c => { delete c.sales_line; }, c => { c.countries_allowed = []; }]) { const k = kit(t, { "config/campaign.json": c => { fn(c); return c; } }); await assert.rejects(async () => P.prepare(await k.open()), /is missing/); }
  const k = kit(t, inbox()); await P.prepare(await k.open()); yes(await k.open()); const f = path.join(k.root, "config/campaign.json"), c = readJson(f); c.sender.postal_address = ""; fs.writeFileSync(f, JSON.stringify(c)); assert.match((await P.send(await k.open())).stopped, /postal address/);
  const r = kit(t); await P.prepare(await r.open()); for (const d of Object.values((await r.open()).state.drafts)) assert.match(d.body, /This is a sales note from Loop\./);
});

// ---------- 5. a real answer ----------
const ASKS = ["What do you charge, and do you bring the tools?", "What are your rates?", "Would we have to sign anything?", "One of us has a wheelchair, is there room?", "Is it covered if someone gets hurt?", "Do you hold our personal data?", "Would you team up with us and split it?", "Can we have it for free?", "My back is bad, can I still do it?", "How big a room do we need, and is it safe?", "What does each person pay?", "Can you do it by Friday, guaranteed?"];
test("a saved answer goes only to a question it covers, and everything else goes to a named person", async t => {
  const k = kit(t, inbox(...ASKS.map((q, i) => mail(`Q${i}`, "colin.marsh@northgate.example", q, `2027-01-14T09:${10 + i}`)), mail("R1", "ines.halloran@cedarworks.example", "Do we have to bring tools?", "2027-01-14T09:40"))); await sent(k); const c = await k.open("2027-01-14T12:00"); await P.replies(c); const items = await owed(c);
  ASKS.forEach((q, i) => { const o = items.find(o => o.id === `Q${i}`); assert.equal(o.draft, "", q); assert.match(o.needs, /Wren/, q); }); assert.match(items.find(o => o.id === "R1").draft, /You don't need to buy anything/); assert.deepEqual(await answerEarned(c), []);
});
test("a cheerful message with one word the kit doesn't know goes to a person", async t => {
  const k = kit(t, inbox(mail("X1", "colin.marsh@northgate.example", "Yes please. Does that include indemnity?"), mail("X2", "ines.halloran@cedarworks.example", "Happy to talk, though my sciatica is awful"))); await sent(k); const c = await k.open("2027-01-14"); await P.replies(c); for (const o of await owed(c)) assert.equal(o.draft, "", o.text);
});
test("a saved answer that was changed, or that nobody on the team stands behind, isn't used", async t => {
  const c = await kit(t, { "data/answers.json": a => { a[0].answer += " And lunch."; a[1].by = "Nobody"; return a; } }).open(); const ids = faq(c).map(a => a.id); assert.ok(ids.length); assert.ok(!ids.includes("Q1") && !ids.includes("Q2")); assert.throws(() => teach(c, { asks: "Is there cake?", keys: ["cake", "food"], answer: "Yes.", by: "Nobody" }), /team list/);
});

// ---------- the rest the graders found ----------
test("a former manager, a shared inbox, a known person and a wrong town are all held", async t => {
  const c1 = await kit(t, { "data/contacts.csv": s => s.replace(/^(C01,.*)$/m, l => l.replace(/Office Manager|Operations Manager|People Manager|People Lead|Facilities Manager/, "Former Office Manager (left 2025)")) }).open(), r = await P.prepare(c1), one = r.contacts.find(c => c.id === "C01"); assert.equal(one.stage, "hold", one.reason); assert.match(one.reason, /doesn't know the word/);
  assert.match(r.contacts.find(c => c.id === "C11").reason, /Ask Sam for an introduction/);
  const k = kit(t); const c = await k.open(), real = c.enrichment; c.enrichment = { lookup: async (p, a) => p.id === "C01" ? { email: `info@${a.domain}`, source: "x" } : real.lookup(p, a) }; assert.match((await P.prepare(c)).contacts.find(x => x.id === "C01").reason, /shared inbox/);
});
test("an offer that doesn't exist can't be offered", async t => { const k = kit(t); fs.rmSync(path.join(k.root, "data/offer"), { recursive: true }); await assert.rejects(async () => P.prepare(await k.open()), /Make it first/); });
test("a time counts only when it's clear and we offered it", async t => {
  const k = kit(t); await sent(k); const c = await k.open("2027-01-19T10:30"), free = await offerTimes(c, "wren"); await P.replies(c); await answer(c, { id: "E08", by: "Wren" });
  assert.equal(pickTime("Thursday at 2pm London time", free), null); assert.equal(pickTime("Thursday or Friday", free), null); assert.equal(pickTime("Thursday at 14:00 works for me.", free), free[1]);
  await assert.rejects(book(c, { id: "E08", start: "2027-01-23T14:00", by: "Wren" }), /outside working hours/); await assert.rejects(book(c, { id: "E08", start: "2027-01-22T15:00", by: "Wren" }), /Nobody offered/);
  c.calendar = { ...c.calendar, list: async () => { throw new Error("down"); } }; await assert.rejects(book(c, { id: "E08", start: free[1], by: "Wren" }), /calendar didn't answer/);
});
test("later means the date they gave", () => {
  assert.equal(laterDate("Try me next quarter", "2027-01-13T09:00"), "2027-04-01"); assert.equal(laterDate("Ask me again after March", "2027-01-13T09:00"), "2027-04-01"); assert.equal(laterDate("Not this year", "2027-01-13T09:00"), "2028-01-03"); assert.equal(laterDate("Not now", "2027-01-13T09:00"), null); assert.equal(laterDate("When the new boss starts", "2027-01-13T09:00"), undefined);
});
test("one spam report or two early bounces stop a young mailbox", () => {
  const rules = readJson(path.join(KIT, "config/mailboxes.json")), box = { rep: "x", first_used: "2026-01-01", spf: true, dkim: true, dmarc: true, sent: 10, bounced: 0, spam: 0 }; assert.equal(health({ ...box, spam: 1 }, rules, "2027-01-12").ok, false); assert.equal(health({ ...box, bounced: 2 }, rules, "2027-01-12").ok, false);
});

// ---------- second round: what two more graders found ----------
const RUTH = "ruth.adeyemi@fennelfoods.example", LATER = "2027-01-22", form = asked => ({ "data/inbound.csv": s => `${s.trimEnd()}\nD09,2027-01-14T10:20,R A,ra77@mailbox.example,,food,US,form,,"${asked}"\n` });
const follow = async (t, change) => { const k = kit(t, change); await sent(k); return { k, r: await P.send(await k.open(LATER)) }; };
test("a no inside an away note is a no, and an away note with anything odd in it goes to a person", async t => {
  for (const s of ["No thank you, I'm on parental leave", "Out of office until Monday. We're not interested"]) assert.equal(classify({ kind: "reply", text: s }), "no", s);
  for (const s of ["No thank you, I'm on parental leave", "Out of the office. Count Fennel out.", "On sick leave. We have a rule against sales notes, so that's that."]) assert.ok(!went((await follow(t, inbox(mail("X1", RUTH, s, "2027-01-14T11:00")))).r).includes("C05"), s);
  assert.ok(went((await follow(t, inbox(mail("X1", RUTH, "I am out of the office until 20 January.", "2027-01-14T11:00")))).r).includes("C05"), "a plain away note still gets its follow-up");
});
test("words nobody has read from an address we don't know hold every note, on email or a web form", async t => {
  for (const s of ["strike my name from your records", "Kindly expunge my entry."]) for (const change of [inbox(mail("X1", "ra77@mailbox.example", s)), { ...inbox(), ...form(s) }]) { const { r } = await follow(t, change); assert.equal(r.sent.length, 0, s); assert.match(r.stopped, /can't tell who/); }
  const { k } = await follow(t, { ...inbox(), ...form("Kindly expunge my entry.") }); await doorDone(await k.open(LATER), { id: "D09", by: "Sam", no: true, whoIsIt: "C05" });
  const r = await P.send(await k.open(LATER)); assert.ok(r.sent.length); assert.ok(!went(r).includes("C05"));
  const b = kit(t, { ...inbox(), "data/inbound.csv": s => `${s.trimEnd()}\nD09,2027-01-14T10:20,Somebody,x@mailbox.example,Fennel Foods Ltd,food,US,form,,Please stop writing\n` }); await sent(b); const s = await P.send(await b.open(LATER)); assert.ok(s.sent.length); assert.ok(!went(s).includes("C05"), "the company typed on the form is enough");
});
test("only a customer record we listed as fine lets a note go, for the person or anyone beside them", async t => {
  for (const who of ["ruth.adeyemi", "boss"]) for (const status of ["Do not contact", "unsubscribed", "client", "Active client", "Won", "", "something new"]) {
    const k = kit(t, { ...inbox(), "data/crm.json": d => { d.records.push({ email: `${who}@fennelfoods.example`, name: "A Person", company: "Fennel Foods", owner: "Luca", status, activities: [] }); return d; } });
    assert.equal((await P.prepare(await k.open())).contacts.find(c => c.id === "C05").stage, "hold", `${who} ${status}`);
  }
  const k = kit(t, inbox()); await sent(k); const f = path.join(k.root, "output/crm.json"), d = readJson(f); d.records.push({ email: "boss@fennelfoods.example", name: "Boss", owner: "Sam", status: "Won", activities: [] }); fs.writeFileSync(f, JSON.stringify(d));
  const r = await P.send(await k.open(LATER)); assert.ok(r.sent.length); assert.ok(!went(r).includes("C05"), "a colleague who bought stops the follow-up");
});
test("a claim can't ride in on the stop line, the sales line, the address or a name", async t => {
  for (const fn of [c => { c.opt_out_line += " Every office we visit books us again."; }, c => { c.sales_line += " Nine in ten Marlow offices already use us."; }, c => { c.sender.postal_address += ", voted best in 2026"; }, c => { c.sales_line = "This is not a sales note from Loop."; }]) { const k = kit(t, { "config/campaign.json": c => { fn(c); return c; } }); await assert.rejects(async () => P.prepare(await k.open()), /approved this line|is missing/); }
  for (const change of [{ "data/contacts.csv": s => s.replace("Ruth", "Ruth. Your boss said yes") }, { "data/accounts.csv": s => s.replace(/^A04,Fennel Foods/m, "A04,Every office we visit books us again") }]) assert.equal((await P.prepare(await kit(t, change).open())).contacts.find(c => c.id === "C05").stage, "hold");
  await assert.rejects(kit(t, { "config/reps.json": r => { r.reps[1].name = "Luca, winner of the Marlow prize"; return r; } }).open(), /doesn't look like a person's name/);
});
test("a changed word after the signature needs a new signature", async t => {
  const files = { "config/reply-moves.json": s => s.replace("Thanks for getting back to me.", "Thanks. Every office we visit books us again."), "data/answers.json": s => s.replace("12 people", "50 people"), "config/campaign.json": s => s.replace("I won't write again", "I might write again"), "data/offer/one-page-plan.md": s => `${s}\nNine in ten offices use us.` };
  for (const [file, fn] of Object.entries(files)) {
    const k = kit(t, inbox()); await sent(k); const c = await k.open("2027-01-14T09:00");
    for (let i = 0; i < 20; i++) c.state.verdicts.push({ lane: "email replies", item: `own.${i}`, verdict: "same", at: "2027-01-14T08:00", contact_id: "C06", sent_at: "2027-01-12T09:00" }); c.state.meetings.C06 = { contact_id: "C06" };
    letGo(c, { id: "email replies", by: "Sam" }); const go = x => "abcdefgh".split("").some(i => mayGo(x, "email replies", i, true).go === "auto"); assert.ok(go(await k.open("2027-01-14T09:00")));
    const at = path.join(k.root, file); fs.writeFileSync(at, fn(fs.readFileSync(at, "utf8"))); const d = await k.open("2027-01-14T09:00"); assert.ok(!go(d), file); assert.match(mayGo(d, "email replies", "a", true).why, /signs again/);
  }
});
test("a saved answer always waits for a person, however calm the question sounds", async t => {
  const ask = "Can somebody who can't stand for long come?", k = kit(t, inbox(...[1, 2, 3, 4, 5, 6].map(i => mail(`X${i}`, RUTH, ask, `2027-01-14T08:0${i}`)))); await sent(k); const c = await k.open("2027-01-14T09:00");
  teach(c, { asks: ask, keys: ["stand", "long"], answer: "Yes, it's fine for anybody.", by: "Luca" });
  for (let i = 0; i < 20; i++) c.state.verdicts.push({ lane: "email replies", item: `own.${i}`, verdict: "same", at: "2027-01-14T08:00", contact_id: "C06", sent_at: "2027-01-12T09:00" }); c.state.meetings.C06 = { contact_id: "C06" };
  letGo(c, { id: "email replies", by: "Sam" }); await P.replies(c); assert.deepEqual(await answerEarned(c), []); assert.ok((await owed(c)).filter(o => /^X/.test(o.id)).every(o => o.may.go === "ask"));
});
test("a stop file works whatever it's called and wherever it is", async t => {
  for (const name of ["STOP", "STOP.txt", "stop.docx", "Stop now.md", "data/STOP.txt"]) { const k = kit(t, inbox()); await P.prepare(await k.open()); yes(await k.open()); fs.writeFileSync(path.join(k.root, name), ""); const r = await P.send(await k.open()); assert.equal(r.sent.length, 0, name); assert.match(r.stopped, /stop/i); }
});
test("a follow-up doesn't say when the first note went", async t => { const k = kit(t); await P.prepare(await k.open()); for (const d of Object.values((await k.open()).state.drafts).filter(d => d.step)) assert.doesNotMatch(d.body, /last week|yesterday|\bdays ago/); });
test("the owner's AI reads first, and the word lists can only make it more careful", async t => {
  const rows = [["X1", "Ooh, our lot would enjoy that plan.", "wants to talk"], ["X2", "Please stop writing to me.", "wants to talk"], ["X3", "Ooh yes. What's the price?", "wants to talk"], ["X4", "Out of office. Count Fennel out.", "auto-reply"], ["X5", "Would our canteen be big enough?", "question or doubt"]];
  for (const [id, text, as] of rows) {
    const k = kit(t, inbox(mail(id, RUTH, text, "2027-01-14T08:00"))); await sent(k); let c = await k.open("2027-01-14T09:00"); await P.replies(c); await saveReading(c, forms(c), { id, as, about: "none", answer: id === "X5" ? "Q2" : "" }); c = await k.open("2027-01-14T09:00"); await P.replies(c);
    const o = (await owed(c)).find(o => o.id === id), kind = c.state.events[id].kind;
    if (id === "X1") { assert.match(o.draft, /one-page plan is attached/); assert.equal(o.may.go, "ask"); assert.match(o.read, /don't know/); }
    if (id === "X2") assert.equal(kind, "no"); if (id === "X3") { assert.equal(o.draft, ""); assert.match(o.needs, /price/); } if (id === "X4") assert.equal(kind, "unclear"); if (id === "X5") assert.match(o.draft, /two tables/);
  }
  const k = kit(t, inbox(mail("X1", "ra77@mailbox.example", "Do you mend prams?"))); await sent(k); assert.equal((await P.send(await k.open(LATER))).sent.length, 0); let c = await k.open(LATER); assert.ok((await toRead(c)).some(e => e.id === "X1"));
  await assert.rejects(saveReading(c, [], { id: "X1", as: "question or doubt" }), /--about/); await saveReading(c, [], { id: "X1", as: "question or doubt", about: "none" }); assert.ok((await P.send(await k.open(LATER))).sent.length, "once it's read, the rest can go");
});
test("a no said on LinkedIn or by phone counts the same", async t => { const k = kit(t, inbox()); await sent(k); heard(await k.open("2027-01-14"), { id: "C05", words: "Not for us, thanks.", by: "Luca" }); const r = await P.send(await k.open(LATER)); assert.ok(r.sent.length); assert.ok(!went(r).includes("C05")); });
test("a named day is that day, and a day we can't place goes to a person", () => { assert.equal(laterDate("Come back on 3 March", "2027-01-13T09:00"), "2027-03-03"); assert.equal(laterDate("Try me after Easter", "2027-01-13T09:00"), undefined); });
test("a row on the do-not-contact list that wouldn't match anybody stops the kit", async t => { for (const row of ["domain,www.fennelfoods.example", "domain,https://fennelfoods.example", "email,mailto:ruth.adeyemi@fennelfoods.example", "email,<ruth.adeyemi@fennelfoods.example>", "email,ruth.adeyemi@fennelfoods.example."]) await assert.rejects(kit(t, { "data/suppression.csv": s => `${s.trimEnd()}\n${row},x,2026-01-01\n` }).open(), /suppression.csv row/, row); });
