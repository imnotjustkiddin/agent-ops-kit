// A no belongs to a person at a company. These replay the ways one got lost: another address, a boss, a whole company, a form, a phone call, a reset.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as P from "../src/pipeline.mjs";
import { answer, anythingNew, heard, owed } from "../src/desk.mjs";
import { forms } from "../src/door.mjs";
import { saveReading } from "../src/reading.mjs";
import { cards } from "../src/health.mjs";
import { touches } from "../src/touches.mjs";
import { tune } from "../src/engine.mjs";
import { classify, plainNo } from "../src/replies.mjs";
import { covers, notSame, questions } from "../src/never.mjs";
import { nameInAddress, offLimits, sameNames } from "../src/suppress.mjs";
import { waitingCode } from "../src/yes.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mail = (id, from, text, more = {}) => JSON.stringify({ id, received: "2027-01-14T10:00", from, kind: "reply", text, ...more });
const inbox = (...rows) => ({ "data/replies.jsonl": () => rows.join("\n") });
function kit(t, change = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-n-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ["config", "data", "adapters"]) fs.cpSync(path.join(KIT, d), path.join(root, d), { recursive: true });
  const put = (file, fn) => { const at = path.join(root, file), raw = fs.readFileSync(at, "utf8"); fs.writeFileSync(at, file.endsWith(".json") ? JSON.stringify(fn(JSON.parse(raw)), null, 2) : fn(raw)); };
  for (const [f, fn] of Object.entries(change)) put(f, fn);
  return { root, put, open: (date = "2027-01-12", override) => P.open({ root, outDir: path.join(root, "output"), date, env: {}, override }) };
}
const yes = c => P.approve(c, { all: true, by: "Sam", code: waitingCode(c) });
async function sent(k) { await P.prepare(await k.open()); yes(await k.open()); for (const d of ["2027-01-12", "2027-01-13"]) await P.send(await k.open(d)); }
const INES = "ines.halloran@cedarworks.example", RUTH = "ruth.adeyemi@fennelfoods.example", AT = "2027-01-14T12:00";
const read = async (k, id, as, more = {}) => { const c = await k.open(AT); await saveReading(c, forms(c), { id, as, about: "none", ...more }); await P.replies(await k.open(AT)); };
/** What reset leaves behind, and then a new list. */
function nextCampaign(k, more = "") {
  const out = path.join(k.root, "output"); for (const f of fs.readdirSync(out)) if (!["no-list.csv", "no-questions.csv"].includes(f)) fs.rmSync(path.join(out, f), { recursive: true });
  k.put("config/campaign.json", c => ({ ...c, id: "spring-2027" })); k.put("data/replies.jsonl", () => ""); k.put("data/inbound.csv", s => s.split("\n")[0] + "\n"); if (more) k.put("data/contacts.csv", s => s.trimEnd() + "\n" + more);
}
const stage = async (k, id) => { const c = await k.open(); await P.prepare(c); return c.state.contacts[id].stage; };

