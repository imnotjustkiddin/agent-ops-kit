// The spine: the four small things every kit in this set shares, so one kit's output can feed another.
//   1. a card    something a person has to decide
//   2. a result  what a run did, skipped and still needs
//   3. a ladder  how a job earns the right to run without you, and how it loses it
//   4. an ask limit  so the system can't bury the person it works for
// Every kit carries the same copy. Nothing here touches a file, a network or a clock.

/** A decision for a person. One recommendation, the full draft in view, and a date after which it is stale. */
export function card({ id, kind, title, why, draft = "", recommend, expires, reserved = false }) {
  const kinds = ["approve", "send", "decide", "unblock", "problem"];
  if (!kinds.includes(kind)) throw Error(`A card's kind must be one of ${kinds.join(", ")}. This one says "${kind}".`);
  for (const [k, v] of Object.entries({ id, title, why, recommend, expires })) if (!v) throw Error(`Card ${id || "(no id)"} has no ${k}.`);
  if (title.split(/\s+/).length > 10) throw Error(`Card ${id}: keep the title to 10 words.`);
  return { id, kind, title, why, draft, recommend, expires, reserved };
}

/** How a run ended. "ok" is only allowed when nothing is still needed. */
export function result({ system, at, did = [], skipped = [], needs = [], failed = [] }) {
  if (!system || !at) throw Error("A result needs a system name and a time.");
  const state = failed.length ? "failed" : !did.length ? "not_run" : skipped.length || needs.length ? "partial" : "ok";
  return { system, at, state, did, skipped, needs, failed };
}

export const LADDER = { bar: 20, sampleEvery: 5, samplesToPass: 20, auditEvery: 10, outcomesNeeded: 10, outcomeFloor: 0.5 };

/** One lane is one kind of work in one place, such as "linkedin replies". Lanes never share a streak. */
export const lane = (id, { reserved = false, rules = {} } = {}) => ({ id, reserved, rules: { ...LADDER, ...rules }, step: "hold", streak: 0, outcomes: [], log: [] });

/**
 * Write down what a person did with one piece of work. Returns a new lane.
 * same     sent exactly as written
 * edited   any change to the words
 * skipped  the person said no
 * unsafe   a wrong fact, a claim you can't support, or a safety or legal problem
 */
export function record(l, { item, verdict, at, why = "" }) {
  const n = structuredClone(l), r = n.rules;
  if (!["same", "edited", "skipped", "unsafe"].includes(verdict)) throw Error(`"${verdict}" is not a verdict. Use same, edited, skipped or unsafe.`);
  if (n.log.some(x => x.item === item)) return n; // the same item can't count twice
  n.log.push({ item, verdict, at, why });
  if (verdict === "unsafe") { n.step = "hold"; n.streak = 0; return n; }
  if (verdict !== "same") { n.streak = 0; if (n.step === "auto") n.step = "sampled"; else if (n.step === "sampled" && n.log.slice(-10).filter(x => x.verdict !== "same").length >= 2) n.step = "hold"; return n; }
  n.streak++;
  if (!n.reserved && n.step === "hold" && n.streak >= r.bar && worked(n)) { n.step = "sampled"; n.streak = 0; }
  else if (!n.reserved && n.step === "sampled" && n.streak >= r.samplesToPass && worked(n)) { n.step = "auto"; n.streak = 0; }
  return n;
}

/** Did it work, not just did it pass? good is true or false once you know. */
export function outcome(l, { item, good }) {
  const n = structuredClone(l); n.outcomes = [...n.outcomes.filter(x => x.item !== item), { item, good }];
  const r = n.rules, last = n.outcomes.slice(-r.outcomesNeeded);
  if (n.step !== "hold" && last.length >= r.outcomesNeeded && share(last) < r.outcomeFloor) { n.step = "hold"; n.streak = 0; }
  return n;
}
const share = xs => xs.filter(x => x.good).length / xs.length;
export function worked(l) { const last = l.outcomes.slice(-l.rules.outcomesNeeded); return last.length >= l.rules.outcomesNeeded && share(last) >= l.rules.outcomeFloor; }

/** May this item go without a person? The same item always gets the same answer. */
export function may(l, item) {
  if (l.reserved) return { go: "ask", why: "This kind of work always goes to a person." };
  if (l.step === "hold") {
    const left = Math.max(0, l.rules.bar - l.streak);
    return { go: "ask", why: left ? `${l.streak} of ${l.rules.bar} in a row. ${left} to go.` : `${l.rules.bar} in a row, but not enough proof yet that they worked.` };
  }
  const every = l.step === "sampled" ? l.rules.sampleEvery : l.rules.auditEvery;
  return pick(item) % every === 0 ? { go: "ask", why: `One in ${every} still goes to a person.` } : { go: "auto", why: `Earned: ${l.step === "sampled" ? "sampled" : "on its own, with checks"}.` };
}
const pick = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

/** No system may open more cards in a week than you closed the week before, plus five. Problems always get through. */
export function limitCards(cards, closedLastWeek, spare = 5) {
  const max = closedLastWeek + spare, first = cards.filter(c => c.kind === "problem"), rest = cards.filter(c => c.kind !== "problem");
  return { show: [...first, ...rest.slice(0, Math.max(0, max - first.length))], wait: rest.slice(Math.max(0, max - first.length)) };
}
