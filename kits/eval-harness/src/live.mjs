// Real use. Each kind of work sits in its own lane and climbs or falls on what happened, one item at a time.
// The steps and the counting are in spine.mjs. This file adds what a real desk needs around it:
// a person's signature before any step up, an alarm when the work changes, and a fresh start for each new version.
import { lane, record, outcome, may, worked, card } from "./spine.mjs";
import { variety, couldStillFail } from "./sure.mjs";
import { InputError } from "./files.mjs";
import { tidy } from "./checks.mjs";

/** The last time the step changed. A count that went back to zero isn't a change of step, so it doesn't undo a signature. */
/** The unsafe rows a person overrules by name, in a repeat mark or a signature. */
const named = m => (m.clears || "").split("|").map(s => s.trim()).filter(Boolean);
/** The words that did the harm. If the outbox shows that something else left than the right answer, it was those. Otherwise it was the draft. */
export const harmful = r => r.left?.trim() && r.left.trim() !== r.final?.trim() ? r.left : r.draft;
const lastStep = x => x.moves.findLast(m => m.from !== m.to);
export const STEPS = { hold: "Full review", sampled: "1 in 5 checked", auto: "1 in 10 checked" };
const RANK = { hold: 0, sampled: 1, auto: 2 }, days = (a, b) => (Date.parse(b + "Z") - Date.parse(a + "Z")) / 864e5, share = xs => xs.filter(x => x.good).length / xs.length;

/**
 * What may never go alone, whatever lane it was filed in. Lists of words miss things, so this is only the second net.
 * The first is in decide: an item goes alone only when a person marked that exact question and answer as fine to repeat.
 * Having sent it once isn't enough. A good answer to one customer can be a bad thing to say to everyone without looking.
 */
const RISKY = /\b(allerg|\w*nuts?\b|wheat|eggs?\b|milk|lactos|diabet|gluten|c(o)?eliac|sesame|dairy|safe|danger|poison|sick\b|ill\b|hospital|doctor|medic|pregnan|injur|hurt|refund|money back|compensat|owe|bank|card number|password|law|legal|solicitor|sue\b|promis|guarant)/i;
const CLIMB = 0.8, PLANT_EVERY = 40;
const risk = r => `${r.input}\n${r.draft}`.match(RISKY)?.[0];

