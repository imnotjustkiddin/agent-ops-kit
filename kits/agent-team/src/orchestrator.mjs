// Runs the crew. The order of work is fixed code. Models only think inside a step, and none of them has a tool.
// Every ticket is one file. Only the worker holding its claim may write to it, and it is saved after every step.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { InputError, listFiles, readJson, readOr, readText, tryLock, withLock, writeSafely } from "./files.mjs";
import { check, ticket as ticketRule } from "./contracts.mjs";
import { applyChanges, checkBuild, checkPlan, checkReview, evidence, outsideFacts, problem, reservedTopic } from "./checks.mjs";
import { conditions, notApproved, urgent } from "./proof.mjs";
import { CeilingError, settle } from "./budget.mjs";
import { ask, Halt, stopIfAsked } from "./ask.mjs";
import * as breaker from "./breaker.mjs";
import * as learn from "./lessons.mjs";
import * as cases from "./cases.mjs";
import { card, lane, limitCards, may, outcome, record, result } from "./spine.mjs";

const hash = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
/** A yes is to the whole page as it was, the change, and the whole page as it will be. Not to the change alone: a heading above it can turn it into a lie. */
export const fingerprint = rec => hash([rec.changes, rec.before, rec.after]);
/** Everything a person could read on a card. An answer keeps this, and counts for nothing else. */
const wordsOn = c => hash([c.title, c.why, c.draft, c.recommend, c.steps, c.tickets, c.fingerprint]);
const DAY = 864e5, two = n => String(n).padStart(2, "0");
export const stamp = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
const plus = (at, days) => stamp(new Date(Date.parse(at) + days * DAY));
export const weekOf = at => { const d = new Date(Date.parse(at)); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return stamp(d).slice(0, 10); };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
/** The last ten results of a kind of work must be nine good ones. The spine alone would let half go wrong. */
const LANE_RULES = { outcomeFloor: 0.9 };
const EXPIRES = { problem: 2, unblock: 2, send: 3, approve: 5, decide: 7 };
/** The longest a page may be used again without a new look, and how many quick checks may be open at once. */
const AGAIN_DAYS = 90, QUICK = 10;

