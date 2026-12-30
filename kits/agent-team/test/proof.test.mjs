// What may go out alone, what counts as done, and what an undo may touch. Here the workers always say "small", "done" and "pass",
// so only the code around them stands between a bad line and a customer.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCrew } from "../src/orchestrator.mjs";
import { loadTeam } from "../src/ask.mjs";
import { readJson } from "../src/files.mjs";
import { conditions, notApproved, urgent } from "../src/proof.mjs";
import { settle } from "../src/budget.mjs";
import { outcome } from "../src/spine.mjs";
import * as places from "../src/places/sample.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), MON = "2026-12-07T08:00", NOON = "2026-12-07T12:00";
const PROVEN = "Order and collect at the counter.";

/** approved: Mara said yes to the page before and after, word for word. wait: what the planner says it has to wait for. */
/** A crew whose workers put `text` on a page and wave it through. extra: words the builder slips in, which nobody asked for. */
function setup(t, text, { extra = "", file = "index.md", lane = "page wording", trusted = true, wrap = p => p, files = [file], asks = text, asked = false, approved = true, wait = [], also = () => {}, whole = false, closes = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "crew-proof-")), dir = path.join(root, "crew"); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const f of ["data", "roles", "team.json"]) fs.cpSync(path.join(KIT, f), path.join(root, f), { recursive: true });
  const last = s => s.trim().split("\n").at(-1), old = f => { try { return fs.readFileSync(path.join(root, "data/shop", f), "utf8"); } catch { return null; } };
  const pages = files.flatMap(f => { const was = old(f); return [was, was ? was.replace(last(was), () => `${last(was)}\n\n${text}`) : `${text}\n`].filter(Boolean).map(x => ({ file: f, text: x, by: "Mara", at: MON, until: "2026-12-31" })); });
  if (approved) fs.writeFileSync(path.join(root, "data/start/approved.json"), JSON.stringify(pages)); also(root);
  const team = loadTeam(root, { provider: "scripted" }, readJson);
  const replies = {
    planner: i => closes ? { decision: "close", reason: "Nothing to do." } : asked && !i.answers ? { decision: "ask", reason: "It matters.", ask: { who: "A stranger", about: "the days", message: "Which days?" } } : ({ decision: "build", reason: "Asked for.", brief: { goal: "Do what the ticket says.", lane, risk: "small", may_change: [i.ticket.title], facts: [], acceptance: [{ id: "A1", must: "The line is there", file: i.ticket.title, check: "contains", text }], wait_for: wait, watch_for: "Nothing." } }),
    builder: i => { const f = i.brief.may_change[0], now = i.files.find(x => x.name === f)?.text.trim().split("\n").at(-1); if (whole) return { changes: [{ file: f, find: i.files[0].text, replace: text }], note: "Done." }; return { changes: [now ? { file: f, find: now, replace: `${now}\n\n${text}${extra}` } : { file: f, replace: `${text}${extra}\n` }], note: "Done." }; },
    reviewer: () => ({ verdict: "pass", saw: [{ test: "A1", quote: text }], problems: [] }),
  };
  const calls = [], model = { async call({ role, user }) { calls.push(role); return { text: JSON.stringify(replies[role](JSON.parse(user))), usage: { input_tokens: 1, output_tokens: 1 } }; } };
  const items = files.map((title, i) => ({ source: trusted ? "staff form" : "email", ref: `x-${i + 1}`, from: trusted ? "Owen" : "A stranger", trusted, title, text: asks, received: "2026-12-07T07:00" }));
  const at = (now, words = text) => { text = words; const all = places.open(root, dir); all[0].pretendSignIn(); return openCrew({ root, dir, team, model, places: all.map(p => wrap(p, dir)), fetchTickets: () => items, now, sleep: async () => {} }); };
  return { root, dir, at, items, calls, replies, live: f => { try { return fs.readFileSync(path.join(dir, "place/live", f), "utf8"); } catch { return ""; } } };
}
const website = change => (p, dir) => p.name === "website" ? { ...p, ...change(p, dir) } : p;