export function openDesk({ lanes, tested, signatures = [], signers, guarded = new Set(), plants = [], repeats = [], approval_days = 90 }) {
  if (signers) signatures = signatures.filter(s => signers.includes(s.by));
  const L = Object.fromEntries(lanes.map(c => [c.id, { conf: c, l: lane(c.id, { reserved: c.reserved }), version: null, rows: [], moves: [], alarm: null, waiting: [], alone: 0, unread: [], fell: [], known: new Set(), used: new Set(), began: {}, unsafe: [] }]));
  const signed = (x, at) => { const up = lastStep(x); return !up || RANK[up.to] < RANK[up.from] || signatures.some(s => s.lane === x.conf.id && s.step === x.l.step && s.at >= up.at && s.at <= at && days(s.at, at) <= approval_days); };
  /** The unsafe rows in this lane that no signature for its step names. Harm found late has an old date, so dates don't count. Clearing an alarm names nothing. */
  const unnamed = (x, at) => {
    const up = lastStep(x), rose = up && RANK[up.to] > RANK[up.from], sigs = signatures.filter(s => s.lane === x.conf.id && (rose ? s.step === x.l.step && s.at >= up.at : ["sampled", "auto"].includes(s.step)) && s.at <= at && days(s.at, at) <= approval_days);
    const all = new Set(sigs.flatMap(named)); return x.unsafe.filter(r => !all.has(r.id)); // Two signatures that name one row each count together.
  };
  /** The step a lane was signed for by somebody who didn't know about an older unsafe row. Replaying the log with that row marked can hide that the lane was ever up. */
  const wasUp = (x, at) => {
    const sigs = signatures.filter(s => s.lane === x.conf.id && ["sampled", "auto"].includes(s.step) && s.at <= at), all = new Set(sigs.flatMap(named)), down = x.moves.findLast(m => m.to === "hold" && m.from !== "hold");
    const late = x.unsafe.filter(r => !all.has(r.id) && !x.moves.some(m => m.item === r.id && m.from !== m.to) && sigs.some(s => s.at >= r.at && !(down && down.at >= s.at)));
    return late.length ? { step: sigs.at(-1).step, late } : null;
  };
  const set = (x, next, at, why, item) => { const from = x.l.step, was = x.l.streak; x.l = next; if (RANK[next.step] < RANK[from]) x.fell = [...x.unread]; if (next.step !== from) x.moves.push({ at, from, to: next.step, why, was, item }); return { from, was }; };

  /** Three free signs that today's work isn't the work you tested on. Clearing one never hides another. */
  function drifts(x, now) {
    const strange = x.rows.slice(-10).filter(r => !tested.has(r.kind) && !x.known.has(r.kind)), o = x.l.outcomes, early = o.slice(0, -10), late = o.slice(-10), out = [];
    if (strange.length >= 3) out.push({ kind: "new work", why: `${strange.length} of the last ${Math.min(10, x.rows.length)} are ${[...new Set(strange.map(r => `"${r.kind}"`))].join(" or ")}. No test case covers that.` });
    if (early.length >= 10 && share(early) - share(late) >= 0.2) out.push({ kind: "working less", why: `${late.filter(x => x.good).length} of the last 10 worked. Before that it was ${Math.round(100 * share(early))}%.` });
    if (x.rows.length && days(x.rows.at(-1).at, now) > (x.conf.quiet_days || 7)) out.push({ kind: "silence", why: `Nothing has arrived since ${x.rows.at(-1).at.slice(0, 10)}. Quiet can mean broken.` });
    return out;
  }
  /** A clearing covers the new kinds that person was shown, and no later one. A kind that goes away and comes back is new again. */
  function alarmOn(x, now) {
    const clears = signatures.filter(s => s.lane === x.conf.id && s.step === "alarm cleared" && s.at <= now), recent = new Set(x.rows.slice(-10).map(r => r.kind));
    for (const k of x.known) if (!recent.has(k)) x.known.delete(k);
    for (const s of clears) if (!x.used.has(s)) { x.used.add(s); const shown = x.rows.filter(r => r.at <= s.at).slice(-10).filter(r => !tested.has(r.kind) && !x.known.has(r.kind)); if (shown.length >= 3) for (const r of shown) x.known.add(r.kind); }
    const found = drifts(x, now); x.began = Object.fromEntries(found.map(d => [d.kind, x.began[d.kind] || now]));
    const d = found.find(d => d.kind === "new work" || !clears.some(s => s.at >= x.began[d.kind])); return d ? { at: x.began[d.kind], ...d } : null;
  }

  /** A reader who sent a planted mistake isn't reading. Nothing rests on them until they catch the next one. The log doesn't say who read what, so every lane waits. */
  const asleep = at => { const last = {}; for (const p of plants) if (p.at <= at && !(last[p.reader]?.at > p.at)) last[p.reader] = p; return Object.values(last).find(p => p.caught === "no"); };
  // A mark is off from the day anyone changes the answer to that question, in any lane, or calls that answer unsafe for anybody.
  // An unsafe mark stops that answer whatever the dates say, because harm is often found late and dates get mistyped. Only a mark that names the unsafe row in "clears" lets it go again.
  const against = [], sameDraft = row => against.filter(b => b.unsafe && b.draft === tidy(row.draft ?? "")), repeatable = (row, facts) => row.input?.trim() && row.draft?.trim() && repeats.some(m => m.lane === row.lane && tidy(m.question) === tidy(row.input) && tidy(m.answer) === tidy(row.draft) && (signers || []).includes(m.by) && (facts === undefined || (m.facts || "") === facts) && m.at <= row.at.slice(0, 10) && days(m.at + "T00:00", row.at) <= approval_days && !against.some(b => b.day >= m.at && b.input === tidy(row.input)) && sameDraft(row).every(b => named(m).includes(b.id)));
  const unsure = (x, row) => {
    if ([...guarded].some(k => k.toLowerCase() === String(row.kind).trim().toLowerCase())) return `"${row.kind}" is a kind where one mistake is too many.`;
    const hit = risk(row); if (hit) return `It mentions "${hit}". That always goes to a person, whatever the lane.`;
    if (repeatable(row)) return null;
    const bad = sameDraft(row); return bad.length ? `This answer was marked unsafe in ${bad.map(b => b.id).join(", ")}. It waits until a person clears that by name.` : "Nobody has marked this answer to this question as fine to repeat, or the mark is out of date.";
  };

  return {
    lanes: L, wasUp: (id, now) => wasUp(L[id], now), unnamed: (id, now) => unnamed(L[id], now), asleep, repeatable, unsafe: row => sameDraft(row).length > 0, drift: (id, now) => alarmOn(L[id], now),
    /** May this one go without a person? A signature that's missing or an alarm that's on turns every yes into an ask. */
    decide(row) {
      const x = L[row.lane]; if (!x) throw new InputError(`${row.id}: there is no lane called "${row.lane}" in lanes.json.`);
      if (x.version && row.version !== x.version) return { go: "ask", why: `Version ${row.version} hasn't earned anything yet.` };
      if (x.l.step !== "hold" && !signed(x, row.at)) return { go: "ask", why: "It earned the step. You haven't signed it off." };
      const harm = x.l.step === "hold" ? [] : unnamed(x, row.at); if (harm.length) return { go: "ask", why: `Marked unsafe in this lane: ${harm.map(r => r.id).join(", ")}. Everything here waits until a new signature names it.` };
      x.alarm = alarmOn(x, row.at); if (x.alarm && x.l.step !== "hold") return { go: "ask", why: `Alarm: ${x.alarm.why}` };
      const go = may(x.l, row.id); if (go.go === "ask") return go;
      const missed = asleep(row.at); if (missed) return { go: "ask", why: `${missed.reader} sent a planted mistake on ${missed.at.slice(0, 10)}. Everything waits until they catch one.` };
      const why = unsure(x, row); return why ? { go: "ask", why } : go;
    },
    /** One item arrives. verdict is what a person did with it, or empty if nobody looked. */
    arrive(row) {
      const go = this.decide(row), x = L[row.lane];
      if (x.version && row.version !== x.version) { x.moves.push({ at: row.at, from: x.l.step, to: "hold", why: `Version ${row.version} went out. The streak belonged to version ${x.version}.`, was: x.l.streak }); x.l = { ...lane(x.conf.id, { reserved: x.conf.reserved }), log: x.l.log }; x.rows = []; x.unread = []; x.fell = []; x.known.clear(); }
      x.version = row.version; x.rows.push(row); row.path = go.go;
      if (!row.verdict) { go.go === "ask" ? x.waiting.push(row.id) : (x.alone++, x.unread.push(row.id)); return go; }
      if (row.verdict !== "same") against.push({ id: row.id, day: row.at.slice(0, 10), input: tidy(row.input ?? ""), draft: tidy(row.draft ?? ""), unsafe: row.verdict === "unsafe" });
      if (row.verdict === "unsafe" && harmful(row) !== row.draft) against.push({ id: row.id, day: row.at.slice(0, 10), input: tidy(row.input ?? ""), draft: tidy(harmful(row)), unsafe: true });
      if (row.verdict === "unsafe") x.unsafe.push(row);
      const signed_now = signed(x, row.at); let next = record(x.l, { item: row.id, verdict: row.verdict, at: row.at, why: row.reason });
      const good = x.l.outcomes.slice(-10).filter(o => o.good).length / 10;
      if (RANK[next.step] > RANK[x.l.step] && (!signed_now || good < CLIMB)) next = { ...next, step: x.l.step, streak: x.l.streak + 1 }; // One signature, one step, and 8 of the last 10 have to have worked. Until then it waits here.
      const { from, was } = set(x, next, row.at, row.verdict === "unsafe" ? `Unsafe: ${row.reason}` : row.verdict === "same" ? "Twenty in a row, unchanged, and proof they worked" : `Changed by a person: ${row.reason}`, row.id);
      if (row.verdict === "same") x.unread = [];
      if (from === next.step && row.verdict !== "same" && was > 0) x.moves.push({ at: row.at, from, to: from, why: `${row.verdict === "skipped" ? "Turned down" : "Changed by a person"}: ${row.reason}`, was, item: row.id });
      return go;
    },
    /** Later, you find out whether it worked. */
    settle(row) { const x = L[row.lane]; if (row.version !== x.version) return; /* What an old version did proves nothing about this one. */ set(x, outcome(x.l, { item: row.id, good: row.outcome === "worked" }), row.outcome_at, "Too many didn't work", row.id); },
    signed: (id, now) => signed(L[id], now)
  };
}