export function openCrew({ root, dir, team, model, places, fetchTickets, now = null, worker = "crew", sleep = ms => new Promise(r => setTimeout(r, ms)), log = () => {}, crashAfter = null }) {
  const started = now ? Date.parse(now) : null;
  if (now && Number.isNaN(started)) throw new InputError(`"${now}" is not a time. Write it like 2026-12-07T08:00.`);
  let minutes = 0;
  const at = () => stamp(new Date(started === null ? Date.now() : started + minutes++ * 6e4)); // The sample clock moves one minute each time somebody looks at it.
  const today = () => started === null ? stamp(new Date()) : now;
  const L = team.limits, boss = team.people[0], file = (...p) => path.join(dir, ...p);

  /* ---- one file for each ticket, and a few small shared files ---- */
  // Lanes, lessons and approved pages grow out of the starter files. If those were emptied or changed since, what grew out of them goes too.
  const starters = ["lanes", "lessons", "approved"], from = createHash("sha256").update(starters.map(n => { try { return readText(path.join(root, team.start[n])); } catch { return ""; } }).join("\0")).digest("hex"), old = readOr(file("started.json"), null);
  if (old && old.from !== from) for (const n of starters) if (fs.existsSync(file(`${n}.json`))) fs.renameSync(file(`${n}.json`), file(`${n}.before-the-change.json`));
  if (old?.from !== from) writeSafely(file("started.json"), { from });
  const load = id => readJson(file("tickets", `${id}.json`));
  const tickets = () => listFiles(file("tickets"), ".json").map(f => readJson(file("tickets", f)));
  const save = rec => writeSafely(file("tickets", `${rec.id}.json`), rec);
  const shared = (name, change) => withLock(file("locks", `${name}.lock`), () => { const next = change(look(name)); writeSafely(file(`${name}.json`), next); return next; });
  const START = {
    cards: () => [], breakers: () => ({}), approved: () => team.start.approved ? readOr(path.join(root, team.start.approved), []) : [],
    lessons: () => readOr(path.join(root, team.start.lessons), []),
    lanes: () => {
      const past = readOr(path.join(root, team.start.lanes), {});
      return Object.fromEntries(team.lanes.map(name => {
        let l = lane(name, { reserved: team.reserved.lanes.includes(name), rules: LANE_RULES });
        for (let i = 1; i <= (past[name]?.right_in_a_row || 0); i++) { l = record(l, { item: `earlier-${i}`, verdict: "same", at: past[name].until }); l = outcome(l, { item: `earlier-${i}`, good: true }); }
        return [name, l];
      }));
    },
  };
  const look = name => readOr(file(`${name}.json`), null) ?? START[name]();
  const ctx = { root, team, model, sleep, save, spend: { calls: 0, spent_usd: 0, reserved_usd: 0 }, note };
  const faults = [], did = [], skipped = [], needs = [], failed = [];
  function note(rec, by, what, detail = "", more = {}) { rec.trail.push({ at: at(), by, what, detail, ...more }); log(rec, by, what, detail); }
  const end = (rec, status, ending) => { rec.status = status; rec.ending = ending; rec.waiting = null; rec.ended_at = at(); did.push(`${rec.id} ${status}: ${ending}`); };

  /** Take the ticket, or leave it if another worker has it. The record is read again after the claim, because it may have moved on. */
  async function claimed(id, work) {
    const lock = tryLock(file("claims", `${id}.json`), { ticket: id, worker, since: today() }, { leaseMinutes: L.claim_minutes });
    if (!lock) { skipped.push(`${id}: another worker has it`); return null; }
    try { ctx.holds = lock.holds; const rec = load(id); rec.worker = worker; return await work(rec); } finally { lock.release(); }
  }

  /* ---- what a ticket may be built from ---- */
  function facts() {
    const base = fs.realpathSync(root) + path.sep;
    return team.facts.map(name => {
      let real; try { real = fs.realpathSync(path.resolve(root, name)); } catch { throw new InputError(`team.json names a facts file that isn't there: ${name}.`); }
      if (!real.startsWith(base)) throw new InputError(`Facts files must be inside the kit folder: ${name}.`); // Real paths, so a shortcut can't lead out of it.
      return { name, text: readText(real), trusted: true };
    });
  }
  const sourcesFor = rec => [...facts(), { name: "ticket", text: `${rec.title}\n${rec.text}`, trusted: rec.trusted }, ...rec.answers.map((a, i) => ({ name: `answer ${i + 1}`, text: a.text, trusted: a.trusted }))];
  const placeOf = f => places.find(p => p.owns(f)), place = rec => placeOf(rec.brief.may_change[0]);
  const read = async (rec, how) => Object.fromEntries(await Promise.all(rec.brief.may_change.map(async f => [f, await placeOf(f)[how](f)])));
  const named = files => Object.entries(files).filter(([, t]) => t !== null).map(([name, text]) => ({ name, text }));

  /** Which changed pages has nobody said yes to before, word for word? Asked when the work is ready, and again at the last moment. */
  const unsure = rec => notApproved({ before: rec.before, after: rec.after, pages: look("approved"), day: today().slice(0, 10) });
  /* ---- cards ---- */
  function ask_person(rec, about, c, more = {}) {
    const base = more.id || `C-${rec.id.slice(2)}`;
    shared("cards", all => {
      if (all.some(x => x.base === base && x.about === about && x.state !== "closed")) return all; // One card for one question, however many tickets wait on it.
      const n = all.filter(x => x.base === base).length;
      return [...all, { ...card({ ...c, id: n ? `${base}-${n + 1}` : base, expires: plus(today(), EXPIRES[c.kind]) }), base, about, ticket: rec.id, state: "waiting its turn", made_at: today(), steps: more.steps || [], ...(more.fingerprint ? { fingerprint: more.fingerprint } : {}), ...(more.key ? { key: more.key } : {}), ...(more.quick ? { quick: more.quick } : {}) }];
    });
  }
  const withPerson = (rec, about) => { rec.status = "with you"; rec.waiting = { who: boss, about, since: today() }; };
  /** The lines that differ, with every heading they stand under. Whole lines, because half a line can hide the half that matters. */
  function between(was, now) {
    const a = (was ?? "").split("\n"), b = (now ?? "").split("\n"); let i = 0, j = 0;
    while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
    while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
    const heads = []; for (const l of b.slice(0, i)) { const h = l.match(/^(#+)\s+(.*)/); if (h) { while (heads.length && heads.at(-1).deep >= h[1].length) heads.pop(); heads.push({ deep: h[1].length, text: h[2] }); } }
    return { under: heads.length ? `, under ${heads.map(h => `“${h.text}”`).join(" > ")}` : "", was: a.slice(i, a.length - j).join("\n").trim(), now: b.slice(i, b.length - j).join("\n").trim() };
  }
  /** Before and after, and then the whole page, because that is what a yes is to. */
  const showChanges = rec => Object.keys(rec.after || {}).filter(f => rec.after[f] !== rec.before[f]).map(f => {
    if (rec.before[f] === null) return `A new page. Its name can be read too: ${f}\nAfter: ${rec.after[f].trim()}`;
    const d = between(rec.before[f], rec.after[f]);
    return `In ${f}${d.under}\nBefore: ${d.was || "(nothing there)"}\nAfter: ${d.now || "(nothing, it's taken out)"}\n\nThe whole of ${f} after this:\n${(rec.after[f] ?? "").trim() || "(empty)"}`;
  }).join("\n\n");
  /** Nothing is closed without a trace. What a run closed without work goes on one list. A list that was shown never grows: later ones get a list of their own. */
  function listClosed(rec, why) {
    const base = `C-closed-${today().slice(0, 10)}`, line = `${rec.id}, from ${rec.from}: ${rec.title}\n“${rec.text}”${rec.answers.map(a => `\nThen ${a.from} wrote: “${a.text}”`).join("")}\nClosed because: ${why}`;
    shared("cards", all => {
      const open = all.find(c => c.base === base && c.state === "waiting its turn"), n = all.filter(c => c.base === base).length;
      if (open) return all.map(c => c === open && !c.tickets.includes(rec.id) ? { ...c, tickets: [...c.tickets, rec.id], draft: `${c.draft}\n\n${line}` } : c);
      return [...all, { ...card({ id: n ? `${base}-${n + 1}` : base, kind: "decide", title: "Closed without work", why: "The crew decided these needed nothing. Code can't check that, so read them.", recommend: "Yes, if none of them needed you. If one did, answer change and give its number.", draft: line, expires: plus(today(), EXPIRES.decide) }), base, about: "closed", ticket: null, tickets: [rec.id], state: "waiting its turn", made_at: today(), steps: [], quick: "closed without work" }];
    });
    end(rec, "closed", why);
  }

  /** No more cards in a week than were closed the week before, plus five. Problems always get through. */
  function deal() {
    const RANK = ["problem", "unblock", "send", "approve", "decide"], wk = weekOf(today()), last = weekOf(plus(today(), -7));
    let out;
    shared("cards", all => {
      const queue = all.filter(c => !c.quick && c.state === "waiting its turn").sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || (a.expires < b.expires ? -1 : a.expires > b.expires ? 1 : a.id < b.id ? -1 : 1));
      const closed = all.filter(c => !c.quick && c.closed_at && weekOf(c.closed_at) === last).length, already = all.filter(c => !c.quick && c.shown_at && weekOf(c.shown_at) === wk).length;
      out = { ...limitCards(queue, closed - already), closed_last_week: closed, limit: closed + 5 };
      // Quick checks take one look each, so they have a limit of their own: how many are open, not how many in a week.
      const fast = all.filter(c => c.quick && c.about === "release"), room = Math.max(0, QUICK - fast.filter(c => c.state === "shown").length), next = fast.filter(c => c.state === "waiting its turn");
      out.quick_waiting = Math.max(0, next.length - room);
      const ids = new Set([...out.show, ...next.slice(0, room), ...all.filter(c => c.about === "closed" && c.state === "waiting its turn")].map(c => c.id));
      return all.map(c => ids.has(c.id) ? { ...c, state: "shown", shown_at: today(), expires: plus(today(), EXPIRES[c.kind]) } : c);
    });
    return out;
  }

  /* ---- learning ---- */
  function learnFrom(rec, problems, by, taste = false) {
    problems.forEach(p => {
      let moved, words; const cause = slug(p.cause);
      shared("lessons", all => { const r = learn.see(all, { cause, text: learn.WORDS[cause] || p.text, ticket: rec.id, at: today(), taste }); moved = r.moved; words = r.lessons.find(l => l.cause === cause).text; return r.lessons; });
      if (moved) note(rec, "code", moved === "note" ? "wrote a note" : `the lesson is now a ${moved}`, `${words}${moved === "rule" && learn.CHECKS[cause] ? " From now on code checks it." : ""}`);
      if (!taste) cases.keep(dir, { id: `${rec.id}-${rec.history.length}-${cause}`, cause, says: p.text, caught_by: by, at: today(), brief: rec.brief, before: rec.before, after: rec.after, ...(rec.broken_live ? { after_live: rec.broken_live } : {}) });
    });
  }
  function toLane(rec, change) { shared("lanes", all => ({ ...all, [rec.lane]: change(all[rec.lane]) })); }

  function sendBack(rec, problems, by) {
    rec.history.push({ build: rec.history.length + 1, by, changes: rec.changes, problems });
    rec.fixes++; rec.problems = problems.map(p => p.text);
    note(rec, by, "sent it back", rec.problems.map((p, i) => `${i + 1}. ${p}`).join("\n"));
    learnFrom(rec, problems, by);
    if (rec.fixes > L.fix_rounds) return stuck(rec, `Still not right after ${L.fix_rounds} rounds of fixes`);
    rec.step = "build";
  }
  function stuck(rec, why) {
    note(rec, "code", "stopped and asked a person", why);
    ask_person(rec, "stuck", { kind: "decide", title: `${rec.id}: the crew is stuck`, why: `${why}. Last problem: ${rec.problems.at(-1)}.`, recommend: "Leave out whatever no fact supports, and finish the rest.", draft: `${showChanges(rec)}${rec.history.length ? `\n\nWhat was wrong each time:\n${rec.history.map((h, i) => `${i + 1}. ${h.problems.map(p => p.text).join(" ")}`).join("\n")}` : ""}` });
    withPerson(rec, "how to finish it");
  }

  /* ---- the breaker ---- */
  const breakerState = (p, rec) => { const mine = Object.entries(look("breakers")).filter(([k]) => k.startsWith(`${p.name}:`)); for (const [key, b] of mine) { const s = breaker.ask(b, today(), rec.id); if (s !== "closed") return { s, key }; } return { s: "closed" }; };
  /** A job with a condition isn't started until the condition is met. True if it has to wait. */
  function mustWait(rec) {
    const day = rec.brief.wait_for.filter(w => w.kind === "date" && w.date > today().slice(0, 10)).sort((a, b) => a.date < b.date ? 1 : -1)[0], word = rec.brief.wait_for.find(w => w.kind === "person" && !rec.met?.includes(w.what));
    if (day) { rec.status = "waiting"; rec.waiting = { who: "the calendar", about: `${day.what} (${day.date})`, until: day.date, since: today() }; note(rec, "code", "waits for the date", day.what); return true; }
    if (!word) return false;
    ask_person(rec, "condition", { kind: "decide", title: `${rec.id} is waiting for something. Has it happened?`, why: `It waits for this: ${word.what}.`, recommend: "Say yes only once it has happened. Nothing is done before that.", draft: `${rec.title}\n${rec.text}` }, { what: word.what });
    rec.asked_for = word.what; note(rec, "code", "waits for a person", word.what); withPerson(rec, word.what); return true;
  }
  function hold(rec, key, why) {
    rec.status = "waiting"; rec.waiting = { who: boss, about: place(rec).login || `${key} to be fixed`, since: today(), key };
    note(rec, "code", "didn't try", why); skipped.push(`${rec.id}: ${why}`);
  }

  const steps = {
    /* Plan: turn a ticket into a brief that somebody else could check. */
    async plan(rec) {
      const said = [rec.title, rec.text, ...rec.answers.filter(a => !a.trusted).map(a => a.text)].join("\n"), alarm = urgent(said);
      if (alarm && rec.urgent !== said) { // No helper reads it first, and none can close it.
        rec.urgent = said; note(rec, "code", "went straight to a person", `It says "${alarm}".`);
        ask_person(rec, "person", { kind: "problem", title: `Read this now: ${rec.title}`.split(/\s+/).slice(0, 10).join(" "), why: `${rec.from} wrote, and it says “${alarm}”. No helper has touched it.`, recommend: "Deal with it yourself, then answer yes. If it's ordinary work, answer change and say so.", draft: said, reserved: true }, { steps: ["Read the message", "Answer the person yourself if they need it", "Answer this card"] });
        return withPerson(rec, "a message that may be serious");
      }
      const sources = sourcesFor(rec), all = Object.assign({}, ...await Promise.all(places.map(p => p.all()))), lessons = look("lessons"), rules = learn.rulesOn(lessons);
      const plan = await ask(ctx, rec, "planner", {
        ticket: { title: rec.title, text: rec.text, from: rec.from, trusted: rec.trusted }, lanes: team.lanes, sources: sources.map(({ name, text }) => ({ name, text })), files: named(all), lessons: learn.forPlanner(lessons),
        ...(rec.answers.length ? { answers: rec.answers.map(({ from, text }) => ({ from, text })) } : {}), ...(rec.earlier.length ? { earlier: rec.earlier } : {}),
      }, p => { const bad = checkPlan(p, { sources, known: f => Boolean(placeOf(f)), lanes: team.lanes, reserved: team.reserved }); if (!bad.length && p.decision === "build" && new Set(p.brief.may_change.map(placeOf)).size > 1) bad.push("may_change covers two places. One ticket changes one place, so choose the one this ticket is about"); return bad.length || p.decision !== "build" ? bad : rules.flatMap(r => r.plan?.(p.brief, f => Object.hasOwn(all, f)) || []); });
      const cost = { cost_usd: rec.last_cost };
      if (plan.decision === "close") { note(rec, "planner", "closed it", plan.reason, cost); return listClosed(rec, plan.reason); }
      if (plan.decision === "ask") {
        rec.status = "waiting"; rec.waiting = { who: plan.ask.who, about: plan.ask.about, thread: rec.ref, since: today() };
        note(rec, "planner", `needs an answer from ${plan.ask.who}`, plan.reason, cost);
        return ask_person(rec, "question", { kind: "send", title: `Send ${plan.ask.who.split(/[ ,]/)[0]} one question`, why: plan.reason, recommend: "Send it as written.", draft: plan.ask.message });
      }
      if (plan.decision === "person") {
        const p = plan.person; note(rec, "planner", `this is yours: ${p.kind}`, plan.reason, cost);
        ask_person(rec, "person", { kind: "decide", title: p.title, why: plan.reason, recommend: p.recommend, draft: p.draft, reserved: true }, { steps: p.steps }); return withPerson(rec, p.title);
      }
      const b = plan.brief, outside = outsideFacts(b, sources), why = reservedTopic(b, team.reserved) || (outside.length ? `${outside[0].id} rests on what ${rec.answers.find(a => !a.trusted)?.from || rec.from} told us` : null);
      Object.assign(rec, { brief: b, lane: b.lane, risk: why ? "yours" : b.risk, reserved_why: why, before: null, after: null, changes: null, release: null, approval: null, fixes: 0, problems: null, moved: null, plans: rec.plans + 1, step: "build" });
      note(rec, "planner", "wrote the brief", b.goal, cost);
      if (why && b.risk !== "yours") note(rec, "code", `raised the risk from ${b.risk} to yours`, `A person decides, because ${why}.`);
    },

    /* Build: check the starting facts, record "before", do the work, let code fill in the evidence. */
    async build(rec) {
      if (mustWait(rec)) return;
      const { s, key } = breakerState(place(rec), rec);
      if (s === "open") return hold(rec, key, `Two tickets in a row failed for the same reason (${key}). Nothing was spent on this one`);
      const src = sourcesFor(rec), gone = rec.brief.facts.filter(f => !src.find(x => x.name === f.source)?.text.replace(/\s+/g, " ").includes(f.quote.replace(/\s+/g, " ").trim()));
      if (gone.length) { // The facts file was edited after the plan was made.
        note(rec, "code", "the starting facts changed", `${gone.map(f => f.id).join(", ")} can't be found any more. Back to the planner.`);
        if (rec.plans > 3) throw new Halt("failed", "The facts keep changing under this ticket"); rec.step = "plan"; return;
      }
      rec.before = await read(rec, "read"); rec.moved = null;
      if (evidence(rec.brief.acceptance, rec.before, rec.before).every(r => r.before) && !rec.problems) { note(rec, "code", "nothing to do", "Every acceptance check was already true before the work started."); return listClosed(rec, "It was already right"); }
      const reply = await ask(ctx, rec, "builder", { brief: rec.brief, files: named(rec.before), ...(rec.problems ? { previous: rec.changes || [], problems: rec.problems } : {}) }, r => applyChanges(rec.before, r.changes).bad);
      rec.changes = reply.changes; rec.after = applyChanges(rec.before, reply.changes).after; rec.approval = null; rec.builds++;
      rec.evidence = evidence(rec.brief.acceptance, rec.before, rec.after);
      note(rec, "builder", rec.history.length ? "built it again" : "built it", reply.note, { cost_usd: rec.last_cost, evidence: rec.evidence });
      const bad = checkBuild({ brief: rec.brief, before: rec.before, after: rec.after, rules: learn.rulesOn(look("lessons")) });
      if (bad.length) return sendBack(rec, bad, "code");
      rec.step = "review";
    },

    /* Review: somebody who didn't build it, looking at the result and not at the builder's note. */
    async review(rec) {
      const v = await ask(ctx, rec, "reviewer", { brief: rec.brief, before: named(rec.before), after: named(rec.after), known_causes: [...new Set([...Object.keys(learn.WORDS), ...look("lessons").map(l => l.cause)])] }, r => checkReview(r, rec));
      rec.reviews++;
      const cost = { cost_usd: rec.last_cost };
      if (v.verdict === "escalate") { rec.problems = v.problems.map(p => p.text); note(rec, "reviewer", "wants a person to look", rec.problems.join("\n"), cost); return stuck(rec, "The reviewer couldn't settle it"); }
      // "Pass" with problems listed contradicts itself, so it counts as fix.
      if (v.verdict === "fix" || v.problems.length) return sendBack(rec, v.problems, "reviewer");
      note(rec, "reviewer", "passed it", v.saw.map(s => `${s.test}: saw “${s.quote}”`).join("\n"), cost);
      rec.step = "decide";
    },

    /* Decide: may this go out alone? Reserved work never does. Other work has to have earned it. */
    async decide(rec) {
      const go = rec.risk === "yours" ? { go: "ask", why: `A person decides, because ${rec.reserved_why || "the planner marked it as yours to decide"}.` } : may(look("lanes")[rec.lane], rec.id);
      const fresh = unsure(rec), waits = conditions(`${rec.title}\n${rec.text}\n${rec.answers.map(a => a.text).join("\n")}`, rec.brief), earned = rec.risk !== "yours" && look("lanes")[rec.lane].step !== "hold";
      const stops = [fresh.length && `nobody has said yes to ${fresh.join(" and ")} in these exact words`, (!rec.trusted && "somebody outside asked for it" || rec.answers.some(a => !a.trusted) && "it rests on an answer from outside"), waits.length && "the ticket may have a condition"].filter(Boolean);
      if (rec.moved) go.why = `The page changed after ${rec.moved_by} said yes, so this needs a new look.`;
      if (go.go === "auto" && stops.length && !rec.moved) { go.go = "ask"; go.why = `A quick check, because ${stops.join(", and ")}.`; }
      const read = waits.map(w => `- ${w}`).join("\n");
      if (go.go === "auto" && !rec.moved) { rec.approval = { auto: true, by: `the "${rec.lane}" lane`, at: at(), fingerprint: fingerprint(rec) }; note(rec, "code", "may go out alone", go.why); rec.step = "release"; return; }
      note(rec, "code", "a person says yes first", go.why);
      ask_person(rec, "release", { kind: "approve", title: `Release ${rec.id}: ${rec.title}`.split(/\s+/).slice(0, 10).join(" "), why: go.why, draft: `${rec.moved ? `You said yes to this before, and then the page changed:\n${rec.moved}\n\n` : ""}${read ? `Is it time yet? Read this first:\n${read}${rec.brief.wait_for.length ? `\nIt has waited for: ${rec.brief.wait_for.map(w => w.what).join(". ")}` : ""}\n\n` : ""}${showChanges(rec)}${/^(?:nothing|none)\W*$/i.test(rec.brief.watch_for.trim()) ? "" : `\n\nKeep in mind: ${rec.brief.watch_for}`}\n\n${rec.from} asked: ${rec.title}. “${rec.text}”${rec.answers.map(a => `\nThen ${a.from} wrote: “${a.text}”`).join("")}`, reserved: rec.risk === "yours",
        recommend: rec.risk === "yours" ? "Yes, if you have decided this. The reviewer checked the wording, not the decision." : read ? "Yes, if it's time, and it's true where it stands. If you can't tell, say no." : "Yes, if it's true where it stands. If you can't tell, say no." }, { fingerprint: fingerprint(rec), ...(earned ? { quick: rec.lane } : {}) });
      withPerson(rec, "a yes to release it");
    },

    /* Release: save, publish, look at the live copy as a customer would, and undo if something broke. */
    async release(rec) {
      stopIfAsked(root);
      const p = place(rec);
      if (rec.approval?.fingerprint !== fingerprint(rec)) { rec.approval = null; rec.step = "decide"; return note(rec, "code", "needs a new yes", "The work isn't what was approved."); }
      if (!rec.approval.auto && Date.parse(today()) - Date.parse(rec.approval.at) > EXPIRES.approve * DAY) { rec.approval = null; rec.step = "build"; rec.problems = null; return note(rec, "code", "the yes is out of date", `It was given more than ${EXPIRES.approve} days ago. The facts are checked again, and it needs a new yes.`); }
      let lock; for (let i = 0; !(lock = tryLock(file("locks", `release-${p.name}.lock`), {}, { leaseMinutes: L.claim_minutes })); i++) { if (i > 400) throw new Halt("failed", `Another worker has been releasing to the ${p.name} for too long`); await new Promise(r => setTimeout(r, 25)); }
      try {
        const { s, key } = breakerState(p, rec); // Asked while nobody else can release here, so only one ticket gets the trial.
        if (s === "open") return hold(rec, key, `The breaker for ${key} is open`);
        let current = await read(rec, "read");
        const mine = rec.release; // Set if the last try was cut off or refused halfway. Put back what was there, then start again.
        // Cut off after it went out? Then don't send it a second time. Go on to the checks.
        const out = mine && Object.keys(rec.after).every(f => current[f] === rec.after[f]) && differs(rec.after, await read(rec, "live")).length === 0;
        if (out) note(rec, "code", "found a release that was cut off", "It had already gone out, so it wasn't sent again.");
        else if (mine && Object.keys(current).some(f => current[f] !== mine.before[f]) && Object.keys(current).every(f => current[f] === mine.before[f] || current[f] === rec.after[f])) { await p.save(mine.before); current = mine.before; note(rec, "code", "found a release that was cut off", "Put the old version back and started again."); }
        if (!out && Object.keys(current).some(f => current[f] !== rec.before[f])) { // Somebody else changed this file since the build.
          const { after, bad } = applyChanges(current, rec.changes);
          if (bad.length || checkBuild({ brief: rec.brief, before: current, after }).length) { rec.approval = null; rec.step = "build"; rec.problems = [`The file changed while you were working. ${bad.join(". ")}`]; return note(rec, "code", "the file changed underneath it", "It has to be built and reviewed again."); }
          // The change still fits, but nobody has read it on this page. So it is reviewed again, and a person's yes to the old page is spent.
          rec.moved = rec.approval.auto ? null : Object.keys(current).filter(f => current[f] !== rec.before[f]).map(f => { const d = between(rec.before[f], current[f]); return `In ${f}${d.under}\nIt said: ${d.was || "(nothing there)"}\nNow it says: ${d.now || "(nothing, it was taken out)"}`; }).join("\n");
          rec.moved_by = rec.approval.by; rec.before = current; rec.after = after; rec.evidence = evidence(rec.brief.acceptance, current, after); rec.approval = null; rec.step = "review";
          return note(rec, "code", "fitted it onto a newer version", "The page changed after this was approved. The change still fits, but it has to be read again where it stands now.");
        }
        // Publishing sends everything that is saved. So if somebody's half-done edit is lying there, stop and say so.
        const live_was = await p.all_live(), half = out ? [] : (await p.unpublished()).filter(f => !(mine && live_was[f] === rec.after[f])); // Its own words, live after a cut-off, are no surprise.
        if (half.length) throw Object.assign(new Error(`A change to ${half.join(", ")} is saved on the ${p.name} and isn't live yet. Releasing now would publish it too`), { cause: "unfinished_edit" });
        if (rec.approval.auto && unsure(rec).length) { rec.approval = null; rec.step = "decide"; return note(rec, "code", "needs a person after all", "Something changed while this waited, and it isn't a page that was approved word for word any more."); }
        const already = out ? [] : await p.health();
        if (already.length) throw new Halt("failed", `The ${p.name} was broken before this release: ${already.join(". ")}`);
        if (!ctx.holds()) throw new Halt("failed", "This worker lost its claim, so it may not release");
        if (s === "trial") shared("breakers", b => ({ ...b, [key]: breaker.startTrial(b[key], rec.id) }));
        if (!out) {
          rec.release = { before: current, live: live_was, own: mine?.own || await read(rec, "live"), at: at() }; save(rec); // Saved first, so a crash can always be undone.
          await p.save(rec.after); await p.publish();
        }
        const broken = await p.health(), seen_live = await read(rec, "live"), shown = evidence(rec.brief.acceptance, {}, seen_live), unhealthy = broken.length > 0;
        shared("breakers", b => Object.fromEntries(Object.entries(b).filter(([k]) => !k.startsWith(`${p.name}:`)))); // It got in and could look, so the way is open for the others.
        shared("cards", all => all.map(c => c.about === "login" && c.key.startsWith(`${p.name}:`) && ["shown", "waiting its turn"].includes(c.state) ? { ...c, state: "closed", closed_at: today(), closed_why: "It works again" } : c));
        broken.push(...(await spoiled(rec, p)).map(f => `${f} isn't part of this ticket, and customers see something else there now`));
        // Still the old page? Then it's only not live. Anything else that isn't what was saved, such as a blank page, is damage.
        broken.push(...differs(rec.after, seen_live).filter(f => flat(seen_live[f]) !== flat(rec.release.own[f])).map(f => `${f} isn't the old page, and the rest isn't what was saved either`));
        if (broken.length) {
          rec.broken_live = unhealthy ? await p.all_live() : null;
          if (!await undo(rec, p, broken)) return;
          rec.release = null; note(rec, "code", "undid the release", `${broken.join("\n")}\nThe old version is back and the check passes.`);
          return didn_t_work(rec, "undone", problem(p.name === "website" && broken.some(b => b.includes("opening-hours")) ? "hours_not_readable" : "broke_the_live_copy", broken[0]), unhealthy ? "health check" : "live check");
        }
        const live = differs(rec.after, seen_live).length ? [...shown.filter(r => !r.after), ...differs(rec.after, seen_live).map(f => ({ id: "The page", file: f }))] : shown.filter(r => !r.after);
        if (live.length) {
          const isNew = Object.keys(rec.after).some(f => rec.release.before[f] === null);
          note(rec, "code", "saved, but not live", live.map(r => `${r.id}: a customer can't see it yet (${r.file})`).join("\n"));
          return didn_t_work(rec, "not live", problem(isNew ? "new_page_not_on_publish_list" : "live_copy_is_old", `${live[0].file} was saved, but the live copy doesn't have it`), "live check");
        }
        rec.released_at = today(); note(rec, "code", `live on the ${p.name}`, "Read back from the live copy. It matches what was saved, line for line, and every acceptance check is true there.");
        if (rec.approval.by && !rec.approval.auto) shared("approved", all => [ // A newer yes for a page ends the older ones, unless the person said this one may be used again beside them.
          ...all.filter(x => rec.approval.again ? !(Object.hasOwn(rec.after, x.file) && x.text === rec.after[x.file]) : !Object.hasOwn(rec.after, x.file)),
          ...(rec.approval.again ? Object.entries(rec.after).filter(([, text]) => text !== null).map(([f, text]) => ({ file: f, text, by: rec.approval.by, at: rec.approval.at, until: rec.approval.again, ticket: rec.id })) : [])]);
        const helped = rec.answers.findLast(a => a.trusted);
        end(rec, "done", rec.approval.auto ? helped ? `Live and checked, after ${helped.from} answered` : "Live and checked. A page already approved, word for word" : `Live and checked, after ${rec.approval.by} said yes`);
      } catch (e) {
        if (e instanceof Halt || e instanceof InputError) throw e;
        // The place can say what's wrong by name, such as "login". Anything else is a connection or a fault. One place being down never stops work for the others.
        const known = typeof e.cause === "string", offline = e.message === "fetch failed" || ["AbortError", "TimeoutError"].includes(e.name) || /^(E[A-Z]+|UND_ERR\w*)$/.test(e.code || e.cause?.code || e.cause?.message || "");
        const cause = known ? e.cause : offline ? "connection" : "fault", login = cause === "login", what = { connection: `Can't reach the ${p.name}`, unfinished_edit: `An unfinished edit is in the way on the ${p.name}` }[cause] || `The ${p.name} reported a problem`;
        if (cause === "fault") faults.push(e);
        const k = `${p.name}:${cause}`, b = shared("breakers", all => ({ ...all, [k]: breaker.fail(all[k], { ticket: rec.id, at: today() }) }))[k];
        rec.status = "waiting"; rec.waiting = { who: boss, about: login && p.login || what, since: today(), key: k };
        note(rec, "code", "the release failed", `${e.message}.${b.open_since ? ` ${breaker.gaveUp(b) ? "It has failed too often. Nothing more is tried until a person answers the card." : "It keeps failing for the same cause, so the breaker is open. The next try is in six hours, or when a person has answered the card."}` : ""}`);
        ask_person(rec, "login", login
          ? { kind: "unblock", title: `Sign in to the ${p.name}`, why: "Finished work is waiting behind a login, and only you can sign in.", recommend: "Sign in, then answer yes.", draft: p.login || e.message }
          : { kind: "unblock", title: what, why: `${rec.release && cause !== "unfinished_edit" ? "It stopped in the middle of a release, so the change may be live already. The next try looks first." : "Finished work is waiting."} What it said: ${e.message}.`, recommend: cause === "unfinished_edit" ? "Finish that edit or take it out, then answer yes." : "Open it yourself and look. When it works, answer yes.", draft: showChanges(rec) }, { id: `C-${p.name}-${cause}`, key: k, steps: login ? [p.login || e.message, "Answer this card with yes"] : [] });
      } finally { lock.release(); }
    },
  };

  const flat = s => (s ?? "").replace(/\s+/g, " ").trim(), differs = (saved, live) => Object.keys(saved).filter(f => flat(saved[f]) !== flat(live[f]));
  /** Put the old version back, but only this ticket's own words. If somebody else has changed the file since, their work stays. */
  async function undo(rec, p, broken) {
    let clash; try { clash = await putBack(rec, p); } catch (e) { clash = `The ${p.name} stopped answering while the old version went back: ${e.message}`; }
    if (!clash) return true;
    // It isn't undone, so nothing here may say that it is.
    toLane(rec, l => record(l, { item: `${rec.id}-undone-${rec.reopened}`, verdict: "unsafe", at: today(), why: "It broke something and couldn't be undone" })); toLane(rec, l => outcome(l, { item: rec.id, good: false }));
    note(rec, "code", "couldn't undo it", `${broken.join("\n")}\n${clash}.`);
    ask_person(rec, "person", { kind: "problem", title: `${rec.id} broke the ${p.name} and is NOT undone`, why: `${broken[0]}. ${clash}.`, recommend: "Fix it by hand now, then answer yes.", draft: showChanges(rec) }, { steps: [`Open ${rec.brief.may_change.join(", ")} and take out what this ticket added`, "Look at the live page", "Answer this card with yes"] });
    rec.release = null; rec.still_broken = today(); withPerson(rec, "a fix by hand"); return false;
  }
  /** Other pages that customers now see differently, and not because somebody saved them that way. */
  async function spoiled(rec, p) {
    const was = rec.release.live || {}, live = await p.all_live(), saved = await p.all(), mine = new Set(rec.brief.may_change);
    const dropped = f => rec.changes.some(c => c.find?.includes(f) && !c.replace.includes(f)); // Taken off the publish list by this ticket, and a person said yes to that.
    return [...new Set([...Object.keys(was), ...Object.keys(live)])].filter(f => !mine.has(f) && flat(was[f]) !== flat(live[f]) && flat(live[f]) !== flat(saved[f]) && !dropped(f));
  }
  /** Returns null when the old version is really back, or a sentence that says why it isn't. */
  async function putBack(rec, p) {
    const now = await read(rec, "read"), put = {}, clash = [];
    for (const f of Object.keys(rec.release.before)) {
      if (now[f] === rec.after[f] || now[f] === rec.release.before[f]) { put[f] = rec.release.before[f]; continue; }
      const { after, bad } = applyChanges({ [f]: now[f] }, rec.changes.filter(c => c.file === f).reverse().map(c => ({ file: f, find: c.replace, replace: c.find ?? "" })));
      if (bad.length || rec.changes.some(c => c.file === f && (!c.replace || c.find === undefined))) clash.push(f); else put[f] = after[f];
    }
    if (clash.length) return `Somebody else changed the same words in ${clash.join(", ")} during the release, so nothing was overwritten`;
    await p.save(put); await p.publish();
    const wrong = [...differs(put, await read(rec, "live")).filter(f => put[f] !== null || rec.release.live?.[f] != null).map(f => `customers still don't see the old ${f}`), ...await p.health(), ...(await spoiled(rec, p)).map(f => `${f} is still wrong`)];
    return wrong.length ? `The old version was put back, but ${wrong.join(". ")}` : null;
  }

  function didn_t_work(rec, status, what, by) {
    rec.problems = [what.text]; rec.history.push({ build: rec.history.length + 1, by, changes: rec.changes, problems: [what] });
    rec.earlier.push(`${status === "undone" ? "Released and undone" : "Saved but never went live"}: ${what.text}`);
    learnFrom(rec, [what], by); rec.release = null; delete rec.broken_live;
    if (status === "undone") toLane(rec, l => record(l, { item: `${rec.id}-undone-${rec.reopened}`, verdict: "unsafe", at: today(), why: what.text }));
    toLane(rec, l => outcome(l, { item: rec.id, good: false }));
    if (rec.reopened) return stuck(rec, "It didn't work out there, twice");
    ask_person(rec, "notice", { kind: "problem", title: status === "undone" ? `${rec.id} broke the site and was undone` : `${rec.id} is saved but not live`, why: what.text, recommend: "Nothing to do now. The crew plans it again tomorrow with this lesson.", draft: showChanges(rec) });
    end(rec, status, what.text);
  }

  /** Move one ticket as far as it can go. */
  async function advance(rec, only) {
    if (rec.reserved_usd > 0) { const cost = settle([{ state: rec }], {}, null); note(rec, "code", "found a crash", "A call was in progress when the last run ended. Its full set-aside is counted as spent.", { cost_usd: cost }); save(rec); }
    try {
      while (rec.status === "queued") {
        const step = rec.step; if (only && step !== only) break;
        await steps[step](rec); save(rec);
        if (crashAfter === step) { log(rec, "code", "pretend crash", `The program dies here, straight after ${step}.`); process.exit(99); }
      }
    } catch (e) {
      if (e instanceof CeilingError && e.scope === "run") { save(rec); throw e; }
      if (e instanceof CeilingError) { rec.status = "stopped"; rec.ending = e.message; }
      else if (e instanceof Halt) { rec.status = e.status; rec.ending = e.message; }
      else throw e; // A fault in the code. The saved ticket is still good.
      note(rec, "code", rec.status, e.message); save(rec); failed.push(`${rec.id}: ${e.message}`);
    }
    return rec;
  }
  async function eachTicket(fits, only) {
    for (const { id } of tickets().filter(fits)) {
      try { await claimed(id, async rec => fits(rec) && advance(rec, only)); }
      catch (e) { if (!(e instanceof CeilingError)) throw e; failed.push(e.message); return false; }
    }
    return true;
  }

  /* ---- the parts of a run that need no model ---- */
  function newTicket(item, id) {
    return { id, ...item, status: "queued", step: "plan", lane: null, risk: null, brief: null, before: null, after: null, changes: null, evidence: null, problems: null, approval: null, release: null, waiting: null, ending: null,
      answers: [], replies: [], earlier: [], history: [], trail: [], attempts: {}, answers_from: {}, plans: 0, builds: 0, reviews: 0, fixes: 0, reopened: 0, outcome: null, calls: 0, spent_usd: 0, reserved_usd: 0 };
  }
  async function takeIn(items) {
    await withLock(file("locks", "intake.lock"), () => {
      const all = tickets(), seen = new Set(all.flatMap(t => [t.ref, ...t.replies]));
      let next = Math.max(team.first_ticket - 1, ...all.map(t => Number(t.id.slice(2)))) + 1;
      for (const item of items) {
        if (seen.has(item.ref)) continue;
        const bad = check(item, ticketRule, item.ref ? `ticket ${item.ref}` : "ticket");
        if (bad.length) { failed.push(`Couldn't take in a ticket. ${bad.join(". ")}`); continue; }
        seen.add(item.ref);
        const first = s => s.toLowerCase().split(/[^\p{L}]+/u).find(w => w.length > 2);
        // Some mail programs drop the thread mark. The same writer and the same subject is a reply too.
        const subject = s => s.toLowerCase().replace(/^(?:(?:re|fwd?|fw|aw|wg|sv|vs|antw|antwort|tr|rv|r)\s*(?:\[\d+\])?:\s*|\[[^\]]*\]\s*|\([^)]*\)\s*)+/, "").replace(/\s+/g, " ").trim();
        const named = t => t.waiting?.who && first(t.waiting.who) && first(t.waiting.who) === first(item.from), isReply = subject(item.title) !== item.title.toLowerCase().replace(/\s+/g, " ").trim(), asked = all.filter(t => t.status === "waiting" && t.waiting.thread && named(t));
        const about = (item.thread ? all.find(t => t.ref === item.thread) : isReply && all.find(t => t.from === item.from && t.source === item.source && subject(t.title) === subject(item.title) && (t.waiting?.thread || t.answers.length))) || (isReply && asked.length === 1 ? asked[0] : undefined);
        // Staff asked somebody outside? Then an answer in that thread is what the ticket waits for. It never counts as staff, so a person sees whatever comes of it.
        // In a stranger's thread only that stranger, or the one we asked, may answer. Anybody else gets a ticket of their own.
        const theirs = about && (item.trusted || item.from === about.from || about.trusted || named(about));
        if (theirs && about.status === "queued" && about.step === "plan" && about.answers.length) { about.answers.push({ from: item.from, text: item.text, trusted: item.trusted, at: item.received }); about.replies.push(item.ref); note(about, "code", `more came from ${item.from}`, item.text); save(about); continue; } // A second reply before anybody has read the first.
        if (theirs && about.status === "waiting" && about.waiting.thread) { about.answers.push({ from: item.from, text: item.text, trusted: item.trusted, at: item.received }); about.replies.push(item.ref); about.status = "queued"; about.step = "plan"; about.waiting = null; note(about, "code", `the answer came from ${item.from}`, item.text); save(about); closeCard(about.id, "question", "The answer arrived"); did.push(`${about.id} restarted: ${item.from} answered`); continue; }
        if (about?.released_at) { about.outcome = false; toLane(about, l => outcome(l, { item: about.id, good: false })); note(about, "code", "somebody wrote back about it", item.text); save(about); }
        const rec = newTicket(item, `T-${next++}`); note(rec, "code", `took it in (${item.source})`, `From ${item.from}${item.trusted ? "" : ", who doesn't work here"}.`); save(rec); did.push(`${rec.id} taken in`);
      }
    });
  }
  const closeCard = (id, about, why) => shared("cards", all => all.map(c => c.ticket === id && c.about === about && c.state !== "closed" ? { ...c, state: "closed", closed_at: today(), closed_why: why } : c));

  /** Do what the person answered. The answer was written on the card, and this carries it out once. */
  async function carryOut(c) {
    if (c.answer.to !== wordsOn(c)) { // The words on the card aren't the ones that were answered.
      shared("cards", all => all.map(x => x.id === c.id ? { ...x, state: "shown", shown_at: today(), expires: plus(today(), EXPIRES[c.kind]), answer: null, quick: x.quick, why: `This card changed after ${c.answer.by} answered it, so read it again. ${c.why}` } : x)); skipped.push(`${c.id} changed after it was answered, so it has to be answered again`); return;
    }
    const { verdict, by, note: words } = c.answer, me = { by, at: c.answer.at }; let free = true;
    if (c.about === "login") {
      if (verdict === "yes") {
        if (c.key.endsWith(":login")) places.find(p => c.key.startsWith(p.name + ":"))?.pretendSignIn?.();
        shared("breakers", b => b[c.key] ? { ...b, [c.key]: breaker.fixed(b[c.key]) } : b);
      }
    } else if (c.about === "closed") {
      if (verdict !== "yes") for (const id of c.tickets.filter(id => words.toUpperCase().match(/T-\d+/g)?.includes(id))) free = await claimed(id, rec => { if (rec.answered?.includes(c.id)) return true; rec.answered = [...rec.answered || [], c.id]; rec.answers.push({ from: by, text: words, trusted: true, at: today() }); Object.assign(rec, { status: "queued", step: "plan", ending: null, waiting: null, fixes: 0, problems: null }); note(rec, by, "opened it again", words); save(rec); return true; }) && free;
    } else if (c.about === "notice") {
      if (verdict === "change") free = await claimed(c.ticket, rec => { if (!rec.answered?.includes(c.id)) { rec.answered = [...rec.answered || [], c.id]; rec.answers.push({ from: by, text: words, trusted: true, at: today() }); note(rec, by, "answered", words); save(rec); } return true; });
    } else free = await claimed(c.ticket, rec => {
      if (rec.answered?.includes(c.id)) return true; // Already carried out, and the program died before it could close the card.
      rec.answered = [...rec.answered || [], c.id];
      const late = c.about === "release" && verdict === "yes" && c.expires < c.answer.at;
      const again = (step, problems) => { Object.assign(rec, { step, status: "queued", waiting: null, fixes: 0, problems }); };
      if (c.about === "release") {
        if (!late && !(rec.moved && verdict === "yes")) toLane(rec, l => record(l, { item: `${rec.id}-${c.id}`, verdict: { yes: "same", change: "edited", no: "skipped" }[verdict], at: today(), why: words || "" }));
        if (late) { note(rec, by, "said yes too late", `The card went out of date on ${c.expires.slice(0, 10)}. The facts are checked again, and it needs a new yes.`); again("build", null); }
        else if (verdict === "yes") { rec.approval = { ...me, fingerprint: c.fingerprint, ...(c.answer.again ? { again: c.answer.again } : {}) }; rec.moved = null; rec.step = "release"; rec.status = "queued"; rec.waiting = null; note(rec, by, "said yes", words || "To exactly this version."); }
        if (verdict === "change") { note(rec, by, "asked for a change", words); again("build", [words]); if (c.answer.lesson) learnFrom(rec, [problem(c.answer.lesson, words)], by, true); }
      } else if (c.about === "question" && verdict !== "no") { if (rec.waiting?.thread) rec.waiting.asked_at = today(); note(rec, by, "sent the question", words || "As written."); }
      else if (c.about === "condition" && verdict === "yes") { rec.met = [...rec.met || [], rec.asked_for]; note(rec, by, "said it has happened", words || rec.asked_for); again("build", null); }
      else if (c.about === "person" && verdict === "yes") { note(rec, by, "did it", words || c.title); delete rec.still_broken; end(rec, "done", `${by} did this one`); }
      else if (verdict !== "no") { rec.answers.push({ from: by, text: verdict === "yes" ? c.recommend : words, trusted: true, at: today() }); note(rec, by, "answered", rec.answers.at(-1).text); again("plan", null); }
      if (verdict === "no") { note(rec, by, "said no", words); end(rec, "closed", `${by} said no: ${words}`); }
      save(rec); return true;
    });
    if (!free) return; // Another worker has the ticket. The answer stays on the card for the next run.
    shared("cards", all => all.map(x => x.id === c.id ? { ...x, state: "closed", closed_at: today() } : x)); did.push(`${c.id} carried out: ${by} said ${verdict}`);
  }

  /** A week later, is it still true out there? This is the outcome, and it feeds the ladder. */
  async function lookBack() {
    const all = tickets(), due = all.filter(t => t.released_at && t.outcome === null && Date.parse(today()) - Date.parse(t.released_at) >= 5 * DAY);
    for (const t of due) await claimed(t.id, async rec => {
      const later = all.some(o => o.id !== rec.id && o.released_at > rec.released_at && o.brief.may_change.some(f => rec.brief.may_change.includes(f)));
      const right = evidence(rec.brief.acceptance, {}, await read(rec, "live")).every(r => r.after);
      if (!right && later) { rec.outcome = "replaced"; note(rec, "code", "looked again a week later", "A later ticket changed the same file, so this one can't be judged. It isn't counted."); save(rec); did.push(`${rec.id} looked at again: replaced by later work`); return; }
      rec.outcome = right;
      toLane(rec, l => outcome(l, { item: rec.id, good: rec.outcome })); note(rec, "code", "looked again a week later", rec.outcome ? "Still right on the live copy, and nobody wrote back about it." : "It isn't true on the live copy any more."); save(rec); did.push(`${rec.id} looked at again: ${rec.outcome ? "still right" : "not right any more"}`);
    });
  }
  const ripe = t => ["undone", "not live"].includes(t.status) && !t.reopened && t.ended_at.slice(0, 10) < today().slice(0, 10);

  /** Tickets held by a breaker that has been dealt with, or has waited long enough for one trial. */
  const freed = t => t.status === "waiting" && (t.waiting.until ? t.waiting.until <= today().slice(0, 10) : t.waiting.key && breaker.ask(look("breakers")[t.waiting.key], today(), t.id) !== "open");

  async function work() { return await eachTicket(t => t.status === "queued" && t.step === "plan", "plan") && await eachTicket(t => t.status === "queued"); }
  function finish() {
    const dealt = deal(), all = tickets(), every = look("cards").filter(c => c.state === "shown"), open = every.filter(c => !c.quick), quick = every.filter(c => c.quick);
    needs.push(...every.map(c => `${c.id}: ${c.title}`), ...all.filter(t => t.status === "waiting").map(t => `${t.id} waits on ${t.waiting.who}: ${t.waiting.about}`));
    skipped.push(...dealt.wait.map(c => `${c.id} is held back. ${boss} already has ${dealt.limit} cards this week`));
    const r = { ...result({ system: "crew", at: today(), did, skipped, needs, failed }), worker, calls: ctx.spend.calls, cost_usd: Math.round(ctx.spend.spent_usd * 1e6) / 1e6, cards: { closed_last_week: dealt.closed_last_week, limit: dealt.limit, shown: open.length, held_back: dealt.wait.length }, quick: { shown: quick.length, held_back: dealt.quick_waiting } };
    writeSafely(file("results", `${today().replace(":", "")}-${worker}.json`), r); return r;
  }

  /** Every other ticket had its turn first, and the result is saved. Then an unknown fault is still loud. */
  function done(gate) { const r = { gate, ...finish() }; if (faults.length) throw faults[0]; return r; }

  return {
    ctx, look, tickets, load,
    /** One whole pass. The gate comes first: no work means no model and no cost. */
    async run() {
      const items = await fetchTickets(today()), all = tickets(), seen = new Set(all.flatMap(t => [t.ref, ...t.replies])), cards = look("cards");
      const why = [[items.filter(i => !seen.has(i.ref)).length, "new messages"], [cards.filter(c => c.state === "answered").length, "answered cards"], [all.filter(t => t.status === "queued").length, "tickets in the queue"], [all.filter(ripe).length, "tickets to try again"], [all.filter(freed).length, "tickets whose breaker can be tried"]].filter(([n]) => n);
      await lookBack();
      const escaped = cases.replay(dir, learn.rulesOn(look("lessons"))).filter(c => c.state === "escaped");
      if (escaped.length) { failed.push(`Old mistakes would get through again: ${escaped.map(c => c.id).join(", ")}. Nothing was started`); return { gate: why, ...finish() }; }
      if (!why.length) return { gate: why, ...finish() };
      for (const c of cards.filter(c => c.state === "answered")) await carryOut(c); // Before the new messages, so a reply finds the ticket as the person left it.
      await takeIn(items);
      for (const { id } of tickets().filter(ripe)) await claimed(id, rec => { rec.reopened++; rec.step = "plan"; rec.status = "queued"; rec.ending = null; note(rec, "code", "tries again", `The first try ended as "${rec.earlier.at(-1)}". The planner sees that, and the lesson.`); save(rec); });
      for (const { id } of tickets().filter(freed)) await claimed(id, rec => { rec.status = "queued"; note(rec, "code", "may try again", rec.waiting.until ? "The date has come." : `${rec.waiting.key} was dealt with, or enough time has passed for one try.`); rec.waiting = null; save(rec); });
      await work();
      return done(why);
    },
    /** Only work the queue. For a second worker in another window. */
    async work() { await work(); return done([]); },
    answer(id, { by, verdict, note: words, lesson, again }) {
      if (!by?.trim()) throw new InputError('Say who is answering: --by "Your name".');
      if (!team.people.includes(by.trim())) throw new InputError(`"${by.trim()}" isn't on the list of people who may answer. team.json lists: ${team.people.join(", ")}.`);
      if (verdict !== "yes" && !words?.trim()) throw new InputError(`Say why: --note "..."`);
      shared("cards", all => {
        const c = all.find(x => x.id === id);
        if (!c) throw new InputError(`There is no card called "${id}". Type: node run.mjs cards`);
        if (c.state !== "shown") throw new InputError(`${id} can't be answered now. It is ${c.state}.`);
        if (c.about === "closed" && verdict !== "yes" && !c.tickets.some(t => words.toUpperCase().match(/T-\d+/g)?.includes(t))) throw new InputError(`Say which ticket needs work, such as ${c.tickets[0]}.`);
        if (again !== undefined && (c.about !== "release" || verdict !== "yes" || c.reserved)) throw new InputError("Only a yes to a page can say it may be used again, and never one that is always yours to decide.");
        if (again !== undefined && !(/^\d{4}-\d\d-\d\d$/.test(again) && again >= today().slice(0, 10) && again <= plus(today(), AGAIN_DAYS).slice(0, 10))) throw new InputError(`Give the last day this page may be used again, like 2026-12-18, at most ${AGAIN_DAYS} days away.`);
        return all.map(x => x.id === id ? { ...x, state: "answered", answer: { to: wordsOn(c), by: by.trim(), verdict, note: words?.trim() || "", ...(lesson ? { lesson } : {}), ...(again ? { again } : {}), at: today() } } : x);
      });
    },
    /** A failed ticket gets fresh attempts only when a person asks for them. */
    retry: id => claimed(id, rec => { if (!["failed", "stopped"].includes(rec.status)) throw new InputError(`${id} hasn't failed. It is ${rec.status}.`); rec.attempts = {}; rec.status = "queued"; rec.ending = null; rec.spent_before = (rec.spent_before || 0) + rec.spent_usd; rec.calls = 0; rec.spent_usd = 0; note(rec, "a person", "allowed another try"); save(rec); return true; }),
    /** The alarm. Late, stuck and failed all count. Run it from a different clock than the crew's. */
    alarms() {
      const out = [], A = team.alarm, last = listFiles(file("results"), ".json").map(f => readJson(file("results", f))).at(-1), age = x => (Date.parse(today()) - Date.parse(x)) / 36e5;
      if (!last) out.push("The crew has never finished a run.");
      else { if (age(last.at) > A.late_after_hours) out.push(`The last finished run was ${last.at}, ${Math.round(age(last.at))} hours ago. It should be under ${A.late_after_hours}.`); if (last.state === "failed") out.push(`The last run failed: ${last.failed[0]}.`); }
      for (const t of tickets()) {
        if (t.status === "waiting" && !t.waiting.until && age(t.waiting.since) > A.waiting_days * 24) out.push(`${t.id} has waited on ${t.waiting.who} since ${t.waiting.since}: ${t.waiting.about}.`);
        if (t.still_broken) out.push(`${t.id} broke something on ${t.still_broken} and it isn't undone. Customers may still see it.`);
        if (t.waiting?.until < today().slice(0, 10)) out.push(`${t.id} was due to start on ${t.waiting.until}, and it hasn't.`);
        if (["failed", "stopped"].includes(t.status)) out.push(`${t.id} ${t.status}: ${t.ending}.`);
      }
      for (const c of look("cards")) if (c.kind === "problem" && ["shown", "waiting its turn"].includes(c.state)) out.push(`${c.title}. Card ${c.id} hasn't been answered.`);
      for (const c of look("cards")) if (c.state === "shown" && c.expires < today()) out.push(`Card ${c.id} went out of date on ${c.expires.slice(0, 10)}: ${c.title}.`);
      for (const [k, b] of Object.entries(look("breakers"))) if (b.open_since) out.push(`The breaker for ${k} has been open since ${b.open_since}.${breaker.gaveUp(b) ? " The crew has stopped trying and waits for a person." : ""}`);
      for (const c of learn.rulesWithoutCheck(look("lessons"))) out.push(`"${c}" has become a rule, and nobody has written a check for it.`);
      return out;
    },
    cases: () => cases.replay(dir, learn.rulesOn(look("lessons"))),
  };
}
