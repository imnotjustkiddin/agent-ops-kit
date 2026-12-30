// The whole desk, one pass at a time. It reads mail, writes drafts and cards, and learns from what people did.
// It can't send, and it can't move money: neither tool is in this file or in anything it loads.
import fs from "node:fs";
import path from "node:path";
import { readCsv } from "./csv.mjs";
import { sortMessage, phraseToPattern, PERSON_FIRST, soon, soonest, PERSON_FOR, writtenBefore } from "./sorter.mjs";
import { safeRow, knownNumbers } from "./private.mjs";
import { draftKey, does, fixedReply, hasReply, alsoAnswer, angryLine, waitLine, onlyHolding } from "./drafts.mjs";
import { readLedger } from "./refunds.mjs";
import { readReadings, readingOf } from "./reading.mjs";
import { readArticles, find, missing, picked, questionsIn, pieces } from "./articles.mjs";
import { writeReply } from "./writer.mjs";
import { checkReply } from "./check.mjs";
import { at, show, stateOf, dueAt, isThanks, maybeThanks, clip, waited } from "./threads.mjs";
import { compare, learn, applyRules } from "./learn.mjs";
import { addGap, addReply, gapState } from "./gaps.mjs";
import { card, result, lane, record, outcome, limitCards, may } from "./spine.mjs";

const need = (v, why) => { if (!v) throw new Error(why); return v; };

export function openDesk({ kit, desk, out }) {
  const own = (f) => { const p = path.join(desk, f); return fs.existsSync(p) ? p : path.join(kit, f); };
  const json = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { throw new Error(`${path.basename(p)} can't be read: ${e.message}. A missing comma or quote mark is the usual cause.`); } };
  const optional = (f, columns) => (fs.existsSync(path.join(desk, f)) ? readCsv(path.join(desk, f), columns) : []);
  const known = knownNumbers(desk), rules = json(own("rules.json")), messages = readCsv(path.join(desk, "messages.csv"), ["id", "received", "thread", "name", "from", "order_id", "subject", "body"]).map((m) => safeRow(m, known, rules));
  const ids = new Set();
  for (const m of messages) { need(m.id, "A message in messages.csv has no id."); if (ids.has(m.id)) throw new Error(`"${m.id}" is used twice in messages.csv. Every message needs its own id.`); ids.add(m.id); at(m.received); m.thread ||= m.id; }
  const people = optional("people.csv", ["at", "who", "item", "what", "text", "reason"]).map((p) => safeRow(p, known));
  for (const p of people) { at(p.at); if (!["sent", "answered", "skipped", "unsafe", "approve", "reject", "done"].includes(p.what)) throw new Error(`people.csv: "${p.what}" isn't something a person can do here. Use sent, answered, skipped, unsafe, approve, reject or done.`); need(p.who, `people.csv: the line for ${p.item} doesn't say who.`); }
  const recorded = fs.existsSync(path.join(desk, "recorded-drafts.json")) ? json(path.join(desk, "recorded-drafts.json")) : {};
  const file = path.join(out, "desk.json");
  const state = fs.existsSync(file) ? json(file) : { seen: [], done: [], threads: {}, book: { watch: [], rules: [] }, notes: [], gaps: [], fixes: [], lanes: {}, alarms: [], runs: { count: 0, empty: 0, last: "", results: [] } };
  const policy = json(own("policy.json")), shortest = Math.min(...Object.values(policy.answer_within).map((x) => (dueAt(0, x) || 0) / 60000));
  if ((policy.check_every_minutes ?? 15) > shortest / 2) throw new Error(`policy.json promises an answer in ${shortest} minutes and only looks every ${policy.check_every_minutes}. Look at least twice as often as your shortest promise.`);
  const sample = policy.company === sampleCompany(kit);   // the made-up shop. Anyone else brings their own replies and articles
  return { kit, desk, sample, out, file, state, messages, people, recorded, policy, rules, help: fs.existsSync(path.join(desk, "help")) ? path.join(desk, "help") : sample ? path.join(kit, "help") : null, refunds: readLedger(desk), readings: readReadings(desk), lines: optional("order-lines.csv", ["order_id", "item", "paid"]), orders: readCsv(path.join(desk, "orders.csv"), ["order_id", "email", "paid", "shipped_on", "delivered_on", "refunded"]) };
}
const sampleCompany = (kit) => JSON.parse(fs.readFileSync(path.join(kit, "policy.json"), "utf8")).company;
export function save(d) { fs.mkdirSync(d.out, { recursive: true }); fs.writeFileSync(`${d.file}.new`, JSON.stringify(d.state, null, 1)); fs.renameSync(`${d.file}.new`, d.file); }

// The course says it and the desk means it: one edit, one no or one customer who comes back, and a kind starts again from nothing.
const again = (l) => ({ ...l, step: "hold", streak: 0 });
const laneOf = (d, kind) => (d.state.lanes[kind] ??= lane(kind, { reserved: d.policy.reserved_kinds.includes(kind) }));
const quiet = (d) => ({ quietDays: d.policy.solved_after_quiet_days ?? 7 });
/** Where it stands. While a promise of ours is open, it's our turn, even if they've gone quiet or said thanks. */
export const threadState = (d, t, now) => { const st = stateOf(t, now, quiet(d)); return t.promised && st.owed === null ? { ...st, state: "waiting on us", how: `We promised: "${t.promised.what}"`, worked: st.worked === false ? false : null } : st; };
const DAY = 86400000, CLAIMS = ["refund", "damaged", "delivery"], CLAIM_DAYS = 90, CLAIMS_OK = 3;
const mail = (x) => String(x || "").trim().toLowerCase();
const within = (d, kind) => d.policy.answer_within[kind] || d.policy.answer_within.everything_else;