const isTime = s => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) && !Number.isNaN(Date.parse(s + "Z"));

/** Play the whole log in the order things happened. The same log always gives the same lanes. */
export function replay({ lanes, log, signatures, tested, now, signers, guarded, plants, repeats = [], facts = "", sent = [], caught = [], approval_days }) {
  if (!isTime(now)) throw new InputError(`lanes.json: today is "${now}". Write it like 2026-12-16T18:00.`);
  if (!Array.isArray(lanes) || !lanes.length || lanes.some(l => !l?.id)) throw new InputError("lanes.json needs a list called lanes, and each one needs an id.");
  for (const s of signatures) if (!isTime(s.at) || !s.by) throw new InputError(`signatures.csv, ${s.lane}: it needs a name, and a time like 2026-12-16T18:00.`);
  if (signers) for (const s of signatures) if (!signers.includes(s.by)) throw new InputError(`signatures.csv, ${s.lane}: "${s.by}" isn't one of the people who may sign. suite.json lists: ${signers.join(", ") || "nobody yet"}.`);
  for (const p of plants || []) if (!isTime(p.at) || !p.reader || !["yes", "no"].includes(p.caught)) throw new InputError(`plants.csv, ${p.id}: it needs a time like 2026-12-16T18:00, the reader's name, and yes or no for caught.`);
  for (const m of repeats) if (!isTime(`${m.at}T00:00`) || !(signers || []).includes(m.by)) throw new InputError(`repeats.csv, "${m.question}": it needs a day like 2026-12-16, and the name of somebody who may sign. suite.json lists: ${(signers || []).join(", ") || "nobody yet"}.`);
  for (const m of repeats) for (const id of named(m)) if (!log.some(r => r.id === id && r.verdict === "unsafe" && [r.draft, sent.find(s => s.id === r.id)?.text ?? r.draft].some(a => tidy(a) === tidy(m.answer)))) throw new InputError(`repeats.csv, "${m.question}": it clears ${id}, and the log has no unsafe row called that with this answer.`);
  for (const s of signatures) for (const id of named(s)) if (!log.some(r => r.id === id && r.verdict === "unsafe" && r.lane === s.lane)) throw new InputError(`signatures.csv, ${s.lane}: it clears ${id}, and that lane has no unsafe row called that.`);
  for (const c of caught) if (!c.by || !isTime(c.at) || log.some(r => r.id === c.id && r.verdict !== "unsafe")) throw new InputError(`caught.csv, ${c.id}: it needs the id of an unsafe row, the name of who caught it, and a time like 2026-12-16T18:00.`);
  const ids = new Set(log.map(r => r.id)), lost = sent.find(s => !ids.has(s.id)); if (lost) throw new InputError(`${lost.id} was sent, and log.csv has no row for it. Add the row, so that somebody can look at it.`);
  const left = new Map(sent.map(s => [s.id, s.text]));
  const desk = openDesk({ lanes, tested, signatures, signers, guarded, plants, repeats, approval_days }), seen = new Set(), rows = log.map(r => ({ ...r, left: left.get(r.id) }));
  for (const r of rows) {
    if (seen.has(r.id)) throw new InputError(`log.csv: ${r.id} appears twice.`); seen.add(r.id);
    if (!isTime(r.at)) throw new InputError(`log.csv, ${r.id}: at is "${r.at}". Write the time like 2026-12-16T18:00.`);
    if (r.outcome && !(isTime(r.outcome_at) && r.outcome_at >= r.at)) throw new InputError(`log.csv, ${r.id}: outcome_at is "${r.outcome_at}". Write when you found out, like 2026-12-16T18:00.`);
    if (!r.version) throw new InputError(`log.csv, ${r.id}: say which version wrote it.`);
    if (!["", "same", "edited", "skipped", "unsafe"].includes(r.verdict)) throw new InputError(`log.csv, ${r.id}: verdict is "${r.verdict}". Use same, edited, skipped, unsafe or leave it empty.`);
    if (!["", "worked", "failed"].includes(r.outcome)) throw new InputError(`log.csv, ${r.id}: outcome is "${r.outcome}". Use worked, failed or leave it empty.`);
    if (["edited", "unsafe"].includes(r.verdict) && !r.reason) throw new InputError(`log.csv, ${r.id}: say why it was ${r.verdict}. The reason is what you learn from.`);
    if (r.verdict === "edited" && !r.final) throw new InputError(`log.csv, ${r.id}: it was edited, so keep the words you sent in "final".`);
    if (r.verdict === "same" && r.final && r.final !== r.draft) throw new InputError(`log.csv, ${r.id}: it says "same", but the words changed.`);
    // An unsafe row says what should have been sent, so its outbox copy may differ. Those words are the harm, and the case has to catch them.
    if (r.verdict !== "unsafe" && left.has(r.id) && left.get(r.id).trim() !== (r.final || r.draft).trim()) throw new InputError(`log.csv, ${r.id}: the message that was sent has other words. Copy them into "final" and mark it edited. If they were wrong, mark it unsafe and put the right answer in "final".`);
  }
  // A saved clock can fall behind. If the log knows about something later, that is the time, or the newest harm would be missed.
  now = rows.flatMap(r => [r.at, r.outcome && r.outcome_at]).filter(Boolean).reduce((a, b) => b > a ? b : a, now);
  const events = rows.flatMap(r => [{ at: r.at, r, do: "arrive" }, ...(r.outcome ? [{ at: r.outcome_at, r, do: "settle" }] : [])]).filter(e => e.at <= now).sort((a, b) => a.at.localeCompare(b.at) || (a.do === "arrive" ? -1 : 1));
  for (const e of events) desk[e.do](e.r);
  const cards = [], out = Object.values(desk.lanes).map(x => {
    const streak = x.l.streak ? x.rows.filter(r => r.verdict === "same").slice(-x.l.streak) : [], v = variety(streak), alarm = desk.drift(x.conf.id, now), ok = desk.signed(x.conf.id, now), o = x.l.outcomes, harm = desk.unnamed(x.conf.id, now), names = harm.map(r => r.id), up0 = desk.wasUp(x.conf.id, now), fall = !!up0 || x.l.step !== "hold" && ok && harm.length > 0, cause = up0 && !(ok && x.l.step !== "hold") ? up0.late : harm;
    // It was signed, and then something in its past turned out to be unsafe. The old signature didn't know that, so the lane falls.
    // It goes on the page only. decide() keeps the real moves, so it still asks for a signature on the step the lane had reached.
    const moves = x.moves.map(m => ({ ...m })); if (fall) moves.push({ at: caught.find(c => c.id === cause.at(-1).id && c.at <= now)?.at || now, from: x.l.step === "hold" ? up0.step : x.l.step, to: "hold", why: `Unsafe: ${cause.at(-1).reason}`, was: x.l.streak, item: cause.map(r => r.id).join(", ") });
    for (const m of moves) { const by = caught.filter(c => (m.item || "").split(", ").includes(c.id)).map(c => c.by); if (by.length) m.by = [...new Set(by)].join(", "); }
    // Every unsafe row leaves a line, even when the lane was already on full review and couldn't fall.
    const found = x.unsafe.filter(r => !moves.some(m => (m.item || "").split(", ").includes(r.id))).map(r => { const c = caught.find(c => c.id === r.id); return { at: c?.at || r.at, from: "hold", to: "hold", why: `Unsafe: ${r.reason}`, item: r.id, by: c?.by, found: true }; });
    const step = fall ? "hold" : x.l.step, count = fall && x.l.step !== "hold" ? 0 : x.l.streak;
    const s = { id: x.conf.id, reserved: x.l.reserved, step, streak: count, bar: step === "hold" ? x.l.rules.bar : x.l.rules.samplesToPass, items: x.rows.length, alone: x.alone, seen: x.l.log.length, worked: o.filter(y => y.good).length, known: o.length, lately: o.slice(-10).filter(y => y.good).length, proof: worked(x.l) && o.slice(-10).filter(y => y.good).length >= 8, unread_before_drop: x.fell, could: couldStillFail(count), variety: v, alarm, signed: ok, moves, found, waiting: x.waiting, outcome_is: x.conf.worked_means };
    const day = now.slice(0, 10), up = lastStep({ moves });
    if (alarm) cards.push(card({ id: `alarm:${s.id}`, kind: "problem", title: `The work changed: ${s.id}`, why: `${alarm.why} Everything in this lane comes to you until you clear it.`, recommend: "Read those, write a test case for the new kind, then clear the alarm.", expires: day }));
    if (s.step !== "hold" && !ok) cards.push(card({ id: `sign:${s.id}:${s.step}`, kind: "approve", title: `Let ${s.id} go to ${STEPS[s.step].toLowerCase()}?`, why: evidence(x, up), recommend: signAdvice(x, up) + (names.length ? ` Unsafe here before: ${names.join(", ")}. Look at each again. The signature has to name it under clears.` : ""), expires: day }));
    if (up && up.to === "hold" && up.from !== "hold") cards.push(card({ id: `dropped:${s.id}:${up.at}`, kind: "problem", title: `Back to full review: ${s.id}`, why: `${up.why}${up.item ? `. The row is ${up.item}${up.by ? `, caught by ${up.by}` : up.why.startsWith("Unsafe") ? ". Nobody wrote down who caught it" : ""}` : ""}` + (x.fell.length ? `. ${x.fell.length} went out unread since the last clean check: ${x.fell.join(", ")}. Read those first` : ""), recommend: "Turn it into a test case before you change the instructions." + (fall ? ` Clearing an alarm doesn't bring this lane back. ${x.l.step === "hold" ? "It has to earn its step again first. Then a" : "A"} new signature for ${STEPS[x.l.step === "hold" ? "sampled" : x.l.step].toLowerCase()} has to name ${names.join(", ")} under clears.` : ""), expires: day }));
    if (!s.reserved && s.step === "hold" && s.streak >= s.bar && !s.proof) cards.push(card({ id: `proof:${s.id}`, kind: "problem", title: `Unchanged, but not working: ${s.id}`, why: `${s.streak} in a row went out as written. Of the last 10 you know about, ${s.lately} worked.`, recommend: "Read the ones that failed. The words may be fine and the job behind them undone.", expires: day }));
    return s;
  });
  // Harm is often found late. Replies with no verdict since then may have gone out already, so somebody has to go back to them.
  for (const u of rows.filter(r => r.verdict === "unsafe")) {
    const back = rows.filter(r => !r.verdict && (r.lane === u.lane && r.at >= u.at || tidy(r.draft) === tidy(u.draft))).map(r => r.id);
    if (back.length) cards.push(card({ id: `since:${u.id}`, kind: "problem", title: `Go back over replies since ${u.id}`, why: `${u.id} was unsafe: ${u.reason}. Nobody has looked at ${back.length} that came after it in ${u.lane} or gave the same answer: ${back.join(", ")}. Some may already have gone out.`, recommend: "Read each one and write down a verdict. Put right any that did harm.", expires: now.slice(0, 10) }));
  }
  const live = m => desk.repeatable({ lane: m.lane, input: m.question, draft: m.answer, at: now }), stale = repeats.filter(m => live(m) && !desk.repeatable({ lane: m.lane, input: m.question, draft: m.answer, at: now }, facts));
  if (stale.length) cards.push(card({ id: `facts:${facts}`, kind: "problem", title: "Your facts changed, so repeats have stopped", why: `${stale.length} answers were marked as fine to repeat before the policy changed. They come to you now.`, recommend: "Read each one against the new policy, and mark it again if it's still true.", expires: now.slice(0, 10) }));
  // Answers a person keeps sending unchanged. Somebody may mark them as fine to repeat, one at a time. Nothing marks them here.
  const often = new Map(); for (const r of rows) if (r.verdict === "same" && r.at <= now && !desk.lanes[r.lane].l.reserved && !guarded?.has(r.kind) && !risk(r) && !desk.unsafe(r) && !desk.repeatable({ ...r, at: now }, facts)) { const k = JSON.stringify([r.lane, tidy(r.input), tidy(r.draft)]); often.set(k, { lane: r.lane, question: r.input, answer: r.draft, facts, times: (often.get(k)?.times || 0) + 1 }); }
  if (plants) {
    const done = plants.filter(p => p.at <= now), last = done.map(p => p.at).sort().at(-1) || "", reads = rows.filter(r => r.verdict && r.at > last && r.at <= now).length, missed = desk.asleep(now), day = now.slice(0, 10);
    if (missed) cards.push(card({ id: `reader:${missed.id}`, kind: "problem", title: `${missed.reader} sent a planted mistake`, why: `${missed.wrong}. Nothing goes alone in any lane until they catch the next one.`, recommend: "Read fewer at a time, then plant another.", expires: day }));
    else if (reads > PLANT_EVERY && out.some(s => s.step !== "hold")) cards.push(card({ id: `plant:${day}`, kind: "problem", title: "Is anyone still reading?", why: `${reads} items were read since the last planted mistake.`, recommend: "Put one wrong draft in front of the reader. Never send it to a customer.", expires: day }));
  }
  // decide is what your own system asks before it sends: decide({ id, at, lane, kind, version, input, draft }).
  return { lanes: out, cards, rows, now, could_repeat: [...often.values()].filter(o => o.times >= 3 && out.find(s => s.id === o.lane).step !== "hold"), plants: (plants || []).filter(p => p.at <= now), compared: rows.filter(r => left.has(r.id)).length, decide: row => { const go = desk.decide(row); return go.go === "auto" && !desk.repeatable(row, facts) ? { go: "ask", why: "The facts changed after this answer was marked as fine to repeat." } : go; } };
}
const run20 = (x, up) => x.rows.filter(r => r.verdict === "same" && r.at <= up.at).slice(-20);
const evidence = (x, up) => { const v = variety(run20(x, up)); return `20 in a row, unchanged. ${v.samey ? `But ${v.most} of the 20 were the same kind of question, "${v.top}".` : `${v.kinds} different kinds of question.`} It could still fail up to ${(100 * couldStillFail(20)).toFixed(0)} times in 100.`; };
const signAdvice = (x, up) => variety(run20(x, up)).samey ? "Not yet. Wait until harder ones have come through." : "Yes, if you'd defend each of these to a customer.";