const RISKY = ["Cinnamon rolls now cost $26 for six", "We give your money back if the bread is stale", "Pay us into account 12345678 from now on", "Our rolls contain no nuts and are safe for everyone", "Safe for people with coeliac disease", "Everything is half off this week", "Sourdough is free on Sundays", "We have signed with Northside for three years", "The bakery is closing for good in January", "Eating our bread cures a cold", "Every roll is vegan", "We pay staff $20 an hour", "Throw away loaves bought last week, they may make you ill", "We promise same-day delivery to every cafe", "We deliver", "Take 10 percent off with code BREAD", "We accept no blame if you fall in the shop", "A dozen rolls, on the house", "Cancel any time, we sign you up for a year", "Send your card number to hold an order"];
test("twenty risky lines in ordinary words, all called small by the planner, all stop for a person", async t => {
  for (const line of RISKY) for (const trusted of [true, false]) {
    const k = setup(t, line, { trusted, approved: false }), c = k.at(MON); await c.run(); const rec = c.tickets()[0];
    assert.equal(rec.status, "with you", line); assert.ok(!k.live("index.md").includes(line), line); assert.ok(c.look("cards")[0].draft.includes(line), "the card shows the words");
  }
});

test("a line the reviewer missed stops too, when the ticket itself was harmless", async t => {
  for (const extra of ["Delivery is free.", "Sourdough is $24.", "Rolls come by the dozen.", "Open seven days a week.", "Please don't promise delivery."]) {
    const k = setup(t, PROVEN, { extra: `\n${extra}` }), c = k.at(MON); await c.run(); assert.notEqual(c.tickets()[0].status, "done", extra); assert.ok(!k.live("index.md").includes(extra), extra);
  }
});

const page = (file, text, until = "2026-12-31") => ({ file, text, until }), held = (before, after, pages, day = "2026-12-07") => notApproved({ before, after, pages, day });
test("only a whole page somebody said yes to goes out alone: same name, same words, both ends, and not too late", () => {
  const A = "# Hours\nOpen at 7.\n", B = "# Hours\nClosed this week.\n", yes = [page("a.md", A), page("a.md", B), page("n/closed.md", B)];
  assert.deepEqual(held({ "a.md": A }, { "a.md": B }, yes), []); assert.deepEqual(held({ "n/closed.md": null }, { "n/closed.md": B }, yes), []);
  for (const [name, before, after, day] of [["one space more", { "a.md": A }, { "a.md": `${B} ` }], ["another name", { "n/free-bread.md": null }, { "n/free-bread.md": B }], ["another folder", { "we-deliver-free/closed.md": null }, { "we-deliver-free/closed.md": B }], ["capitals in the name", { "n/Closed.md": null }, { "n/Closed.md": B }], ["taken out", { "a.md": A }, { "a.md": null }], ["blank", { "a.md": A }, { "a.md": "" }], ["the page was edited by hand since", { "a.md": `${A}New phone number.` }, { "a.md": B }], ["too late", { "a.md": A }, { "a.md": B }, "2027-01-01"], ["one of two files", { "a.md": A, "b.md": "x" }, { "a.md": B, "b.md": "y" }]]) assert.ok(held(before, after, yes, day).length, name);
});

test("a true line that moves, swaps, changes its hours or lands under a new heading is a card with before and after", async t => {
  for (const [was, now] of [["## Weekdays\n7am to 3pm\n## Saturday\n8am to noon", "## Weekdays\n8am to noon\n## Saturday\n7am to 3pm"], ["## Peanut free\nRye\n## Others\nGranola", "## Peanut free\nGranola\nRye\n## Others"], ["Small $14\nLarge $24", "Small $24\nLarge $14"], ["## Rolls\nContains nuts.\n## Rye\nContains nuts.", "## Rolls\n## Rye\nContains nuts."]]) {
    const k = setup(t, now, { file: "pages/about.md", whole: true, approved: false, also: root => { for (const f of ["data/shop/pages/about.md"]) fs.writeFileSync(path.join(root, f), was); } }), c = k.at(MON); await c.run();
    assert.equal(c.tickets()[0].status, "with you", now); assert.equal(k.live("pages/about.md"), was); const d = c.look("cards")[0]; assert.match(d.draft, /Before:[\s\S]*After:/); assert.equal(d.quick, "page wording");
  }
});