test("names and addresses: the same person, somebody else, or a question", () => {
  for (const e of ["ihalloran", "ines.halloran", "halloran.i", "inesh", "ines", "i.m.halloran", "INES_HALLORAN"]) assert.equal(nameInAddress(`${e}@x.example`, "Ines Halloran"), "yes", e);
  for (const e of ["hello", "nora.webb", "office", "ines.smith"]) assert.equal(nameInAddress(`${e}@x.example`, "Ines Halloran"), "", e);
  assert.equal(nameInAddress("mhalloran@x.example", "Ines Halloran"), "maybe");
  assert.equal(sameNames("Ines Halloran", "I. Halloran"), "yes"); assert.equal(sameNames("Ines", "Ines Halloran"), "yes"); assert.equal(sameNames("Bob Marsh", "Robert Marsh"), "maybe"); assert.equal(sameNames("Nora Webb", "Nora Pike"), "");
  const row = { type: "email", value: "ihalloran@cedarworks.example", name: "", company: "", reason: "x", added_on: "2026-01-01" };
  assert.equal(offLimits([row], { email: INES, name: "Ines Halloran", places: ["Cedar Works"] }).how, "no");
  assert.equal(offLimits([row], { email: "ines.halloran@other.example", name: "Ines Halloran", places: ["Other"] }), null);
  assert.equal(offLimits([{ ...row, value: "ih@gmail.example", name: "Ines Halloran" }], { email: INES, name: "Ines Halloran", places: ["Cedar Works"] }).how, "ask");
  assert.equal(offLimits([{ ...row, reason: "Address bounced" }], { email: INES, name: "Ines Halloran", places: ["Cedar Works"] }), null, "a dead address isn't a no");
});
test("an old address on the list stops the person at their new one", async t => {
  const k = kit(t, { "data/suppression.csv": s => `${s.trimEnd()}\nemail,ihalloran@cedarworks.example,Opted out,2026-05-01\n` }); assert.equal(await stage(k, "C01"), "stop");
});
test("a boss says no for somebody. Everyone there waits until the owner says who it covers", async t => {
  for (const how of ["read", "unread"]) {
    const k = kit(t, inbox(mail("X1", "mark.boss@cedarworks.example", "Kindly don't contact Ines again.", { name: "Mark Boss" }))); await sent(k); await P.replies(await k.open(AT)); if (how === "read") await read(k, "X1", "no", { covers: "Ines" });
    let c = await k.open(AT); assert.equal(questions(c).length, 1); assert.equal(questions(c)[0].company, "Cedar Works"); assert.ok((await cards(c)).show.some(x => /Who does this no cover/.test(x.title)));
    assert.throws(() => covers(c, { what: "X1", who: "Ines Halloran", by: "Wren" }), /Sam decides/); assert.throws(() => covers(c, { what: "X1", who: "", by: "Sam" }), /Say who it covers/);
    covers(c, { what: "X1", who: "Ines Halloran", by: "Sam" }); await P.replies(await k.open(AT)); assert.equal(questions(await k.open(AT)).length, 0, "it isn't asked twice");
    nextCampaign(k); assert.equal(await stage(k, "C01"), "stop"); assert.equal(await stage(k, "C06"), "ready");
  }
});
test("nobody answered the question, and a new campaign still waits for it", async t => {
  const k = kit(t, inbox(mail("X1", "mark.boss@cedarworks.example", "Kindly don't contact Ines again."))); await sent(k); await P.replies(await k.open(AT)); nextCampaign(k);
  const c = await k.open(); await P.prepare(c); assert.equal(c.state.contacts.C01.stage, "hold"); assert.match(c.state.contacts.C01.reason, /Who does it cover/);
});
test("a no for the whole company covers the next person there", async t => {
  const k = kit(t, inbox(mail("X1", "colin.marsh@northgate.example", "Please leave our whole company off your list."))); await sent(k); await P.replies(await k.open(AT)); await read(k, "X1", "no", { covers: "everyone" });
  const only = "C06,A05,Colin,Marsh,Facilities Manager,US,https://network.example/in/colin-marsh\n"; k.put("data/contacts.csv", s => s.replace(only, "")); nextCampaign(k);
  assert.equal(await stage(k, "C18"), "hold"); covers(await k.open(), { what: "northgate insurance", who: "everyone", by: "Sam" }); assert.equal(await stage(k, "C18"), "stop");
  k.put("data/accounts.csv", s => s.replaceAll("northgate.example", "northgate-new.example")); assert.equal(await stage(k, "C18"), "stop", "the company's name counts, not only its web address");
});
test("wherever the no came from, March doesn't bring a card to write to them", async t => {
  const later = mail("X1", INES, "Ask me again in March.", { received: "2027-01-13T15:00" }), base = { "data/readings.jsonl": s => `${s.trimEnd()}\n${JSON.stringify({ id: "X1", text: "Ask me again in March.", kind: "later", about: [], when: "2027-03-01" })}\n` };
  const roads = {
    none: [], phone: [], address: [mail("X2", "inesh@mailbox.example", "Please unsubscribe me.", { name: "Ines Halloran" })], complaint: [mail("X2", INES, "", { kind: "complaint" })], form: []
  };
  for (const [road, rows] of Object.entries(roads)) {
    const k = kit(t, { ...base, ...inbox(later) }); await sent(k); let c = await k.open("2027-01-13T16:00"); await P.replies(c); await answer(c, { id: "X1", by: "Wren", text: "Hi Ines,\n\nI'll write once in March.\n\nWren" });
    k.put("data/replies.jsonl", () => [later, ...rows].join("\n")); if (road === "form") k.put("data/inbound.csv", s => `${s.trimEnd()}\nD09,2027-01-14T10:00,Ines Halloran,ih77@mailbox.example,Cedar Works,software,US,form,,Please take me off your list.\n`);
    if (road === "phone") heard(await k.open(AT), { id: "C01", words: "No thanks, not for me.", by: "Luca" });
    await P.replies(await k.open(AT)); const show = async d => (await cards(await k.open(d))).show.some(x => /^later-/.test(x.id));
    assert.equal(await show("2027-03-02"), road === "none", road); if (road === "none") { assert.ok(await show("2027-03-20"), "it stays until somebody has dealt with it"); assert.ok(!await show("2027-04-20")); }
  }
});
test("the check runs at the yes, at the send and on LinkedIn", async t => {
  const k = kit(t, inbox()); await P.prepare(await k.open()); let c = await k.open(); const code = waitingCode(c);
  k.put("data/suppression.csv", s => `${s.trimEnd()}\nemail,ihalloran@cedarworks.example,Phoned,2027-01-12\n`); c = await k.open();
  assert.throws(() => P.approve(c, { ids: ["C01"], by: "Sam", code }), /can't be approved. Do not contact/); assert.ok(!P.approve(c, { all: true, by: "Sam", code }).some(x => /C01/.test(x)));
  const two = kit(t, inbox()); await P.prepare(await two.open()); yes(await two.open()); two.put("data/suppression.csv", s => `${s.trimEnd()}\nemail,ihalloran@cedarworks.example,Phoned,2027-01-12\n`);
  const r = await P.send(await two.open()); assert.ok(r.sent.length); assert.ok(!r.sent.some(s => s.to === INES)); assert.ok(r.waiting.some(w => w.contact_id === "C01" && /Do not contact/.test(w.why)));
  const three = kit(t, inbox()); await sent(three); three.put("data/suppression.csv", s => `${s.trimEnd()}\nemail,ihalloran@cedarworks.example,Phoned,2027-01-14\n`); assert.ok((await touches(await three.open("2027-01-15"))).stopped.some(s => s.contact_id === "C01" && /Do not contact/.test(s.why)));
});
test("nothing goes to a company while its question is open, answers included", async t => {
  const k = kit(t, inbox(mail("X1", RUTH, "Yes please"), mail("X2", "dee.lam@fennelfoods.example", "Ruth has asked that you leave her be."))); await sent(k); await P.replies(await k.open(AT)); await read(k, "X2", "no", { covers: "Ruth" });
  const c = await k.open(AT), o = (await owed(c)).find(o => o.id === "X1"); assert.equal(o.draft, ""); assert.match(o.needs, /Who does it cover/); await assert.rejects(answer(c, { id: "X1", by: "Luca", text: "Hi Ruth,\n\nHere it is.\n\nLuca" }), /Who does it cover/);
  covers(await k.open(AT), { what: "X2", who: "only them", by: "Sam" }); assert.ok((await owed(await k.open(AT))).find(o => o.id === "X1").draft);
});
test("only the owner can say that two people share a name", async t => {
  const k = kit(t, { "data/suppression.csv": s => `${s.trimEnd()}\nemail,ihalloran@cedarworks.example,Opted out,2026-05-01\n` }); await P.prepare(await k.open());
  let c = await k.open(); assert.throws(() => notSame(c, { id: "C01", by: "Wren", why: "x" }), /Sam decides/); assert.throws(() => notSame(c, { id: "C01", by: "Sam" }), /how you know/);
  notSame(c, { id: "C01", by: "Sam", why: "Ian Halloran left in 2025. This is Ines" }); assert.equal(await stage(k, "C01"), "ready");
  k.put("data/suppression.csv", s => `${s.trimEnd()}\nemail,${INES},Opted out,2026-05-01\n`); assert.equal(await stage(k, "C01"), "stop"); c = await k.open(); assert.throws(() => notSame(c, { id: "C01", by: "Sam", why: "x" }), /own address/);
});

test("a reset keeps everybody who said no, and practice people live apart", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdr-nr-")), out = path.join(root, "results"); fs.cpSync(KIT, root, { recursive: true }); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const run = (...a) => { const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), ...a, "--out", out], { encoding: "utf8" }); return r.stdout + r.stderr; }, has = f => fs.existsSync(path.join(out, f));
  run("prepare"); const code = /this code: (\w{4})/.exec(fs.readFileSync(path.join(out, "review.md"), "utf8"))[1]; run("approve", "--all", "--by", "Sam", "--code", code); run("send"); run("send", "--date", "2027-01-13"); run("replies", "--date", "2027-01-14");
  const before = fs.readFileSync(path.join(out, "no-list.csv"), "utf8"); assert.match(before, /bea\.lindqvist@harborprint\.example","Bea Lindqvist/);
  assert.match(run("demo"), /Use reset first/); assert.match(run("reset", "--no"), /do-not-contact list stays/); assert.equal(fs.readFileSync(path.join(out, "no-list.csv"), "utf8"), before);
  assert.match(run("prepare"), /Bea Lindqvist .*stop .*Do not contact/);
  run("reset"); assert.match(run("demo"), /All records agree/); assert.equal(fs.readFileSync(path.join(out, "no-list.csv"), "utf8"), before, "the demo doesn't touch it"); assert.ok(has("practice-no-list.csv"));
  run("reset"); assert.ok(!has("practice-no-list.csv")); assert.ok(has("no-list.csv"));
});
test("real people can't be added to a practice run", async t => {
  const k = kit(t), out = path.join(k.root, "output"); const c = await P.open({ root: k.root, outDir: out, date: "2027-01-12", env: {}, practice: true }); c.save();
  await k.open(); k.put("data/contacts.csv", s => s.replace("Ines,Halloran", "Una,Real")); await assert.rejects(k.open(), /practice run/);
});

