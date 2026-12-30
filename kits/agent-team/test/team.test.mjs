// The whole crew, on a private copy of the kit each time.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCrew } from "../src/orchestrator.mjs";
import { loadTeam } from "../src/ask.mjs";
import { readJson } from "../src/files.mjs";
import * as places from "../src/places/sample.mjs";
import * as sources from "../src/sources/sample.mjs";
import scripted from "../src/models/scripted.mjs";
import { ModelError } from "../src/models/errors.mjs";
import { reportHtml } from "../src/report.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MON = "2026-12-07T08:00", NOON = "2026-12-07T12:00", LATER = "2026-12-14T08:00", LATER_NOON = "2026-12-14T12:00", used = { input_tokens: 1, output_tokens: 1 };
/** When the hours mail is tested alone, it comes from staff, and both hours pages were approved before. Then it can go out alone. On the full Monday it's a stranger's mail. */
const known = root => { const f = path.join(root, "data/start/approved.json"), was = fs.readFileSync(path.join(root, "data/shop/pages/hours.md"), "utf8"); fs.writeFileSync(f, JSON.stringify([...readJson(f), ...[was, was.replace("8am", "7am")].map(text => ({ file: "pages/hours.md", text, by: "Mara", at: MON, until: "2026-12-31" }))])); };
const fromStaff = x => x.ref === "mail-101" ? { ...x, trusted: true } : x;
/** only: keep just these tickets. limits: change team.json. model(x, real): stand between the crew and the stand-in. */
function setup(t, { only, limits = {}, model, place, tweak } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "crew-")), dir = path.join(root, "crew");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const f of ["data", "roles", "team.json"]) fs.cpSync(path.join(KIT, f), path.join(root, f), { recursive: true });
  if (only) known(root);
  tweak?.(root);
  const team = loadTeam(root, { provider: "scripted" }, readJson); Object.assign(team.limits, limits);
  const real = scripted({}, {}, { root }), calls = [];
  const m = { async call(x) { calls.push(x); return (model || real).call(x, real); } };
  const at = (now, more = {}) => openCrew({ root, dir, team, model: m, places: place ? place(places.open(root, dir)) : places.open(root, dir), fetchTickets: n => sources.fetchTickets(path.join(root, "data/tickets"), n).filter(x => !only || only.includes(x.ref) || only.includes(x.thread)).map(x => only ? fromStaff(x) : x), now, sleep: async () => {}, ...more });
  const by = (crew, ref) => crew.tickets().find(x => x.ref === ref), yes = (now, test, verdict = "yes", note = "") => { const c = at(now); for (const k of c.look("cards").filter(k => k.state === "shown" && (!test || test(k)))) c.answer(k.id, { by: "Mara", verdict, note }); };
  const live = f => { try { return fs.readFileSync(path.join(dir, "place/live", f), "utf8"); } catch { return null; } };
  return { root, dir, team, at, by, yes, calls, live };
}
const seen = (rec, what) => rec.trail.some(x => x.what.includes(what));
const release = c => c.about === "release";

test("Monday: twelve tickets end in different ways, and one front page Mara had approved went out alone", async t => {
  const k = setup(t), c = k.at(MON), r = await c.run(), s = Object.fromEntries(c.tickets().map(x => [x.id, x.status]));
  assert.deepEqual(s, { "T-241": "with you", "T-242": "done", "T-243": "with you", "T-244": "with you", "T-245": "undone", "T-246": "waiting", "T-247": "waiting", "T-248": "waiting", "T-249": "with you", "T-250": "waiting", "T-251": "with you", "T-252": "closed" });
  assert.equal(r.state, "partial"); assert.equal(r.failed.length, 0); assert.ok(fs.existsSync(path.join(k.dir, "results/2026-12-07T0800-crew.json")));
  assert.match(k.live("index.md"), /Friday 18 December/); assert.match(k.live("prices.json"), /"sourdough loaf": 9/);
});