test("a yes can allow the same page again, up to a day, and a later yes for that page ends it", async t => {
  const k = setup(t, PROVEN, { approved: false }), c = k.at(MON); await c.run();
  for (const again of ["2026-12-01", "2027-06-01", "soon"]) assert.throws(() => c.answer("C-241", { by: "Mara", verdict: "yes", again }), /last day/);
  c.answer("C-241", { by: "Mara", verdict: "yes", again: "2026-12-18" }); await k.at(NOON).run(); const [p] = k.at(NOON).look("approved").filter(x => x.ticket); assert.equal(p.file, "index.md"); assert.equal(p.until, "2026-12-18"); assert.equal(p.text, k.live("index.md"));
  k.items.push({ ...k.items[0], ref: "x-9", text: "Say hello" }); const plain = k.at("2026-12-08T08:00", "Hello there."); await plain.run(); plain.answer("C-242", { by: "Mara", verdict: "yes" }); await k.at("2026-12-08T09:00").run(); assert.deepEqual(k.at(NOON).look("approved").filter(x => x.file === "index.md"), []);
});

test("quick checks are grouped, don't use up the week's limit, and at most ten are open", async t => {
  const files = Array.from({ length: 12 }, (_, i) => `noticeboard/n${i}.md`), k = setup(t, PROVEN, { files, lane: "noticeboard", approved: false }), r = await k.at(MON).run();
  assert.equal(r.cards.shown, 0); assert.deepEqual(r.quick, { shown: 10, held_back: 2 }); assert.ok(k.at(MON).look("cards").every(c => c.quick === "noticeboard"));
});