const FAIR = ["Sounds good, thanks!", "That sounds good, thank you. Send it over.", "Friday is fine, thanks", "Could you stop by on Thursday instead?", "Is there a stop on the way for a coffee? Yes to the plan.", "Don't hesitate to call me, I'm in all week", "We can't do Friday. Any other day works.", "Yes. Please don't send it to Paul, message me instead."];
test("a fair yes never lands on the do-not-contact list", async t => {
  for (const text of FAIR) for (const quote of [undefined, text]) {
    const k = kit(t, inbox(mail("X1", RUTH, text))); await sent(k); await P.replies(await k.open(AT)); let c = await k.open(AT); assert.equal(c.state.suppression.length, 0, `unread: ${text}`);
    await read(k, "X1", "wants to talk", { quote }); c = await k.open(AT); assert.equal(c.state.suppression.length, 0, text); assert.equal(c.state.events.X1.kind, "wants to talk"); assert.ok((await owed(c)).some(o => o.id === "X1"));
  }
  for (const s of ["Sounds good, thanks!", "Friday is fine, thanks"]) assert.notEqual(classify({ kind: "reply", text: s }), "no");
  for (const s of ["We're all set, thanks", "All set, thanks", "No more emails please", "Not for me, cheers", "STOP"]) assert.equal(classify({ kind: "reply", text: s }), "no", s);
  assert.ok(plainNo("No thanks, please take me off your list.")); assert.ok(!plainNo("Don't bother with a call, the page will do nicely."));
});
test("a quote has to be in the message, and it can't hide the no beside it", async t => {
  const text = "Yes please, send it. Actually no, never mind.", k = kit(t, inbox(mail("X1", RUTH, text), mail("X2", RUTH, "Yes, send the plan, then stop emailing me", { received: "2027-01-14T10:05" }))); await sent(k); await P.replies(await k.open(AT));
  await assert.rejects(async () => saveReading(await k.open(AT), [], { id: "X1", as: "wants to talk", about: "none", quote: "Yes, tomorrow" }), /isn't in X1/);
  await read(k, "X1", "wants to talk", { quote: "Yes please, send it." }); await read(k, "X2", "wants to talk", { quote: "Yes, send the plan" });
  for (const o of (await owed(await k.open(AT))).filter(o => /^X/.test(o.id))) { assert.equal(o.draft, "", o.text); assert.match(o.needs, /might be a no/); }
});

test("an ordinary title nobody has decided about is a question", async t => {
  for (const [title, want] of [["Facility Manager", "hold"], ["Office Mgr", "hold"], ["Office Services Manager", "hold"], ["HR Business Partner", "hold"], ["Finance Director", "stop"], ["Office Manager", "ready"]]) assert.equal(await stage(kit(t, { "data/contacts.csv": s => s.replace("Halloran,Office Manager", `Halloran,${title}`) }), "C01"), want, title);
});
test("a high cost names the step that causes it, and bounces name the addresses", async t => {
  const cost = await tune(await kit(t, { "data/costs.csv": s => s.replace("hours,14", "hours,400") }).open()); assert.equal(cost.weakest, "money"); assert.equal(cost.change.part, "write"); assert.doesNotMatch(JSON.stringify(cost.change), /hour is worth/); assert.match(cost.change.why, /Research and checking/);
  const well = await tune(await kit(t, { "data/costs.csv": s => s.replace("hours,14", "hours,400"), "data/season-parts.csv": s => s.replace("write,9,340", "write,30,340") }).open()); assert.match(well.change.do, /Research and checking/);
  const back = await tune(await kit(t, { "data/season-parts.csv": s => s.replace("mailbox,340,349", "mailbox,300,349") }).open()); assert.equal(back.weakest, "mailbox"); assert.equal(back.change.part, "people"); assert.match(back.change.variable, /address check/); assert.match(back.change.how, /Don't test/);
});
test("words nobody has understood still hold that person after a reset", async t => {
  const k = kit(t, inbox()); await sent(k); heard(await k.open(AT), { id: "C05", words: "She waved me off at the door.", by: "Luca" }); assert.equal((await anythingNew(await k.open(AT))).length, 1, "the desk sees it with an empty inbox"); await P.replies(await k.open(AT)); assert.equal((await k.open(AT)).state.suppression.length, 0);
  nextCampaign(k); assert.equal(await stage(k, "C05"), "hold"); assert.ok(!plainNo("All good, thanks."));
});
test("a draft doesn't ignore the day somebody asked for, and the desk says when a month is its own guess", async t => {
  const k = kit(t, inbox(mail("X1", RUTH, "Yes please. Wednesday would suit me."), mail("X2", "omar.vance@marlowlibrary.example", "Ask me later."))); await sent(k); await P.replies(await k.open(AT)); await read(k, "X1", "wants to talk", { quote: "Yes please." }); await read(k, "X2", "later");
  const all = await owed(await k.open(AT)), by = id => all.find(o => o.id === id); assert.equal(by("X1").draft, ""); assert.match(by("X1").needs, /named Wednesday/); assert.match(by("X2").read, /gave no date.*your own setting/);
});