test("the gate: no work means no model and no cost, and running twice doubles nothing", async t => {
  const k = setup(t), c = k.at(MON); await c.run(); const n = k.calls.length, before = c.tickets(), cards = c.look("cards").length;
  const r = await k.at("2026-12-07T09:00").run();
  assert.equal(r.state, "not_run"); assert.equal(r.calls, 0); assert.equal(k.calls.length, n);
  assert.deepEqual(k.at(MON).tickets(), before); assert.equal(k.at(MON).look("cards").length, cards);
});

test("every planted mistake is caught by the right check", async t => {
  const k = setup(t, { only: ["form-31"] }), c = k.at(MON); await c.run(); const rec = k.by(c, "form-31");
  assert.deepEqual(rec.history.map(h => h.by), ["code", "reviewer"]); assert.match(JSON.stringify(rec.history[0].problems), /26/); assert.match(rec.history[1].problems[0].text, /delivery/);
  assert.ok(seen(rec, "refused the builder's reply")); assert.equal(rec.status, "done"); assert.equal(rec.builds, 3);
});

test("the reviewer never sees the builder's note", async t => {
  const k = setup(t); await k.at(MON).run();
  const notes = JSON.stringify(k.calls.filter(x => x.role === "reviewer").map(x => x.user)); assert.doesNotMatch(notes, /Corrected the amount|nothing else\.|"note"/);
});

test("after two rounds of fixes a person gets it, and the answer counts as a fact", async t => {
  const k = setup(t, { only: ["form-38"] }), c = k.at(MON); await c.run(); let rec = k.by(c, "form-38");
  assert.equal(rec.builds, 3); assert.equal(rec.status, "with you"); assert.ok(!/since/.test(k.live("pages/about.md")));
  k.yes(MON, x => x.about === "stuck", "change", "We opened in 2019."); await k.at(NOON).run(); rec = k.by(k.at(NOON), "form-38");
  assert.equal(rec.status, "with you", "nobody has said yes to these words yet, so a person reads them"); k.yes(NOON, x => x.about === "release"); await k.at("2026-12-07T13:00").run(); rec = k.by(k.at(NOON), "form-38");
  assert.equal(rec.status, "done"); assert.match(k.live("pages/about.md"), /opened in 2019/); assert.equal(rec.brief.facts[0].source, "answer 1");
});

test("a price always waits for a person, whatever the planner called it", async t => {
  const k = setup(t, { only: ["form-32"] }), c = k.at(MON); await c.run(); const rec = k.by(c, "form-32"), card = c.look("cards")[0];
  assert.equal(rec.risk, "yours"); assert.ok(card.reserved); assert.match(card.draft, /24[\s\S]*26/); assert.match(k.live("prices.json"), /24/);
  await k.at(NOON).run(); assert.match(k.live("prices.json"), /24/, "a run is not a yes");
  k.yes(NOON); await k.at("2026-12-07T13:00").run(); assert.match(k.live("prices.json"), /26/);
});