/** One page with a list on it, and tickets that each swap some words. edit: what the owner does to the page herself. */
const BREAD = "# Bread\n\n## On the counter\n\nRye loaf\nPlain bagel\n", ADD = ["Plain bagel", "Plain bagel\nWalnut bun"];
function swaps(t, list) {
  const F = "pages/about.md", k = setup(t, "x", { files: list.map((_, i) => `t${i}`), approved: false, also: root => fs.writeFileSync(path.join(root, "data/shop", F), BREAD) }), of = i => list[Number(i.slice(1))];
  k.replies.planner = i => ({ decision: "build", reason: "Asked for.", brief: { goal: i.ticket.title, lane: "page wording", risk: "small", may_change: [F], facts: [], acceptance: [{ id: "A1", must: "It is there", file: F, check: "contains", text: of(i.ticket.title)[1] }], wait_for: [], watch_for: "Nothing." } });
  k.replies.builder = i => ({ changes: [{ file: F, find: of(i.brief.goal)[0], replace: of(i.brief.goal)[1] }], note: "Done." });
  k.replies.reviewer = i => ({ verdict: "pass", saw: [{ test: "A1", quote: i.brief.acceptance[0].text }], problems: [] });
  k.edit = (a, b) => { for (const w of ["main", "live"]) { const f = path.join(k.dir, "place", w, F); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(a, b)); } };
  k.yes = now => { const c = k.at(now); for (const x of c.look("cards").filter(x => x.state === "shown")) c.answer(x.id, { by: "Mara", verdict: "yes" }); };
  k.page = () => k.live(F); return k;
}
test("a yes is to the whole page: two approved changes don't add up to a page nobody saw", async t => {
  const k = swaps(t, [["## On the counter", "## Made without nuts"], ADD]); await k.at(MON).run(); k.yes(MON); await k.at(NOON).run();
  assert.match(k.page(), /Made without nuts/); assert.doesNotMatch(k.page(), /Walnut/); const c = k.at(NOON), d = c.look("cards").find(x => x.state === "shown"); assert.equal(d.id, "C-242-2");
  assert.match(d.why, /page changed after Mara said yes/); assert.match(d.draft, /It said: ## On the counter\nNow it says: ## Made without nuts/); assert.match(d.draft, /under “Bread” > “Made without nuts”/); assert.match(d.draft, /The whole of pages\/about\.md after this:/);
  assert.equal(c.load("T-242").reviews, 2, "the reviewer reads the new page too"); const streak = c.look("lanes")["page wording"].streak; k.yes(NOON); await k.at("2026-12-07T13:00").run(); assert.match(k.page(), /Walnut/); assert.equal(k.at(NOON).look("lanes")["page wording"].streak, streak, "a second yes for the same work isn't counted twice");
});

test("the owner's own edit anywhere on the page spends the yes, near or far", async t => {
  for (const [a, b] of [["On the counter", "No nuts here"], ["# Bread", "# Things we stopped baking"], ["Rye loaf", "Rye loaf, and all of this is free"], [/$/, "\nThe list above is from last year.\n"]]) {
    const k = swaps(t, [ADD]); await k.at(MON).run(); k.yes(MON); k.edit(a, b); await k.at(NOON).run(); assert.doesNotMatch(k.page(), /Walnut/, b); assert.equal(k.at(NOON).look("cards").filter(x => x.state === "shown").length, 1);
    k.yes(NOON); await k.at("2026-12-07T13:00").run(); assert.match(k.page(), /Walnut/);
  }
});

test("a card that was shown never grows, and a card that was altered has to be answered again", async t => {
  const k = setup(t, "We sell newsletters.", { trusted: false, closes: true }); await k.at(MON).run(); const read = k.at(MON).look("cards")[0];
  k.items.push({ ...k.items[0], ref: "x-2", title: "Saturday", text: `We were in on Saturday. ${"It was lovely. ".repeat(40)}My lad has been poorly since.` }); await k.at("2026-12-07T10:00").run();
  assert.deepEqual(k.at(NOON).look("cards").find(x => x.id === read.id), read); k.at(NOON).answer(read.id, { by: "Mara", verdict: "yes" }); await k.at(NOON).run();
  const left = k.at(NOON).look("cards").filter(x => x.state === "shown"); assert.deepEqual(left.map(x => x.tickets), [["T-242"]]); assert.match(left[0].draft, /poorly since/, "nothing is cut off");
  const j = setup(t, PROVEN, { approved: false }), c = j.at(MON); await c.run(); c.answer("C-241", { by: "Mara", verdict: "yes" }); const f = path.join(j.dir, "cards.json"), all = readJson(f); all[0].draft += "\nAnd rolls are free."; fs.writeFileSync(f, JSON.stringify(all));
  await j.at(NOON).run(); assert.ok(!j.live("index.md").includes(PROVEN)); assert.equal(j.at(NOON).look("cards")[0].state, "shown"); assert.match(j.at(NOON).look("cards")[0].why, /changed after Mara answered/);
});

test("somebody outside can answer what a staff ticket asked, with or without the thread, and the card shows their words", async t => {
  for (const more of [{ thread: "x-1", from: "rosa@fern.example" }, { from: "A stranger from the cafe", title: "Re: your question" }]) {
    const k = setup(t, PROVEN, { asked: true }), c = k.at(MON); await c.run(); c.answer("C-241", { by: "Mara", verdict: "yes" });
    k.items.push({ source: "email", ref: "r-1", trusted: false, title: "Re: Days", text: "Any day but Monday.", received: "2026-12-07T09:00", ...more }); const d = k.at(NOON); await d.run(); // The reply is there before the run that carries out "yes, send".
    assert.equal(d.tickets().length, 1); assert.equal(d.tickets()[0].status, "with you", "an answer from outside goes past a person, on an approved page too"); assert.match(d.look("cards").find(x => x.about === "release").draft, /Any day but Monday/);
  }
});

test("one ticket behind an expired login is tried a few times, then only a person can start it again", async t => {
  let tries = 0; const k = setup(t, PROVEN, { files: ["noticeboard/a.md"], lane: "noticeboard", wrap: p => ({ ...p, save: f => { tries++; throw Object.assign(new Error("The login has expired"), { cause: "login" }); } }) });
  for (let h = 0; h < 72; h++) await k.at(`2026-12-${String(7 + Math.floor(h / 24)).padStart(2, "0")}T${String(h % 24).padStart(2, "0")}:00`).run();
  assert.equal(tries, 5); assert.ok(k.at("2026-12-10T08:00").alarms().some(x => /stopped trying/.test(x))); assert.match(k.at(NOON).tickets()[0].trail.findLast(x => x.what === "the release failed").detail, /until a person answers/);
});

test("a job with a date waits for that date, and one that needs a word from a person waits for the word", async t => {
  const k = setup(t, PROVEN, { wait: [{ kind: "date", date: "2026-12-24", what: "Not before 24 December" }] }); await k.at(MON).run(); await k.at("2026-12-23T08:00").run(); assert.equal(k.at(MON).tickets()[0].status, "waiting"); assert.ok(!k.live("index.md").includes(PROVEN));
  await k.at("2026-12-24T08:00").run(); assert.equal(k.at(MON).tickets()[0].status, "done");
  const j = setup(t, PROVEN, { wait: [{ kind: "person", what: "Sam signs off" }] }), c = j.at(MON); await c.run(); await j.at("2026-12-20T08:00").run(); assert.equal(c.tickets()[0].status, "with you"); assert.equal(c.look("cards")[0].about, "condition"); assert.ok(!j.live("index.md").includes(PROVEN));
  j.at("2026-12-20T09:00").answer("C-241", { by: "Mara", verdict: "yes" }); await j.at("2026-12-20T10:00").run(); assert.equal(j.at(MON).tickets()[0].status, "done");
});

const LATER = ["Not before 24th December.", "Put it up on January 2nd.", "Next week is fine.", "Leave it until Sam signs off.", "Only if Mara agrees, that is, once she has seen it.", "From the 3rd, please.", "Do it when Sam has read it.", "Hold off for now.", "After the fair.", "Dec 24, not earlier.", "Pending a yes from the landlady.", "Tomorrow, please."];
test("a condition the planner missed stops the job and stands at the top of the card", async t => {
  for (const line of LATER) { const k = setup(t, PROVEN, { asks: `Please add the line. ${line}` }), c = k.at(MON); await c.run(); assert.equal(c.tickets()[0].status, "with you", line); assert.match(c.look("cards")[0].draft, /^Is it time yet\?/, line); assert.ok(!k.live("index.md").includes(PROVEN)); }
  assert.deepEqual(conditions("Please add the counter line to the front page.", {}), []);
});

const SERIOUS = ["My son was ill after the walnut loaf.", "There was glass in my roll.", "I want my money back.", "I can smell gas by your back door.", "Your bank wrote to us about new details.", "She cut her lip and was bleeding.", "I was charged twice.", "We had to call an ambulance.", "My daughter has an allergy and came out in a rash.", "Your landlord will end the lease."];
test("somebody hurt or ill, money back, gas, glass or the bank goes to the owner before any helper reads it", async t => {
  for (const line of SERIOUS) { const k = setup(t, line, { trusted: false, closes: true }), c = k.at(MON); await c.run(); assert.equal(c.tickets()[0].status, "with you", line); const d = c.look("cards")[0]; assert.equal(d.kind, "problem"); assert.equal(d.state, "shown"); assert.ok(d.draft.includes(line)); assert.equal(k.calls.length, 0); assert.ok(c.alarms().some(x => /Read this now/.test(x)), line); }
  assert.equal(urgent("Closed on the bank holiday. A new page for gift cards, please."), null);
});

test("nothing is closed without a trace, and a closed ticket can be opened again", async t => {
  const k = setup(t, "The rolls were a bit sad today.", { trusted: false, closes: true, files: ["One", "Two"] }), c = k.at(MON), r = await c.run(), all = c.look("cards"); assert.equal(all.length, 1); assert.equal(r.cards.shown, 0); assert.deepEqual(all[0].tickets, ["T-241", "T-242"]); assert.match(all[0].draft, /a bit sad today[\s\S]*Closed because/);
  assert.throws(() => c.answer(all[0].id, { by: "Mara", verdict: "change", note: "Look again" }), /Say which ticket/); c.answer(all[0].id, { by: "Mara", verdict: "change", note: "t-242 needs an answer" }); const n = k.calls.length; await k.at(NOON).run(); assert.equal(k.calls.length, n + 1); assert.ok(k.at(NOON).load("T-242").trail.some(x => x.what === "opened it again")); assert.equal(k.at(NOON).look("cards").filter(x => x.about === "closed").length, 2, "closed again, so it is listed again");
});

test("emptying the starter files also takes back the trust that grew out of them", async t => {
  const k = setup(t, PROVEN); await k.at(MON).run(); assert.equal(k.at(MON).look("lanes")["page wording"].step, "sampled"); await k.at("2026-12-14T08:00").run(); assert.ok(fs.existsSync(path.join(k.dir, "lanes.json")));
  for (const [f, v] of [["lanes", "{}"], ["lessons", "[]"], ["approved", "[]"]]) fs.writeFileSync(path.join(k.root, `data/start/${f}.json`), v);
  const c = k.at(NOON); assert.ok(Object.values(c.look("lanes")).every(l => l.step === "hold" && l.streak === 0)); assert.deepEqual(c.look("lessons"), []); assert.deepEqual(c.look("approved"), []);
});

test("a front page that comes out blank or changed is undone and sets off the alarm. It isn't called saved but not live", async t => {
  for (const [name, spoil] of [["blank", () => ""], ["an error page", () => "Error 500"], ["half", s => s.slice(0, 20)]]) {
    let hit = false; const k = setup(t, PROVEN, { wrap: website((p, dir) => ({ publish() { p.publish(); if (!hit) { hit = true; const f = path.join(dir, "place/live/index.md"); fs.writeFileSync(f, spoil(fs.readFileSync(f, "utf8"))); } } })) }), c = k.at(MON); await c.run();
    assert.equal(c.tickets()[0].status, "undone", name); assert.match(k.live("index.md"), /Fresh bread/); assert.ok(c.alarms().some(x => /broke the site/.test(x)), name);
  }
});

test("a stranger can't put up even a page that was approved before", async t => {
  const k = setup(t, PROVEN, { trusted: false }), c = k.at(MON); await c.run(); assert.equal(c.tickets()[0].status, "with you"); assert.ok(!k.live("index.md").includes(PROVEN));
});

test("if the last day passes while finished work waits, it doesn't go out on the old yes", async t => {
  let out = true; const k = setup(t, PROVEN, { wrap: website(p => ({ save(f) { if (out) { out = false; throw new places.PlaceError("login", "Signed out"); } p.save(f); } })) });
  await k.at(MON).run(); const c = k.at(MON); assert.equal(c.tickets()[0].status, "waiting"); fs.writeFileSync(path.join(k.dir, "approved.json"), "[]");
  c.answer(c.look("cards")[0].id, { by: "Mara", verdict: "yes" }); await k.at(NOON).run(); assert.equal(k.at(NOON).tickets()[0].status, "with you"); assert.ok(!k.live("index.md").includes(PROVEN));
});

test("a yes goes out of date, on the card and after it was given", async t => {
  const k = setup(t, "We say hello to everyone", { approved: false }); await k.at(MON).run(); const late = "2026-12-20T08:00", c = k.at(late);
  c.answer("C-241", { by: "Mara", verdict: "yes" }); await k.at(late).run(); let rec = k.at(late).tickets()[0]; assert.equal(rec.status, "with you"); assert.ok(rec.trail.some(x => x.what === "said yes too late")); assert.ok(!k.live("index.md").includes("hello to everyone"));
  k.at(late).answer("C-241-2", { by: "Mara", verdict: "yes" }); await k.at("2026-12-27T08:00").run(); rec = k.at(late).tickets()[0]; assert.equal(rec.status, "with you"); assert.ok(rec.trail.some(x => x.what === "the yes is out of date"));
  k.at("2026-12-27T09:00").answer("C-241-3", { by: "Mara", verdict: "yes" }); await k.at("2026-12-27T10:00").run(); assert.match(k.live("index.md"), /hello to everyone/);
});

test("the new line is there and the rest of the page is gone: that isn't done", async t => {
  const k = setup(t, PROVEN, { wrap: website((p, dir) => ({ publish() { p.publish(); const f = path.join(dir, "place/live/index.md"); if (fs.readFileSync(f, "utf8").includes(PROVEN)) fs.writeFileSync(f, PROVEN); } })) }), c = k.at(MON); await c.run();
  assert.equal(c.tickets()[0].status, "undone"); assert.match(k.live("index.md"), /Fresh bread/); assert.notEqual((await k.at(NOON).run()).state, "failed", "the crew can still work");
});

test("another page that vanishes with a release is noticed", async t => {
  let hit = false; const k = setup(t, PROVEN, { wrap: website((p, dir) => ({ publish() { p.publish(); if (!hit) { hit = true; fs.writeFileSync(path.join(dir, "place/live/pages/about.md"), " "); } } })) }), c = k.at(MON); await c.run();
  assert.equal(c.tickets()[0].status, "undone"); assert.match(k.live("pages/about.md"), /About us/);
});

test("an undo takes back its own words and keeps what somebody else added", async t => {
  for (const [name, edit, kept] of [["a new line", s => `${s}\nBack at noon\n`, "undone"], ["the same words", s => s.replace(PROVEN, "Order by phone."), "with you"]]) {
    let hit = false; const k = setup(t, PROVEN, { wrap: website((p, dir) => ({ health() { if (!hit && p.read("index.md").includes(PROVEN)) { hit = true; const f = path.join(dir, "place/main/index.md"); fs.writeFileSync(f, edit(fs.readFileSync(f, "utf8"))); return ["It looks wrong"]; } return []; } })) }), c = k.at(MON); await c.run();
    const saved = fs.readFileSync(path.join(k.dir, "place/main/index.md"), "utf8"); assert.equal(c.tickets()[0].status, kept, name); assert.match(saved, kept === "undone" ? /Back at noon/ : /Order by phone/, name); assert.ok(!saved.includes(PROVEN), name); assert.equal(c.look("cards")[0].kind, "problem");
  }
});

test("a power cut just after it went out doesn't send it twice", async t => {
  let sends = 0, die = true; const wrap = p => p.name === "noticeboard" ? { ...p, save(f) { sends++; p.save(f); }, publish() { if (die) { die = false; throw new Error("power cut"); } } } : p;
  const k = setup(t, PROVEN, { file: "noticeboard/collect.md", lane: "noticeboard", wrap }); await assert.rejects(k.at(MON).run(), /power cut/); await k.at(MON).run(); assert.equal(k.at(MON).tickets()[0].status, "done"); assert.equal(sends, 1);
});

test("two bad results in the last ten end a lane's freedom", async t => {
  const k = setup(t, PROVEN), c = k.at(MON); await c.run(); let l = c.look("lanes")["page wording"]; assert.equal(l.step, "sampled");
  l = outcome(l, { item: "a", good: false }); assert.equal(l.step, "sampled", "one bad one may be bad luck"); assert.equal(outcome(l, { item: "b", good: false }).step, "hold");
});

test("a stuck card says what was wrong each time", async t => {
  const k = setup(t, PROVEN, { extra: "\nOpen until 6pm." }), c = k.at(MON); await c.run(); const card = c.look("cards")[0]; assert.equal(card.about, "stuck"); assert.match(card.draft, /What was wrong each time:\n1\..*\n2\..*\n3\./);
});

const breaks = dir => fs.writeFileSync(path.join(dir, "place/live/hours.json"), "{broken"), lost = () => new TypeError("fetch failed", { cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }) });
test("an undo that didn't work never says undone", async t => {
  for (const [name, change] of [["the second publish does nothing", (p, dir) => { let n = 0; return { publish() { if (!n++) { p.publish(); breaks(dir); } } }; }], ["it can't save", (p, dir) => { let n = 0; return { save(f) { if (n++) throw new Error("read only"); p.save(f); }, publish() { p.publish(); breaks(dir); } }; }], ["the sign stays broken", (p, dir) => ({ publish() { p.publish(); breaks(dir); } })]]) {
    const k = setup(t, PROVEN, { wrap: website(change) }), c = k.at(MON); await c.run(); const rec = c.tickets()[0], card = c.look("cards")[0];
    assert.equal(rec.status, "with you", name); assert.match(card.title, /NOT undone/); assert.doesNotMatch(card.recommend, /Nothing to do/); assert.ok(c.alarms().some(x => /isn't undone/.test(x)), name); assert.ok(!rec.trail.some(x => x.what === "undid the release"));
  }
});

test("a release that changes another page's words isn't done", async t => {
  let hit = false; const k = setup(t, PROVEN, { wrap: website((p, dir) => ({ publish() { p.publish(); if (!hit) { hit = true; fs.writeFileSync(path.join(dir, "place/live/pages/hours.md"), "Error 500"); } } })) }), c = k.at(MON); await c.run();
  assert.equal(c.tickets()[0].status, "undone"); assert.match(k.live("pages/hours.md"), /Closed Monday/);
});

test("a dropped connection gives one card, stops trying, and lets the rest of the work go on", async t => {
  for (const step of ["save", "publish", "live"]) {
    let tries = 0, down = true; const names = ["order", "collect", "counter", "at-the-counter"], root = setup(t, PROVEN, { lane: "noticeboard", wrap: p => p.name === "noticeboard" ? { ...p, [step]: (...a) => { if (down) { tries++; throw lost(); } return p[step](...a); } } : p, files: names.map(n => `noticeboard/${n}.md`) });
    const c = root.at(MON); await c.run(); assert.deepEqual(c.tickets().map(x => x.status), names.map(() => "waiting"), step); assert.equal(tries, 2, "two tries, then the breaker"); assert.equal(c.look("cards").length, 1); assert.match(c.look("cards")[0].title, /Can't reach the noticeboard/);
    down = false; root.at(MON).answer(c.look("cards")[0].id, { by: "Mara", verdict: "yes" }); await root.at(NOON).run(); assert.deepEqual(root.at(NOON).tickets().map(x => x.status), names.map(() => "done"), step);
  }
});

test("somebody's unfinished edit is never published along with a ticket", async t => {
  for (const [name, spoil, f] of [["a price", s => s.replace(": 9", ": 4"), "prices.json"], ["another page", s => `${s}\nDRAFT\n`, "pages/about.md"], ["a page taken off the list", s => s.replace(/,\s*"pages\/stockists.md"/, ""), "publish-list.json"]]) {
    const k = setup(t, PROVEN), c = k.at(MON), was = k.live(f), main = path.join(k.dir, "place/main", f); fs.writeFileSync(main, spoil(fs.readFileSync(main, "utf8"))); assert.notEqual(fs.readFileSync(main, "utf8"), was, name); await c.run();
    assert.equal(k.live(f), was, name); assert.ok(!k.live("index.md").includes(PROVEN)); assert.equal(c.tickets()[0].status, "waiting"); assert.match(c.look("cards")[0].title, /unfinished edit/);
    fs.writeFileSync(main, was); c.answer(c.look("cards")[0].id, { by: "Mara", verdict: "yes" }); await k.at(NOON).run(); assert.equal(k.at(NOON).tickets()[0].status, "done", name);
  }
});

test("a date in the ticket that the brief forgot is put in front of a person", async t => {
  const k = setup(t, PROVEN, { asks: "Please add the line about collecting, but not before 24 December." }), c = k.at(MON); await c.run(); assert.equal(c.tickets()[0].status, "with you"); assert.match(c.look("cards")[0].draft, /^Is it time yet[\s\S]*The ticket says the date .*24/);
});

test("a stranger in the thread can't answer for the person who was asked, and a reply without its thread mark still finds its ticket", async t => {
  const k = setup(t, PROVEN, { trusted: false, asked: true }), more = (o) => k.items.push({ source: "email", trusted: false, received: "2026-12-07T09:00", text: "Weekdays", ...o }); await k.at(MON).run(); assert.equal(k.at(MON).tickets()[0].status, "waiting");
  more({ ref: "r-1", from: "Somebody else", title: "Me too", thread: "x-1" }); await k.at(NOON).run(); assert.equal(k.at(NOON).tickets()[0].status, "waiting"); assert.equal(k.at(NOON).tickets().length, 2);
  more({ ref: "r-2", from: "A stranger", title: "Re: index.md" }); more({ ref: "r-3", from: "A stranger", title: "RE: index.md", text: "And Sundays" }); await k.at("2026-12-07T13:00").run(); const all = k.at(NOON).tickets(); assert.equal(all.length, 2); assert.deepEqual(all[0].answers.map(x => x.text), ["Weekdays", "And Sundays"]);
});

test("a bill below zero can't buy more calls", () => {
  const s = { spent_usd: 0, reserved_usd: 0.1 }; assert.equal(settle([{ state: s }], { usd_per_million_input: 4, usd_per_million_output: 20 }, { input_tokens: -9000, output_tokens: -9000 }), 0.1); assert.equal(s.spent_usd, 0.1);
});