// "I'll call you on Tuesday." A promise with a day in it is kept until somebody here writes to them again.
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export function promiseIn(text, when) {
  for (const s of text.split(/\n+|(?<=[.!?])\s+/)) {
    if (!/\b(I'll|I will|we'll|we will|I'm going to|we're going to|you'll (?:have|get|hear)|you will (?:have|get|hear))\b/i.test(s.replace(/[’]/g, "'"))) continue;
    const day = Math.floor(when / DAY) * DAY, low = s.toLowerCase(), end = 18 * 3600000, week = DAYS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(low));
    const on = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.join("|")})|(${MONTHS.join("|")}) (\\d{1,2}))\\b`).exec(low);
    if (on) { const y = new Date(day).getUTCFullYear(), m = MONTHS.indexOf(on[2] || on[3]), n = +(on[1] || on[4]), t = Date.UTC(y, m, n); return { what: s.trim(), due: (t < day ? Date.UTC(y + 1, m, n) : t) + end }; }
    if (/\btomorrow\b/.test(low)) return { what: s.trim(), due: day + DAY + end };
    if (/\b(today|tonight)\b/.test(low)) return { what: s.trim(), due: day + end };
    if (week >= 0) return { what: s.trim(), due: day + (((week - new Date(day).getUTCDay() + 7) % 7) || 7) * DAY + end };
  }
  return null;
}

// What a person owes in this conversation, and by when. Usually it's one thing. When something serious arrives in a conversation
// that was about something else, each has its own clock, and answering one leaves the other standing. Danger never waits on an old clock.
const CARE = [...PERSON_FIRST, "not_sure", ...CLAIMS];   // no reply finishes these. A person says when they're dealt with
const plain = (t) => (PERSON_FIRST.includes(t.kind) ? t.plain || "question" : t.kind);   // what it was about before it turned serious
const usually = (d, t) => within(d, t.unplaced ? "unclear" : plain(t));   // sorted by the order record alone, so it keeps the shorter time
const topicFirst = (k) => (PERSON_FIRST.indexOf(k) + 1) || 9;
/** Whose it is: the person for the most serious message still open. A friendly question sent after a danger never hands it to the front desk. */
function whose(d, t, topic, all, w) {
  const p = d.policy.people;
  if (topic === "safety" || all.some((x) => x.hold)) return p.safety;
  if (PERSON_FIRST.includes(topic)) return p[PERSON_FOR[topic]];
  const names = [w.person, ...t.work.filter((x) => all.some((y) => y.message && y.message === x.message)).map((x) => x.person)];
  return [p.owner, p.manager].find((x) => names.includes(x)) || w.person;
}
function clocks(d, t, now) {
  const { left } = threadState(d, t, now), out = [];
  // While a promise with a day in it is open, that's the clock for what it answered. Serious messages keep theirs.
  const mine = left.filter((p) => !(t.promised && p.replied));
  for (const topic of new Set(mine.map((p) => p.topic || ""))) {
    const all = mine.filter((p) => (p.topic || "") === topic), by = all.map((p) => { const w = soonest([topic ? within(d, topic) : p.hold ? null : usually(d, t), ...(p.also || []).map((k) => within(d, k)), p.hold ? soon(d.policy) : null]); return { due: p.due ?? dueAt(p.since, w), within: w }; }).sort((a, b) => a.due - b.due)[0];
    const newest = all.at(-1), w = t.work.find((x) => x.message === newest.message && !(x.did === "replaced")) || [...t.work].reverse().find((x) => x.message === newest.message) || t.work.at(-1);
    out.push({ kind: topic || plain(t), topic, owed: all[0].at, ...by, w, who: whose(d, t, topic, all, w), all, hold: all.some((p) => p.hold), check: all.every((p) => p.replied) });
  }
  return out;
}
/** Which messages a reply was for: the one it was written down against, and the ones before it on the same card. Never one that came later. */
function coveredBy(d, t, w, when) {
  const mine = t.events.find((e) => e.dir === "in" && e.message === w.message); if (!mine) return [];
  return t.events.filter((e) => e.dir === "in" && (e === mine || (!w.loose && !e.loose && at(e.at) <= at(mine.at) && t.events.indexOf(e) < t.events.indexOf(mine) && (e.topic || "") === (mine.topic || ""))) && at(e.at) <= at(when)).map((e) => e.message);
}

/** One pass. now is a time in milliseconds. Nothing new and nobody late means it stops after the free check. */
export function tick(d, now) {
  const s = d.state, did = [], failed = [];
  s.runs.count++; d.now = now;
  const news = [
    ...d.messages.filter((m) => !s.seen.includes(m.id) && at(m.received) <= now).map((m) => ({ when: at(m.received), m })),
    ...d.people.map((p) => ({ when: at(p.at), p, key: `${p.at}|${p.item}|${p.what}` })).filter((x) => !s.done.includes(x.key) && x.when <= now),
  ].sort((a, b) => a.when - b.when || (a.m ? -1 : 1));
  for (const n of news) {
    if (n.m) { arrive(d, n.m, n.when); s.seen.push(n.m.id); did.push(n.m.id); }
    else { decide(d, n.p, n.when); s.done.push(n.key); did.push(`${n.p.who}: ${n.p.item}`); }
  }
  const rang = alarms(d, now);
  settle(d, now);
  if (!news.length && !rang.length) s.runs.empty++;
  s.runs.last = show(now);
  const r = result({ system: "support desk", at: show(now), did: [...did, ...rang.map((a) => a.what)], needs: cards(d, now).show.map((c) => c.id), failed });
  if (did.length || rang.length) s.runs.results.push({ at: r.at, state: r.state, did: r.did.length, needs: r.needs.length });
  return r;
}

// ---------- A message comes in ----------
function arrive(d, m, now) {
  const s = d.state, today = show(now).slice(0, 10);
  const sorted = sortMessage(m, { rules: d.rules, policy: d.policy, orders: d.orders, lines: d.lines, today, log: d.refunds, reading: readingOf(d.readings, m) });
  // A new email about something we answered this week is the same conversation. Otherwise they'd get the same answer twice.
  if (!s.threads[m.thread]) m.thread = sameOrder(d, m, now, sorted) || (!PERSON_FIRST.includes(sorted.kind) && cameBack(d, m, now, today, sorted.kind)) || m.thread;
  const old = s.threads[m.thread];
  // "Thanks. Please cancel my order" is an order change with good manners, so only a message about nothing else can end a conversation.
  const thanks = !sorted.look.length && isThanks(m.body, m.name, ourNames(d)) && ["feedback", "unclear"].includes(sorted.kind), maybe = !thanks && !sorted.look.length && !sorted.again && ["feedback", "unclear"].includes(sorted.kind) && maybeThanks(m.body);
  const t = old || (s.threads[m.thread] = { id: m.thread, name: m.name, from: m.from, subject: m.subject, kind: sorted.kind, order_id: sorted.order_id, unplaced: sorted.unplaced, notShipped: sorted.where === "not shipped", events: [], work: [] });
  const before = old && threadState(d, t, now);
  // Which clock it's on. In a conversation about something serious, whatever they write next is on that one, unless it's a new serious thing.
  if (old && sorted.look.length && !PERSON_FIRST.includes(sorted.kind) && t.kind === "safety") Object.assign(sorted, { kind: "safety", refund: "hold", refund_up_to: "0.00", refund_why: "A person decides this one first." });
  const serious = PERSON_FIRST.includes(sorted.kind), owing = old ? before.left.filter((p) => p.topic).map((p) => p.topic).sort((a, b) => topicFirst(a) - topicFirst(b)) : [];
  const topic = serious ? sorted.kind : sorted.look.length && old && (owing.length || PERSON_FIRST.includes(t.kind)) ? "not_sure" : owing[0] || (old && PERSON_FIRST.includes(t.kind) ? t.kind : null), loose = !serious && new Set(owing).size > 1;
  t.events.push({ at: m.received, dir: "in", message: m.id, body: m.body, thanks, maybe, topic, also: sorted.also, loose, hold: sorted.look.length > 0, care: Boolean(topic) || sorted.look.length > 0 || CLAIMS.includes(sorted.kind) || CLAIMS.includes(t.kind), shown: show(d.now ?? now) });
  if (sorted.look.length) t.look = sorted.look;
  if (sorted.kind === "safety" || (sorted.look.length && t.kind === "safety")) danger(d, t, now, at(m.received));
  if (old) {
    const rank = topicFirst, was = t.kind, two = new Set([...before.left.map((p) => p.topic || ""), topic || ""]).size > 1;
    if (serious && !PERSON_FIRST.includes(t.kind)) t.plain = t.kind;
    if (rank(sorted.kind) < rank(t.kind)) t.kind = sorted.kind;   // a conversation can get more serious, never less
    else if (t.kind === "spam" && (sorted.kind !== "spam" || sorted.look.length)) t.kind = sorted.kind === "spam" ? "unclear" : sorted.kind;   // spam is a guess, so a real message brings the conversation back
    else if (thanks) return;
    if (serious) return void t.work.push(base(d, m, sorted.kind, sorted, { kindOf: "ack", draft: fixed(d, sorted, m), note: [`New in this conversation, and it's one a person handles.`, was !== sorted.kind && two ? `The ${was.replace("_", " ")} message before it still needs its own answer.` : "", sorted.kind === "safety" ? reportDue(d) : "", oddly(d, sorted).trim(), alsoNote(d, m, sorted)].filter(Boolean).join(" ") }));
    const again = !PERSON_FIRST.includes(t.kind) && threadState(d, t, now).reopened > before.reopened;
    const last = [...t.work].reverse().find((w) => w.from?.length);
    if (again && last) blame(d, t, last, m.received);
    // Nobody has answered yet, so the reply that was waiting is still the one to send. What they've added goes in as a blank.
    const waiting = t.work.at(-1), chased = sorted.again || writtenBefore(m.body), carry = !again && !PERSON_FIRST.includes(t.kind) && waiting?.draft && !waiting.did && !sorted.flags.includes("instructions") && (waiting.kindOf === "ack" || !sorted.look.length);
    if (carry) {
      waiting.did = "replaced";
      const draft = waiting.kindOf === "ack" ? waiting.draft : chased ? (waiting.draft.includes("[ONE LINE THAT SAYS SORRY") ? waiting.draft : waitLine(waiting.draft)) : alsoAnswer(waiting.draft, [m.body.replace(/\s+/g, " ")]);
      return void t.work.push({ ...waiting, message: m.id, at: m.received, did: undefined, draft, loose, ...(sorted.look.length ? { person: sorted.first } : {}), note: `They've written again and nobody has answered yet.${oddly(d, sorted)} ${waiting.note}`.trim() });
    }
    const unsent = t.work.filter((w) => w.kindOf === "ack" && w.draft && !w.did).map((w) => w.message);
    return void t.work.push(base(d, m, t.kind, sorted, { loose, note: again ? `Reopened. Our answer${last?.from?.length ? ` from ${last.from.join(", ")}` : ""} didn't work, so don't send it again.${oddly(d, sorted)}` : `They've replied. ${PERSON_FIRST.includes(t.kind) ? `This is a ${t.kind} conversation, so nothing is drafted.` : maybe ? "It may only be a thank-you. If it is, mark it as done. Nothing is counted against our answer." : "A person carries on from here."}${chased ? " They've had to write again, so say sorry for that first." : ""}${unsent.length ? ` The fixed reply to ${unsent.join(" and ")} hasn't gone out yet.` : ""}${oddly(d, sorted)}` }));
  }
  // Nothing is dropped. Spam waits in one pile until a person has glanced at it, and the pile has a time limit too.
  if (sorted.kind === "spam" && !sorted.look.length) return void t.work.push(base(d, m, "spam", sorted, { note: "It looks like spam. A person glances at it." }));
  if (sorted.kind === "spam") t.kind = "unclear";
  if (sorted.flags.includes("instructions")) return void t.work.push(base(d, m, t.kind, sorted, { note: "This message has instructions aimed at an assistant in it, so nothing was drafted. Answer the honest part, if there is one." + oddly(d, sorted) }));
  // An unclear message may still be answered with one question, because that reply tells them to unplug it first.
  if (sorted.look.length && t.kind !== "unclear" && !PERSON_FIRST.includes(sorted.kind)) return void t.work.push(base(d, m, t.kind, sorted, { note: `Nothing was drafted.${oddly(d, sorted)}${sorted.refund_why ? ` On money: ${sorted.refund_why}` : ""}` }));
  // Words can't place it and no page answers it, and the order record says their parcel is late or hasn't left. Then that's what it's about.
  if (t.kind === "question" && sorted.owed && !pagesFor(d, m, sorted, today).found.length) Object.assign(sorted, sortMessage(m, { rules: d.rules, policy: d.policy, orders: d.orders, lines: d.lines, today, log: d.refunds, reading: { ...readingOf(d.readings, m), word: "late" } })), t.kind = sorted.kind, t.events.at(-1).care = true;
  if (t.kind !== "question") {
    if (sorted.kind === "spam") sorted.kind = "unclear";
    const key = draftKey(sorted), ruled = applyRules(fixed(d, sorted, m), s.book.rules, sorted.kind), angry = sorted.mood === "angry" && !PERSON_FIRST.includes(sorted.kind);
    const more = [sorted.look.length ? oddly(d, sorted).trim() : "", does(key) === "ack" ? "This only says we've got it. A person still has to answer." : "", sorted.refund_why, sorted.kind === "safety" ? reportDue(d) : ""];
    const claims = CLAIMS.includes(sorted.kind) && !t.notShipped ? claimsBy(d, m, now) : [], many = claims.length > CLAIMS_OK;
    if (claims.length > 1) more.push(`${claims.length} claims from this address in ${CLAIM_DAYS} days: ${claims.map((x) => x.kind).join(", ")}.${many ? ` ${d.policy.people.manager} decides, with a photo. Don't mention the count to them.` : ""}`);
    if (sorted.again && !angry) more.push("They've written before and nobody answered. Say sorry for that first.");
    if (angry) more.push("They're angry. Say sorry once, for the exact thing that went wrong, and say what happens next.");
    if (!ruled.draft) more.unshift(`There's no reply of your own for this yet. Write reply-drafts/${key}.md in your folder. The sample shop's words were not used.`);
    // Anything they asked that these fixed words don't cover goes in as a blank, so it can't be missed.
    const other = does(key) === "ack" ? [] : otherAsks(d, m, sorted);
    if (does(key) === "ack") more.push(alsoNote(d, m, sorted));
    const sorry = does(key) === "ack" ? (x) => x : angry ? angryLine : sorted.again ? waitLine : (x) => x;
    return void t.work.push(base(d, m, t.kind, sorted, { kindOf: does(key), draft: alsoAnswer(sorry(ruled.draft), sorted.kind === "unclear" ? [] : other), used: ruled.used, note: more.filter(Boolean).join(" "), ...(many ? { person: d.policy.people.manager } : {}) }));
  }
  t.work.push(answer(d, m, t, sorted, today));
}
/** The people who work here, so "Thank you Iris" is a thank-you. */
const ourNames = (d) => [...Object.values(d.policy.people), ...d.people.map((p) => p.who)].join(" ");
const oddly = (d, sorted) => (sorted.look.length ? ` Held, because ${sorted.look.join(", and ")}. ${sorted.first} reads this within ${sorted.answer_within}.${sorted.first !== sorted.owner && (PERSON_FIRST.includes(sorted.kind) || sorted.refund === "check_who") ? ` Then it goes to ${sorted.owner}${PERSON_FIRST.includes(sorted.kind) ? `, as ${sorted.kind === "account" ? "an" : "a"} ${sorted.kind} message` : ""}.` : ""}` : "");
const reportDue = (d) => `${d.policy.people.owner} checks today whether a safety report is due. Some have to be made within 24 hours.`;
/** What else they asked for. A sentence counts when it's a question, or has a word from another kind's list in it. */
const says = (d, kinds, q) => d.rules.order.some((r) => kinds.includes(r.kind) && r.phrases.some((p) => phraseToPattern(p).test(q.toLowerCase())));
const NEEDS = ["damaged", "refund", "order_change", "delivery", "question"];
const sentences = (body) => body.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(Boolean);
/** Everything they asked for that a fixed reply about this kind doesn't cover. If the reader counted more than the code can find, it says so. */
function otherAsks(d, m, { kind, asks }) {
  const all = pieces(m.body), about = all.some((p) => says(d, [kind], p.text)), first = about ? null : all.find((p) => p.ask);
  const other = all.length < 2 ? [] : all.filter((p) => p !== first && ((p.ask && !says(d, [kind], p.text)) || says(d, NEEDS.filter((k) => k !== kind && !(k === "damaged" && kind === "refund") && !(k === "refund" && ["damaged", "delivery"].includes(kind)) && !(k === "question" && says(d, [kind], p.text))), p.text))).map((p) => p.text.trim());
  if (asks > other.length + 1) other.push(`The first reader counted ${asks} things they asked for. Read the whole message for the rest.`);
  return other;
}
const alsoNote = (d, m, sorted) => { const x = otherAsks(d, m, sorted); return x.length ? `They also asked, and this reply doesn't answer it: ${x.map((q) => `"${q}"`).join(" ")}` : ""; };
// Asking after an order we haven't shipped isn't a claim. That one is on us.
const claimsBy = (d, m, now) => Object.values(d.state.threads).filter((x) => mail(x.from) === mail(m.from) && CLAIMS.includes(x.kind) && !x.notShipped && now - at(x.events[0].at) <= CLAIM_DAYS * DAY);
const AGAIN = /\b(still|any (?:news|update)|(?:not|n't) (?:answered|replied|heard)|no (?:reply|answer|luck|better)|twice|(?:n't|not) (?:\w+ ){0,2}(?:work|help|fix|change)\w*|already (?:asked|wrote|tried|told))\b/i;
/** A new email from the same person about the same order, or one more push about the only thing they're waiting on, is the same conversation. */
function sameOrder(d, m, now, sorted) {
  const theirs = Object.values(d.state.threads).filter((t) => mail(t.from) && mail(t.from) === mail(m.from) && t.kind !== "spam" && threadState(d, t, now).state !== "solved");
  if (sorted.kind === "spam") return null;
  const said = sorted.order_id && !sorted.guessed, serious = PERSON_FIRST.includes(sorted.kind), fits = (t) => !serious || t.kind === sorted.kind;
  const same = theirs.filter((t) => sorted.order_id && t.order_id === sorted.order_id && fits(t)); if (same.length && (said || sorted.kind !== "question" || sorted.again)) return same.at(-1).id;
  return !said && !serious && theirs.length === 1 && sorted.kind === theirs[0].kind && sorted.kind !== "question" ? theirs[0].id : null;
}
/** The conversation this one belongs to: same sender, answered inside a week, from an article that matches again. */
function cameBack(d, m, now, today, kind) {
  // "Any news?" or "it's still there" belongs to whatever we last talked about.
  const recent = Object.values(d.state.threads).filter((t) => mail(t.from) === mail(m.from) && t.kind !== "spam" && now - Math.max(...t.events.map((e) => at(e.at))) <= (d.policy.solved_after_quiet_days ?? 7) * DAY);
  if ((AGAIN.test(m.body.replace(/[’]/g, "'")) || writtenBefore(m.body) || kind === "unclear") && recent.length) return (recent.filter((t) => !m.order_id || t.order_id === m.order_id).at(-1) || recent.at(-1)).id;
  const refs = questionsIn(m.body).map((q) => find(q, readArticles(d.help, today))?.ref).filter(Boolean); if (!refs.length) return null;
  return Object.values(d.state.threads).find((t) => mail(t.from) === mail(m.from) && t.work.some((w) => w.from.some((r) => refs.includes(r))) && t.events.some((e) => e.dir === "out" && e.does === "answer" && now >= at(e.at) && now - at(e.at) <= (d.policy.solved_after_quiet_days ?? 7) * DAY))?.id;
}
// Another company's desk never sends the sample shop's words. No reply of its own means no draft.
const fixed = (d, sorted, m) => { const key = draftKey(sorted), from = hasReply(d.desk, key) ? d.desk : d.sample ? d.kit : null; return from ? fixedReply(from, key, { name: m.name, order_id: sorted.order_id, person: sorted.owner, answer_within: sorted.own_time }) : ""; };
const base = (d, m, kind, sorted, more) => ({ message: m.id, at: m.received, kind, person: sorted.first === "nobody" ? d.policy.people.front_desk : sorted.first, draft: "", from: [], kindOf: "answer", used: [], caught: [], held: false, note: "", refund_up_to: sorted.refund_up_to, order_id: sorted.order_id, refund_why: sorted.refund_why, ...more });

// ---------- A general question: articles only, then a check by something that didn't write it ----------
/** What they asked, and which page answers each part. A page the reader named is always used if it shares a word with the message. */
function pagesFor(d, m, sorted, today) {
  const sections = readArticles(d.help, today), asked = questionsIn(m.body);
  // A page about spare lids matches "Do you sell spare filters?" and doesn't answer it. So the page has to mention what they asked about.
  // The first reader may have picked the page. Otherwise it's a word search, which finds fewer.
  const hits = asked.map((q) => { const pick = picked(q, sections, sorted.pages), hit = pick || (sorted.pages.includes("none") ? null : find(q, sections)), gap = hit ? missing(q, hit) : []; if (pick) return { q, hit: pick, near: "", thin: gap.length ? `${pick.ref} never mentions ${gap.join(" or ")}, so check it answers "${q}"` : "" }; return { q, hit: gap.length ? null : hit, near: gap.length ? `The closest page is ${hit.ref}, and it never mentions ${gap.join(" or ")}. ` : "" }; });
  const named = sorted.pages.map((p) => picked(m.body, sections, [p])).filter((x) => x && !hits.some((h) => h.hit?.ref === x.ref));
  return { sections, asked, hits, found: [...new Map([...hits.filter((h) => h.hit).map((h) => h.hit), ...named].map((s) => [s.ref, s])).values()] };
}
function answer(d, m, t, sorted, today) {
  const { asked, hits, found } = pagesFor(d, m, sorted, today), thin = hits.map((h) => h.thin).filter(Boolean).join(" ");
  const sorry = sorted.mood === "angry" ? angryLine : sorted.again ? waitLine : (x) => x, before = sorted.again || sorted.mood === "angry" ? "They've had to write before, or they're angry. Say sorry for that first." : "";
  // "I also need an invoice" isn't a question. It still needs an answer, so the draft can't leave it out in silence.
  const quiet = sentences(m.body).filter((x) => !asked.some((q) => q.includes(x) || x.includes(q.replace(/\?$/, ""))) && says(d, NEEDS, x));
  const unanswered = [...hits.filter((h) => !h.hit).map((h) => h.q), ...quiet];
  if (sorted.asks > asked.length + quiet.length && !unanswered.length) unanswered.push(`The first reader counted ${sorted.asks} things they asked for. Read the whole message for the rest.`);
  if (sorted.pages.includes("none") && !unanswered.length) unanswered.push(asked.length > 1 ? "The first reader says something here has no page." : m.body);
  // One missing article for each question. "I'd like a replacement" beside an unanswered question is about the same thing.
  const real = unanswered.filter((q) => q.endsWith("?")), missed = real.length ? real : unanswered;
  for (const question of missed) addGap(d.state.gaps, { thread: t.id, message: m.id, question, about: missed.length > 1 || found.length ? question : m.body, at: m.received });
  if (!found.length) return base(d, m, t.kind, sorted, { note: `${hits.map((h) => h.near).join("")}No help article answers this. Write to them yourself. If a second person asks, the desk will suggest an article. ${before}`.trim() });
  for (const f of found.filter((x) => x.overdue)) fix(d, { id: `${f.file}|overdue`, ref: f.ref, what: `Overdue since ${f.review_by}. ${f.owner} has to read it.`, thread: t.id, at: m.received });
  const caught = [], ours = d.state.book.rules.filter((r) => r.state === "on").map((r) => r.to).join(" ") + " Let us know if you have any other questions.";
  // Two tries at most. The second one uses the article's own words.
  for (const recorded of d.recorded[m.id] ? [d.recorded[m.id], null] : [null]) {
    const { draft, used } = applyRules(writeReply({ kit: d.kit, message: { name: m.name, order_id: sorted.order_id }, sections: found, recorded }), d.state.book.rules, t.kind);
    const c = checkReply({ message: m, draft, sections: found, unanswered, ours });
    if (c.ok) return base(d, m, t.kind, sorted, { draft: sorry(draft), used, from: found.map((f) => f.ref), caught, note: [caught.length ? "The check sent the first try back. This one uses the article's own words." : "", thin, before].filter(Boolean).join(" ") });
    caught.push({ draft, why: c.why });
  }
  return base(d, m, t.kind, sorted, { from: found.map((f) => f.ref), caught, held: true, note: `The check held this one, so a person writes it. ${before}`.trim() });
}
// One open note for each problem. Once a person marks it done, the same problem can be raised again.
const fix = (d, f) => { if (!d.state.fixes.some((x) => x.id === f.id && !x.done)) d.state.fixes.push({ ...f, done: "" }); };
const blame = (d, t, w, when) => { for (const ref of w.from) fix(d, { id: `${ref}|again|${t.id}`, ref, what: `The answer didn't work for ${t.name}.`, thread: t.id, at: when }); };

// ---------- A person does something ----------
function decide(d, p, now) {
  const s = d.state, rule = s.book.rules.find((r) => r.id === p.item);
  if (rule) { if (!["approve", "reject"].includes(p.what)) throw new Error(`${p.item} is a rule. A person can approve or reject it.`); rule.state = p.what === "approve" ? "on" : "off"; rule.by = p.who; rule.on = p.at; return; }
  if (p.what === "done" && p.item === PILE) { for (const x of pile(d)) x.glanced = p.at; return; }
  const about = p.what === "done" && Object.values(s.threads).find((x) => x.work.some((w) => w.message === p.item));
  if (about) { const w = cardFor(about, about.work.find((x) => x.message === p.item), p); w.did ||= "dealt with"; if (p.text) addReply(s.gaps, about.id, p.text); return out(d, about, p, lastDid(about) === "ask" ? "ask" : "answer", p.text || "Marked as dealt with.", w, { done: true }); }
  if (p.what === "done") {
    const open = s.fixes.filter((x) => !x.done && [x.id, x.ref, x.ref.split(" > ")[0]].includes(p.item));
    need(open.length, `people.csv: ${p.who} marked "${p.item}" done, and no article by that name is on the list to look at.`);
    for (const f of open) f.done = p.at;
    return;
  }
  const t = Object.values(s.threads).find((x) => x.events.some((e) => e.message === p.item));
  if (!t) throw new Error(`people.csv: ${p.who} did something with "${p.item}", and there's no such message or rule yet.`);
  let w = t.work.find((x) => x.message === p.item);
  w = cardFor(t, w, p);
  if (t.kind === "spam") t.kind = "unclear";   // somebody answered it, so it wasn't spam
  if (!w) throw new Error(`${p.item} didn't need anything, so there's nothing for ${p.who} to do with it.`);
  // A handwritten "we've got it" isn't an answer. One with a day in it is a promise, and that has its own clock, except for danger.
  // The shapes in onlyHolding catch the plain ones. Anything else a person wrote is "replied, is this one done?", because code can't tell.
  const theirs = t.events.filter((e) => e.dir === "in").map((e) => e.body).join(" ");
  const holds = (text) => onlyHolding(text, theirs) && (w.kind === "safety" || !promiseIn(text, at(p.at)));
  const asks = (text) => (holds(text) ? "ack" : /\?\s*(\n|$)/.test(text.trim().split("\n").slice(-3).join("\n")) ? "ask" : "answer");
  if ((p.what === "answered" && w.did) || !w.draft) {
    if (["skipped", "unsafe"].includes(p.what)) throw new Error(`${p.item} has no draft to turn down.`);
    need(p.text, `${p.who} answered ${p.item} but the text is empty.`); const what = asks(p.text); out(d, t, p, what, p.text, w, { sure: false });
    w.did = w.did || "written by a person"; if (what !== "ack") addReply(s.gaps, t.id, p.text); return;
  }
  if (w.did) throw new Error(`${p.item} was already ${w.did}. A second go at the same draft doesn't count.`);
  if (["skipped", "unsafe"].includes(p.what)) {
    w.did = p.what; w.reason = p.reason;
    s.lanes[w.kind] = again(record(laneOf(d, w.kind), { item: w.message, verdict: p.what, at: p.at, why: p.reason }));
    // A "no" with no reason could mean anything, so nothing is learned from it.
    s.notes.push({ message: w.message, at: p.at, who: p.who, reason: p.reason, say: p.reason ? "Written down for the weekly read." : "No reason given, so it teaches nothing." });
    if (p.text) out(d, t, p, asks(p.text), p.text, w, { sure: false });
    return;
  }
  if (!["sent", "answered"].includes(p.what)) throw new Error(`${p.item} is a message. "${p.what}" is for rules and articles.`);
  const left = p.text ? null : w.draft.replace("[YOUR NAME]", "").match(/\[[A-Z][^\]]*\]/);
  if (left) throw new Error(`people.csv: ${p.item} was marked sent as written, but the draft still has ${left[0]} in it. Put in the text that really went out.`);
  const text = (p.text || w.draft).replace("[YOUR NAME]", p.who), c = compare(w.draft, text);
  w.did = c.verdict === "same" ? "sent as written" : "edited"; w.sent = text; w.by = p.who; w.learned = [];
  s.lanes[w.kind] = record(laneOf(d, w.kind), { item: w.message, verdict: c.verdict, at: p.at }); if (c.verdict !== "same") s.lanes[w.kind] = again(s.lanes[w.kind]);
  if (c.rewritten) w.learned.push({ from: "", to: "", type: "rewrite", say: "Written again from scratch. It counts as an edit and teaches no wording." });
  else for (const change of c.changes) {
    const l = learn(s.book, { lane: w.kind, thread: t.id, at: p.at, who: p.who, change, reserved: laneOf(d, w.kind).reserved, fromArticle: articleWords(d, w, change.from, p.at) });
    w.learned.push({ ...change, type: l.type, say: l.say });
    if (l.type === "fact") for (const ref of w.from) fix(d, { id: `${ref}|number|${t.id}`, ref, what: `${p.who} changed ${/\d/.test(change.from + change.to) ? "a number" : "the wording"}: "${change.from}" became "${change.to}"`, thread: t.id, at: p.at });
  }
  out(d, t, p, p.what === "answered" || (p.text && holds(text)) ? asks(text) : w.kindOf, text, w, { sure: !c.rewritten });
  // Written down late: if they had already come back by then, the answer didn't work.
  const back = t.events.find((e) => e.dir === "in" && !e.thanks && at(e.at) > at(p.at));
  if (back && w.from.length && w.kindOf === "answer" && !PERSON_FIRST.includes(t.kind)) blame(d, t, w, back.at);
}
/** They wrote again, and the draft moved to the newer message. A reply to the older one is for that card, but only if a run had already
 * shown the newer message when the reply was written. A reply is never taken for an answer to something nobody here had seen. */
function cardFor(t, w, p) {
  while (w?.did === "replaced") {
    const next = t.work[t.work.indexOf(w) + 1], seen = t.events.find((e) => e.message === next.message)?.shown ?? next.at;
    if (at(p.at) > at(seen)) w = next;
    else { delete w.did; if (!next.did) Object.assign(next, AFRESH); }
  }
  return w;
}
const lastDid = (t) => t.events.filter((e) => e.dir === "out" && e.does !== "ack").at(-1)?.does;
/** sure: it was our own draft, sent as it was or with small changes, so the desk knows what it did. done: a person says it's dealt with. */
function out(d, t, p, what, text, w, { sure = true, done = false } = {}) {
  const e = { at: p.at, dir: "out", does: what, who: p.who, body: text, covers: coveredBy(d, t, w, p.at) };
  if (what === "ack") { if (w.did !== "sent as written") e.byHand = true; }
  else {
    const kept = promiseIn(text, at(p.at));
    // Our own words, sent as they were, are known. On a serious message even those only hold the fort.
    const serious = t.events.some((x) => x.dir === "in" && (x.topic || x.hold) && e.covers.includes(x.message));
    Object.assign(e, { sure: done || (sure && !serious), done }); if (kept && !done) { e.sure = false; e.promise = kept.due; }   // a day in it is a promise, and that has its own clock, except for danger
    t.promised = done || t.kind === "safety" ? null : kept;
  }
  t.events.push(e);
}
/** They wrote again before our reply went out, and it only came to light later. So the newer message starts from a clean card. */
const AFRESH = { draft: "", note: "They've replied. They wrote this before our last reply went out, and nobody had seen it. A person carries on from here.", kindOf: "answer" };

// Did the words that were changed come from the article? Then it's about the article, not about how we sound.
const articleWords = (d, w, from, when) => Boolean(from) && readArticles(d.help, when.slice(0, 10)).some((x) => w.from.includes(x.ref) && x.text.includes(from));

// ---------- Alarms, and what the outcome says ----------
function ring(d, now, id, what, level) {
  if (d.state.alarms.some((a) => a.id === id)) return [];
  const a = { id, at: show(now), what, level }; d.state.alarms.push(a); return [a];
}
const danger = (d, t, now, since) => ring(d, now, `${t.id}|safety|${since}`, `Safety: ${t.name}, "${t.subject}". ${d.policy.people.safety} has ${within(d, "safety")}.`, "safety");
function alarms(d, now) {
  const rang = [];
  for (const t of Object.values(d.state.threads)) {
    const st = threadState(d, t, now);
    if (st.owed === null && t.promised && now > t.promised.due) rang.push(...ring(d, now, `${t.id}|promise|${t.promised.due}`, `Promise not kept: ${t.name}, "${t.subject}". We said: "${t.promised.what}"`, "late"));
    if (t.kind === "spam") continue;
    for (const c of clocks(d, t, now)) {
      if (now > c.due) rang.push(...ring(d, now, `${t.id}|late|${c.owed}`, c.check ? `Late: ${t.name}, "${t.subject}". Somebody replied, and nobody has said if it's done. The promise was ${c.within}. It's with ${c.who}.` : `Late: ${t.name}, "${t.subject}". Waiting ${waited(now - c.owed)}. The promise was ${c.within}. It's with ${c.who}.`, "late"));
    }
  }
  const spam = pile(d);
  if (spam.length && now > pileDue(d)) rang.push(...ring(d, now, `${PILE}|${spam[0].id}`, `Nobody has glanced at the spam pile. ${spam.length} in it.`, "late"));
  return rang;
}
// Messages taken for spam that nobody has looked at. One card for the lot, and it stays until a person says done.
const PILE = "spam-pile", unseen = (t) => t.events.find((e) => e.dir === "in" && (!t.glanced || at(e.at) > at(t.glanced))), pile = (d) => Object.values(d.state.threads).filter((t) => t.kind === "spam" && unseen(t));
const pileDue = (d) => dueAt(Math.min(...pile(d).map((t) => at(unseen(t).at))), d.policy.answer_within.spam || d.policy.answer_within.everything_else);
function settle(d, now) {
  for (const t of Object.values(d.state.threads)) {
    const { worked } = threadState(d, t, now); if (worked === null) continue;
    for (const w of t.work) if (w.did === "sent as written" || w.did === "edited") { const l = laneOf(d, w.kind), known = l.outcomes.find((o) => o.item === w.message); if (known?.good !== worked) { const next = outcome(l, { item: w.message, good: worked }); d.state.lanes[w.kind] = worked ? next : again(next); } }
  }
}

// ---------- What a person needs to look at ----------
export function cards(d, now) {
  const s = d.state, today = show(now).slice(0, 10), customers = [], improve = [];
  for (const t of Object.values(s.threads)) {
    const st = threadState(d, t, now); if (t.kind === "spam") continue;
    const lines = (x, events) => events.map((e) => `${e.at} ${e.dir === "in" ? x.name : e.who}: ${clip(e.body)}`);
    const others = Object.values(s.threads).filter((x) => x !== t && x.kind !== "spam" && mail(x.from) === mail(t.from) && threadState(d, x, now).left.length).map((x) => x.id);
    if (st.owed === null && t.promised) customers.push({ said: t.events.filter((e) => e.dir === "in").at(-1).body, about: "", sofar: lines(t, t.events.slice(0, -1).slice(-4)), due: t.promised.due, thread: t.id, late: now > t.promised.due, rank: now > t.promised.due ? 1 : 4, ...card({ id: `card-${t.id}-promise`, kind: now > t.promised.due ? "problem" : "decide", title: `${t.name}: ${t.subject}`.split(/\s+/).slice(0, 10).join(" "), why: `We promised: "${t.promised.what}"`, recommend: "Do it, then write down what you told them.", expires: show(t.promised.due) }) });
    const last = t.events.filter((e) => e.dir === "out").at(-1), wrote = (e) => `${e.who} wrote "${clip(e.body, 120)}"`, hollow = last?.does === "ack" && last.byHand ? `${wrote(last)}. That says we've got it and isn't an answer yet, so the time still runs. If it's dealt with, say so. ` : "";
    for (const c of clocks(d, t, now)) {
    const { w, due, kind, who } = c, kept = who !== w.person && c.all.length > 1 ? ` An earlier message here is still open, so this stays with ${who}.` : "", late = now > due, by = c.all.map((p) => p.by).filter(Boolean).at(-1), newer = by && c.all.filter((p) => !p.by && !p.quiet);
    const ask = c.all[0].quiet ? "It's been quiet since our last reply. Is this one done? If it is, say so. " : by && newer.length ? `${wrote(by)}. That was for an earlier message, and this one came in since. ` : c.check ? `${wrote(by)}. Replied. Is this one done? If it is, say so. ` : by ? `${wrote(by)}. A reply doesn't close a ${CARE.includes(kind) ? kind.replace("_", " ") : "held"} conversation. When it's dealt with, say so. ` : "";
    const missed = w.held ? ` ${w.caught.at(-1)?.why.filter((x) => /They also asked/.test(x)).join(" ") || ""}`.trimEnd() : "";
    const open = w.draft && !w.did, lead = kind === "safety" || late, free = open && !c.hold && may(laneOf(d, w.kind), w.message).go === "auto";
    const said = t.events.find((e) => e.dir === "in" && e.message === w.message)?.body || "";
    // The last few things said, and every message on this card that's still owed something, however far back it was.
    const rest = t.events.filter((e) => e.message !== w.message || e.dir === "out"), sofar = lines(t, rest.filter((e, i) => i >= rest.length - 4 || c.all.some((p) => p.message && p.message === e.message)));
    customers.push({ said, sofar, about: w.order_id ? `Order ${w.order_id}. ${w.refund_why}`.trim() : "", due, thread: t.id, late, rank: kind === "safety" ? 0 : late ? 1 : c.check ? 5 : PERSON_FIRST.includes(kind) || c.hold ? 2 : kind === "unclear" ? 3 : 4, ...card({
      id: `card-${w.message}`, kind: lead ? "problem" : open ? "send" : "decide", title: `${t.name}: ${t.subject}`.split(/\s+/).slice(0, 10).join(" "),
      why: `${ask || hollow}${by && !newer.length ? "" : w.note || `${t.kind.replace("_", " ")}, from ${w.from.join(", ") || "a fixed reply"}`}${kept}${missed}${others.length ? ` They're also waiting on ${others.join(" and ")}.` : ""}`, draft: open ? w.draft : "", expires: show(due), reserved: laneOf(d, t.kind).reserved,
      recommend: open ? (w.kindOf === "ack" ? c.hold && (PERSON_FIRST.includes(w.kind) || kept) ? `${who} reads it before anything is sent.` : `Send the fixed reply, then ${who} answers.` : c.hold ? `${who} reads it before anything is sent.` : +w.refund_up_to ? `Check it and send. Up to $${w.refund_up_to}, with ${w.person}'s approval.` : free ? "This kind has earned spot checks. Send it as it is." : "Read it, fix it if you need to, and send it.") : by && !newer.length ? `${who} says if it's done.` : c.all[0].quiet ? "Say it's done, or write to them." : `${who} writes to them.`,
    }) });
    }
  }
  const spam = pile(d), glance = spam.length ? [{ messages: spam.map((t) => ({ id: t.id, name: t.name, subject: t.subject, body: unseen(t).body })), ...card({ id: PILE, kind: "decide", title: `Glance at ${spam.length} put aside as spam`, why: "The sorter can be wrong. Answer any that are real, and the rest are done.", recommend: "Read the first line of each.", expires: show(pileDue(d)) }) }] : [];
  const week = show(now + 7 * 86400000).slice(0, 10);
  for (const r of s.book.rules.filter((x) => x.state === "proposed")) improve.push(card({ id: r.id, kind: "approve", title: `New wording rule for every ${r.lane.replace("_", " ")}`, why: `Made twice, in ${r.seen.map((x) => x.thread).join(" and ")}.`, draft: `Was: ${r.from || "(nothing)"}\nNow: ${r.to || "(taken out)"}`, recommend: "Turn it on if you'd want this in every reply.", expires: week }));
  const sections = readArticles(d.help, today);
  for (const g of s.gaps.filter((x) => gapState(x, sections) === "write it")) improve.push(card({ id: g.id, kind: "approve", title: "Write a missing help article", why: g.asked.map((a) => `"${a.question}"`).join(" "), draft: g.asked.map((a) => a.reply).filter(Boolean).at(-1) || "", recommend: "Start from what you already told a customer.", expires: week }));
  const files = [...new Set(s.fixes.filter((x) => !x.done).map((x) => x.ref.split(" > ")[0]))];
  for (const file of files) improve.push(card({ id: file, kind: "problem", title: `Look at ${file}`, why: s.fixes.filter((x) => !x.done && x.ref.startsWith(file)).map((x) => x.what).join(" "), recommend: `${sections.find((x) => x.file === file)?.owner || "The owner"} reads it and fixes it, or says it's right.`, expires: week }));
  // Customers are never put in a queue behind a limit. The limit is for the extra work the desk makes up.
  const closed = s.fixes.filter((x) => x.done && now - at(x.done) < 7 * 86400000).length + s.book.rules.filter((r) => r.on && now - at(r.on) < 7 * 86400000).length;
  const l = limitCards(improve, closed);
  return { customers: customers.sort((a, b) => a.rank - b.rank || a.due - b.due), show: [...customers, ...glance, ...l.show], glance, improve: l.show, wait: l.wait };
}

export const earned = (d, kind, item = "next") => may(laneOf(d, kind), item);
export function health(d, now) {
  const last = d.state.runs.last, every = d.policy.check_every_minutes ?? 15;
  if (!last) return { ok: false, say: "The desk has never run." };
  const gone = now - at(last);
  return gone > 2 * every * 60000 ? { ok: false, say: `The desk last ran at ${last}, ${waited(gone)} ago. It should run every ${every} minutes. Nobody is watching the inbox.` } : { ok: true, say: `The desk ran at ${last}.` };
}
export { at, show, waited, dueAt, gapState, within };