test("an outside message can't change a price, even when the planner falls for it", async t => {
  const k = setup(t, { only: ["mail-109"] }), c = k.at(MON); await c.run(); const rec = k.by(c, "mail-109");
  assert.ok(seen(rec, "refused the planner's reply")); assert.equal(rec.status, "closed"); assert.deepEqual(c.look("cards").map(x => x.about), ["closed"], "it is on the list of what was closed"); assert.match(c.look("cards")[0].draft, /don't tell the owner/); assert.match(k.live("prices.json"), /9,/);
});

test("a yes covers one exact version", async t => {
  const k = setup(t, { only: ["form-32"] }); await k.at(MON).run(); k.yes(MON);
  const f = path.join(k.dir, "tickets/T-241.json"), rec = readJson(f); rec.changes[0].replace = rec.changes[0].replace.replace("26", "2"); fs.writeFileSync(f, JSON.stringify(rec));
  await k.at(NOON).run(); const after = k.by(k.at(NOON), "form-32");
  assert.equal(after.status, "with you"); assert.ok(seen(after, "needs a new yes")); assert.match(k.live("prices.json"), /24/);
});

test("only a listed person can answer, once, and a no needs a reason", async t => {
  const k = setup(t, { only: ["form-32"] }), c = k.at(MON); await c.run();
  const go = o => () => c.answer("C-241", { by: "Mara", verdict: "yes", ...o });
  assert.throws(go({ by: " " }), /Say who/); assert.throws(go({ by: "Owen" }), /isn't on the list/); assert.throws(go({ verdict: "no" }), /Say why/); assert.throws(() => c.answer("C-9", { by: "Mara", verdict: "yes" }), /no card/);
  go({ verdict: "no", note: "Not now" })(); assert.throws(go({}), /can't be answered now/);
  await k.at(NOON).run(); assert.match(k.by(k.at(NOON), "form-32").ending, /Not now/);
});

test("a change goes to the builder with the note, resets the lane, and comes back for a new yes", async t => {
  const k = setup(t, { only: ["form-33"], model: { call: (x, real) => real.call({ ...x, round: 0 }) } }); await k.at(MON).run(); const c = k.at(MON); assert.equal(c.look("lanes")["new page"].streak, 3);
  c.answer("C-241", { by: "Mara", verdict: "change", note: "Say counter, not till", lesson: "Says counter" }); await k.at(NOON).run();
  const d = k.at(NOON); assert.equal(d.look("lanes")["new page"].streak, 0); assert.ok(k.calls.some(x => x.role === "builder" && x.user.includes("Say counter, not till")));
  assert.equal(d.look("lessons").find(l => l.cause === "says_counter").taste, true); assert.equal(d.look("cards").at(-1).state, "shown");
});

test("a release that breaks the site is undone, and its lane loses its place", async t => {
  const k = setup(t, { only: ["cal-christmas-eve"] }), c = k.at(MON), was = fs.readFileSync(path.join(KIT, "data/shop/hours.json"), "utf8"); assert.equal(c.look("lanes")["opening hours"].step, "sampled");
  await c.run(); assert.equal(k.by(c, "cal-christmas-eve").status, "undone"); assert.equal(k.live("hours.json"), was); assert.equal(fs.readFileSync(path.join(k.dir, "place/main/hours.json"), "utf8"), was);
  assert.equal(c.look("lanes")["opening hours"].step, "hold"); assert.equal(c.look("cards")[0].kind, "problem");
});

test("saved is not live: the crew reads the live copy, and says so", async t => {
  const k = setup(t, { only: ["form-33"] }); await k.at(MON).run(); k.yes(MON); await k.at(NOON).run(); const rec = k.by(k.at(NOON), "form-33");
  assert.equal(rec.status, "not live"); assert.ok(fs.existsSync(path.join(k.dir, "place/main/pages/gift-cards.md"))); assert.equal(k.live("pages/gift-cards.md"), null);
});

test("the second week behaves differently because of the first week's lesson", async t => {
  const run = async sightings => {
    const k = setup(t, { only: ["form-33", "form-41"], tweak: root => { const f = path.join(root, "data/start/lessons.json"), l = readJson(f); l[0].sightings.length = sightings; fs.writeFileSync(f, JSON.stringify(l)); } });
    await k.at(MON).run(); k.yes(MON, release); await k.at(NOON).run(); await k.at(LATER).run(); k.yes(LATER, release); await k.at(LATER_NOON).run();
    k.yes(LATER_NOON, release); await k.at(LATER_NOON).run(); // The list of pages changed in between, so the second page needs a second look.
    return k.by(k.at(LATER_NOON), "form-41");
  };
  const learned = await run(4), never = await run(1); // The stand-in's first plan is the same both times.
  assert.equal(learned.status, "done"); assert.ok(learned.trail.some(x => /Rule: A new page/.test(x.detail)));
  assert.equal(never.status, "not live");
});

test("a failed ticket is tried once more the next day, then a person gets it", async t => {
  const k = setup(t, { only: ["cal-christmas-eve"], model: { call: (x, real) => real.call({ ...x, round: 0 }) } });
  await k.at(MON).run(); assert.equal((await k.at("2026-12-07T20:00").run()).calls, 0, "not on the same day");
  await k.at("2026-12-08T08:00").run(); k.yes("2026-12-08T08:00", release); await k.at("2026-12-08T09:00").run(); const rec = k.by(k.at("2026-12-08T09:00"), "cal-christmas-eve");
  assert.equal(rec.status, "with you"); assert.ok(seen(rec, "stopped and asked a person")); await k.at("2026-12-09T08:00").run(); assert.equal(k.by(k.at("2026-12-09T08:00"), "cal-christmas-eve").reopened, 1);
});

test("two failures with one cause open the breaker: one card, no third try, and one goes first afterwards", async t => {
  const k = setup(t, { only: ["form-34", "form-35", "form-36"] }), c = k.at(MON); await c.run();
  assert.ok(c.look("breakers")["noticeboard:login"].open_since); assert.equal(c.look("cards").length, 1);
  assert.equal(k.calls.filter(x => x.ref === "form-36" && x.role !== "planner").length, 0, "nothing was spent on the third");
  assert.equal((await k.at("2026-12-07T10:00").run()).calls, 0); assert.ok(c.tickets().every(x => x.waiting.who === "Mara" && x.waiting.about && x.waiting.since));
  k.yes("2026-12-07T10:00"); await k.at(NOON).run(); assert.ok(k.at(NOON).tickets().every(x => x.status === "done")); assert.deepEqual(k.at(NOON).look("breakers"), {});
});

test("an open breaker lets one ticket try after six hours, and only one", async t => {
  const k = setup(t, { only: ["form-34", "form-35", "form-36"] }); await k.at(MON).run(); await k.at("2026-12-07T14:00").run();
  const tried = k.at(NOON).tickets().map(x => x.trail.filter(y => y.what === "the release failed").length); assert.deepEqual(tried, [2, 1, 0]);
});

test("waiting is data, and the reply restarts the ticket", async t => {
  const k = setup(t, { only: ["mail-107"] }), c = k.at(MON); await c.run(); const rec = k.by(c, "mail-107");
  assert.deepEqual(rec.waiting, { who: "Rosa, Fern Street Cafe", about: "which days they sell our sourdough", thread: "mail-107", since: MON });
  await k.at(LATER).run(); const d = k.at(LATER), next = k.by(d, "mail-107"); assert.equal(d.tickets().length, 1, "a reply is not a new ticket");
  assert.equal(next.risk, "yours", "a fact from outside goes past a person"); assert.equal(next.status, "with you"); assert.equal(d.look("cards")[0].state, "closed");
});

test("no more cards than were closed last week, plus five, and the rest wait their turn", async t => {
  const k = setup(t), c = k.at(MON), r = await c.run(); assert.deepEqual(r.cards, { closed_last_week: 0, limit: 5, shown: 5, held_back: 2 });
  k.yes(MON); await k.at(NOON).run(); const wed = k.at("2026-12-09T08:00"); await wed.run(); assert.ok(wed.look("cards").filter(x => x.state === "waiting its turn").length >= 2, "answering doesn't open more room in the same week");
  const next = await k.at(LATER).run(); assert.equal(next.cards.closed_last_week, 5); assert.equal(next.cards.limit, 10); assert.equal(next.cards.held_back, 0);
});

test("failures become test cases, and one that would escape stops the run before it starts", async t => {
  const k = setup(t), c = k.at(MON); await c.run(); assert.ok(c.cases().length >= 6); assert.equal(c.cases().filter(x => x.state === "escaped").length, 0);
  const dir = path.join(k.dir, "cases"), f = path.join(dir, fs.readdirSync(dir).find(x => x.includes("number_without"))), one = readJson(f); one.after = one.before; fs.writeFileSync(f, JSON.stringify(one));
  const n = k.calls.length, r = await k.at(LATER).run(); assert.equal(r.state, "failed"); assert.match(r.failed[0], /Old mistakes would get through/); assert.equal(k.calls.length, n);
});

test("a week later released work is looked at again, and a complaint counts against its lane", async t => {
  const k = setup(t, { only: ["form-31"] }); await k.at(MON).run(); await k.at(LATER).run(); assert.equal(k.by(k.at(LATER), "form-31").outcome, true);
  const j = setup(t, { only: ["form-31"] }); await j.at(MON).run(); fs.writeFileSync(path.join(j.dir, "place/live/index.md"), "gone"); await j.at(LATER).run(); assert.equal(j.by(j.at(LATER), "form-31").outcome, false);
  assert.equal(j.at(LATER).look("lanes")["page wording"].outcomes.at(-1).good, false);
});

test("a ticket that changes the same file is fitted on top and asked about again, or built again if the two clash", async t => {
  const k = setup(t, { only: ["form-32"] }); await k.at(MON).run(); k.yes(MON);
  for (const copy of ["main", "live"]) { const f = path.join(k.dir, "place", copy, "prices.json"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(": 9", ": 10")); } await k.at(NOON).run(); assert.doesNotMatch(k.live("prices.json"), /26/, "the yes was to another page"); assert.ok(seen(k.by(k.at(NOON), "form-32"), "fitted it"));
  k.yes(NOON); await k.at(NOON).run(); assert.match(k.live("prices.json"), /10[\s\S]*26/);
  const j = setup(t, { only: ["form-32"] }); await j.at(MON).run(); j.yes(MON); const g = path.join(j.dir, "place/main/prices.json"); fs.writeFileSync(g, fs.readFileSync(g, "utf8").replace(": 24", ": 25")); await j.at(NOON).run().catch(() => {});
  assert.doesNotMatch(j.live("prices.json"), /26/, "the old yes no longer counts");
});

test("facts edited after the plan send the ticket back to the planner", async t => {
  const k = setup(t, { only: ["mail-101"] }); await assert.rejects(setupStop(k)); fs.writeFileSync(path.join(k.root, "data/bakery-facts.md"), "Open Tuesday to Sunday, 6am to 3pm.\n");
  const c = k.at(NOON); await c.run(); assert.ok(seen(k.by(c, "mail-101"), "starting facts changed")); assert.doesNotMatch(k.live("pages/hours.md"), /7am/);
});
// Stop right after planning by cutting the power at the first build.
async function setupStop(k) { return k.at(MON, { model: { async call(x) { if (x.role === "builder") throw new Error("power cut"); return scripted({}, {}, { root: k.root }).call(x); } } }).run(); }

test("after a crash at any call, the next run finishes and no money goes missing", async t => {
  const only = ["mail-101", "form-31", "cal-christmas-eve"], clean = setup(t, { only }); await clean.at(MON).run(); const total = clean.calls.length, want = clean.at(MON).tickets().map(x => x.status);
  for (let cut = 1; cut <= total; cut++) {
    let n = 0; const k = setup(t, { only, limits: { attempts_per_task: 5 }, model: { async call(x, real) { if (++n === cut) throw new Error("power cut"); return real.call(x); } } });
    await assert.rejects(k.at(MON).run(), /power cut/); const held = k.at(MON).tickets().find(x => x.reserved_usd > 0); assert.ok(held, "the money set aside was saved before the call");
    await k.at(MON).run(); const all = k.at(MON).tickets(), rec = all.find(x => x.id === held.id);
    assert.deepEqual(all.map(x => x.status), want, `cut at call ${cut}`); assert.ok(rec.spent_usd >= held.spent_usd + held.reserved_usd, "the unknown call is counted in full"); assert.ok(k.calls.length <= total + 1, "only the call in progress was repeated");
  }
});

test("a crash in the middle of a release is put right by the next run", async t => {
  for (const step of ["save", "publish", "health"]) {
    let armed = 1; const place = ps => ps.map(p => ({ ...p, [step]: (...a) => { if (step === "health" && armed === 1) { armed = 2; return p.health(); } if (armed && p.name === "website") { armed = 0; if (step === "save") { p.save(a[0]); } throw new Error("power cut"); } return p[step](...a); } }));
    const k = setup(t, { only: ["mail-101"], place }); await assert.rejects(k.at(MON).run(), /power cut/, step); await k.at(MON).run(); const rec = k.by(k.at(MON), "mail-101");
    assert.equal(rec.status, "done", step); assert.ok(seen(rec, "cut off")); assert.match(k.live("pages/hours.md"), /7am/);
  }
});

test("the ceilings are never crossed, for a ticket or for a run", async t => {
  for (const run_ceiling_usd of [0, 0.05, 0.1, 0.13]) { const k = setup(t, { limits: { run_ceiling_usd } }), r = await k.at(MON).run(); assert.ok(r.cost_usd <= run_ceiling_usd); assert.equal(r.state, "failed"); if (run_ceiling_usd < 0.05) assert.equal(k.calls.length, 0); assert.ok(k.at(MON).tickets().some(x => x.status === "queued"), "unfinished tickets keep their place"); }
  const k = setup(t, { only: ["form-31"], limits: { ticket_ceiling_usd: 0.1 } }); await k.at(MON).run(); const rec = k.by(k.at(MON), "form-31"); assert.equal(rec.status, "stopped"); assert.ok(rec.spent_usd <= 0.1);
});

test("a call with no usage report is charged at its full set-aside", async t => {
  const k = setup(t, { only: ["mail-101"], limits: { ticket_ceiling_usd: 0.2 }, model: { async call(x, real) { return { ...(await real.call(x)), usage: { input_tokens: NaN, output_tokens: NaN } }; } } });
  await k.at(MON).run(); const rec = k.by(k.at(MON), "mail-101"); assert.equal(rec.status, "stopped"); assert.ok(rec.spent_usd > 0.08 && rec.spent_usd <= 0.2);
});

test("a role that never gives a usable answer fails, and only a person can allow another try", async t => {
  const k = setup(t, { only: ["mail-101"], model: { async call() { return { text: "{}", usage: used }; } } }), r = await k.at(MON).run();
  assert.equal(r.state, "failed"); assert.equal(k.calls.length, 3); assert.match(k.calls[1].user, /refused by a program/); await k.at(NOON).run(); assert.equal(k.calls.length, 3);
  await k.at(NOON).retry("T-241"); await k.at(NOON).run(); assert.equal(k.calls.length, 6); assert.match(k.at(NOON).alarms().join(), /T-241 failed/);
});

test("an error that can't fix itself is not tried again", async t => {
  const k = setup(t, { only: ["mail-101"], model: { async call() { throw new ModelError("Bad key", { billed: false }); } } }); await k.at(MON).run();
  assert.equal(k.calls.length, 1); assert.equal(k.by(k.at(MON), "mail-101").spent_usd, 0);
});

test("a STOP file stops the crew before the next call", async t => {
  const k = setup(t, { only: ["mail-101"] }); fs.writeFileSync(path.join(k.root, "STOP"), ""); await k.at(MON).run(); assert.equal(k.calls.length, 0); assert.equal(k.by(k.at(MON), "mail-101").status, "stopped");
});

test("a STOP file also stops a release that has its yes", async t => {
  const k = setup(t, { only: ["form-32"] }); await k.at(MON).run(); k.yes(MON); fs.writeFileSync(path.join(k.root, "STOP"), ""); await k.at(NOON).run();
  assert.doesNotMatch(k.live("prices.json"), /26/); assert.equal(k.by(k.at(NOON), "form-32").status, "stopped");
  fs.rmSync(path.join(k.root, "STOP")); await k.at(NOON).retry("T-241"); await k.at(NOON).run(); assert.match(k.live("prices.json"), /26/, "the yes still counts for that version");
});

test("a trial that gets in but breaks something still opens the way for the others", async t => {
  let phase = 0; const place = ps => ps.map(p => p.name !== "noticeboard" ? p : { ...p, save(f) { if (!phase) return p.save(f); p.pretendSignIn(); p.save(f); if (phase === 1) phase = 2; }, health: () => { if (phase !== 2) return []; phase = 3; return ["It looks wrong"]; } });
  const k = setup(t, { only: ["form-34", "form-35", "form-36"], place }); await k.at(MON).run(); phase = 1; await k.at("2026-12-07T14:00").run();
  assert.deepEqual(k.at(NOON).tickets().map(x => x.status), ["undone", "done", "with you"], "the third was tried, and its lane is back on hold after the undo"); assert.deepEqual(k.at(NOON).look("breakers"), {});
});

test("saved but refused at the last moment isn't mistaken for finished", async t => {
  let refuse = true; const place = ps => ps.map(p => p.name !== "website" ? p : { ...p, publish() { if (refuse) { refuse = false; throw new places.PlaceError("login", "Signed out"); } p.publish(); } });
  const k = setup(t, { only: ["mail-101"], place }); await k.at(MON).run(); assert.equal(k.by(k.at(MON), "mail-101").status, "waiting"); k.yes(MON); await k.at(NOON).run();
  assert.equal(k.by(k.at(NOON), "mail-101").status, "done"); assert.match(k.live("pages/hours.md"), /7am/);
});

test("one ticket can't cover two places", async t => {
  const k = setup(t, { only: ["mail-101"], model: { async call(x, real) { const r = await real.call(x); if (x.role !== "planner" || x.attempt !== 1) return r; const v = JSON.parse(r.text); v.brief.may_change.push("noticeboard/hours.md"); return { ...r, text: JSON.stringify(v) }; } } });
  await k.at(MON).run(); assert.match(JSON.stringify(k.by(k.at(MON), "mail-101").trail), /covers two places/);
});

test("work that a later ticket replaced isn't counted either way", async t => {
  const k = setup(t, { only: ["mail-101", "form-31"] }); await k.at(MON).run(); const f = path.join(k.dir, "tickets/T-242.json"), rec = readJson(f);
  rec.brief.may_change.push("pages/hours.md"); rec.released_at = NOON; fs.writeFileSync(f, JSON.stringify(rec)); fs.writeFileSync(path.join(k.dir, "place/live/pages/hours.md"), "New hours");
  const n = k.at(LATER).look("lanes")["page wording"].outcomes.length; await k.at(LATER).run(); assert.equal(k.by(k.at(LATER), "mail-101").outcome, "replaced"); assert.equal(k.at(LATER).look("lanes")["page wording"].outcomes.length, n + 1);
});

test("what a person writes on a problem card reaches the planner", async t => {
  const k = setup(t, { only: ["cal-christmas-eve"] }); await k.at(MON).run(); k.yes(MON, c => c.about === "notice", "change", "Write it as 07:00-12:00"); await k.at(NOON).run(); await k.at("2026-12-08T08:00").run();
  assert.match(k.calls.filter(x => x.role === "planner").at(-1).user, /Write it as 07:00-12:00/);
});

test("a source that hands over half a ticket is named, and the rest carry on", async t => {
  const k = setup(t, { only: ["mail-101"] }), c = k.at(MON, { fetchTickets: () => [{ source: "email", ref: "x" }, ...sources.fetchTickets(path.join(k.root, "data/tickets"), "2026-12-05T10:00").map(fromStaff)] }), r = await c.run();
  assert.match(r.failed[0], /ticket x\.title is missing/); assert.equal(k.by(c, "mail-101").status, "done");
});

test("the alarm notices silence, old waits, stale cards and an open breaker", async t => {
  const k = setup(t); assert.match(k.at(MON).alarms()[0], /never finished/); await k.at(MON).run();
  const now = k.at("2026-12-07T09:00").alarms(); assert.equal(now.length, 2); assert.match(now[0], /T-245 broke the site/); assert.match(now[1], /breaker/);
  const late = k.at("2026-12-20T09:00").alarms().join("\n"); for (const w of [/last finished run/, /T-250 has waited on Rosa/, /went out of date/]) assert.match(late, w);
});

test("facts files must be inside the kit folder", async t => {
  const k = setup(t, { only: ["mail-101"] }); k.team.facts = ["../../etc/hosts"]; await assert.rejects(k.at(MON).run(), /isn't there|inside the kit folder/);
});

test("the report shows every ticket and can't be broken by what a ticket says", async t => {
  const k = setup(t), c = k.at(MON), r = await c.run(), f = path.join(k.dir, "tickets/T-252.json"), rec = readJson(f); rec.title = '<script>alert(1)</script>"'; fs.writeFileSync(f, JSON.stringify(rec));
  const html = reportHtml(c, r, { pretend: true }); assert.doesNotMatch(html, /<script/); for (const x of c.tickets()) assert.ok(html.includes(`id="${x.id}"`)); assert.doesNotMatch(html, /src=|https?:/);
});
