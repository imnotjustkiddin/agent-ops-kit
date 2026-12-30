// The reply desk. The kit drafts only when it knows every word of the message. Otherwise a named person writes the answer.
// A reply is owed from the minute it arrives until the answer has gone, not until somebody has seen it.
import fs from "node:fs";
import path from "node:path";
import { InputError, readJson, readJsonLines } from "./files.mjs";
import { addDays, day, weekday, minutes, hhmm } from "./clock.mjs";
import { alarms, covers, plainNo, laterDate, strangeWords, surelyPlain } from "./replies.mjs";
import { judge } from "./reading.mjs";
import { incoming, lookFirst } from "./inbox.mjs";
import { goesOut, whyNot } from "./gate.mjs";
import { keepHeard, settled } from "./keep.mjs";
import { addNo, off, openAsks, sayOff, takeNo, unask } from "./never.mjs";
import { digest, person, seal, team, tooOld } from "./yes.mjs";
import { applyVoice, compare, known, learnRules, TAGS } from "./voice.mjs";
import { grade, misses } from "./bar.mjs";
import { mayGo, verdict } from "./ladder.mjs";
import { offerTimes, sayTimes } from "./booking.mjs";

const work = d => !["Sat", "Sun"].includes(weekday(d));
/** The moment a reply becomes late, counting only the hours the desk is open. */
export function dueAt(received, desk) {
  const open = minutes(desk.open), close = minutes(desk.close); let left = desk.answer_within_hours * 60, d = day(received), t = minutes(received.slice(11));
  for (;;) {
    if (work(d) && t < close) { const from = Math.max(t, open), can = close - from; if (left <= can) return `${d}T${hhmm(from + left)}`; left -= can; }
    d = addDays(d, 1); t = 0;
  }
}
export { alarms };
export const edits = ctx => [...readJsonLines(ctx.file("edits.jsonl")), ...ctx.state.edits];
/** Saved answers a person on the team stood behind. One that was changed since, or is too old, isn't used. */
export const faq = ctx => [...readJson(ctx.file("answers.json")), ...ctx.state.faq].filter(a => team(ctx).includes(a.by) && a.seal === seal(a) && !tooOld(a.on, ctx.now, ctx.desk.saved_words_good_for_days));

/** The free check. It counts new replies and costs nothing, so it can run every few minutes. */
export async function anythingNew(ctx) { return (await incoming(ctx)).filter(e => !ctx.state.events[e.id] && !ctx.state.unmatched[e.id]).map(e => e.id); }

/** Every reply that still needs an answer, with a draft and the thinking beside it. */
export async function owed(ctx) {
  const { state, moves } = ctx, rules = learnRules(edits(ctx)).rules, out = [];
  for (const e of [...Object.values(state.events), ...Object.values(state.unmatched)].sort((a, b) => a.received.localeCompare(b.received))) {
    const a = state.answers[e.id];
    if (!e.person || a?.status === "done" || ["no", "bounce", "auto-reply", "complaint"].includes(e.kind) && !(e.kind === "no" && !e.contact_id && !e.maybe)) continue; // Handled already. Nobody writes back.
    if (!a && !e.contact_id && !e.maybe && settled(ctx, e)) continue; // Closed in an earlier campaign, or in another results folder.
    const c = e.contact_id ? state.contacts[e.contact_id] : null, rep = c && ctx.team.reps.find(r => r.id === c.rep), j = judge(ctx, { ...e, kind: "reply" }), r = j.reading, why = j.about || [], m = moves.kinds[e.kind] || moves.kinds.unclear;
    const due = dueAt(e.received, ctx.desk), item = { id: e.id, from: e.email, contact_id: e.contact_id, name: c?.name, company: c?.company, rep: rep?.id, rep_name: rep?.name, kind: e.kind, text: e.text, received: e.received, due, late: ctx.now > due, alarms: why, objective: m.objective, move: m.move, method: m.method, draft: "", from_answer: null, bar: [], voice: [], tries: a?.tries || 0, needs: "" };
    const who = rep?.name || ctx.campaign.sender.owner, odd = c ? strangeWords(e.text, moves, `${c.name} ${c.company} ${rep.name}`) : [], shut = c && off(ctx, c);
    item.goes_to = who;
    if (!c) item.needs = `${e.next || "Doesn't match anyone we wrote to."}${e.holds ? " No cold note goes out until somebody has read this." : ""} ${who} looks.`;
    else if (shut?.how === "no") { item.needs = "They said no. Nobody writes back."; item.closed = true; }
    else if (why.includes("tries to give orders")) item.needs = "The message tells the kit what to do. It's treated as text. A person reads it.";
    else if (e.might_be_no) item.needs = `This might be a no. ${who} reads it. If it is one, say so, and they go on the do-not-contact list.`;
    else if (shut && shut.about !== "person") item.needs = `${sayOff(shut)}.`;
    else if (whyNot(ctx, { id: c.id, answering: [e.id] }, { unread: false })) item.needs = `${whyNot(ctx, { id: c.id, answering: [e.id] }, { unread: false })}.`;
    else if (e.kind === "picked a time") item.needs = `Book it: node run.mjs book ${e.id} --by "${rep.name}"`;
    else if (why.length) item.needs = `${why.join(", ")}: always a person. ${who} answers this one in their own words.`;
    else if (m.text) {
      let answer = "";
      if (e.kind === "question or doubt") { const said = faq(ctx), told = said.find(a => a.id === r?.answer), k = told || known(e.text, said); if (k && (told || covers(e.text, k, moves))) { answer = k.answer; item.used = k; item.from_answer = `${k.id}, answered by ${k.by} on ${k.on}`; } else if (k) item.needs = `Saved answer ${k.id} is close: "${k.answer}" It may not cover everything they asked, so ${who} answers this one.`; else item.needs = `Nobody has answered this before, and it could be about price, health or the law. ${who} answers it once: node run.mjs teach`; }
      else if (odd.length && !r) item.needs = `The kit doesn't know ${odd.slice(0, 4).map(w => `"${w}"`).join(", ")}, so it can't tell what this is about. ${who} answers this one.`;
      const later = e.kind === "later" ? r?.when || laterDate(e.text, e.received) : null;
      if (later === undefined) item.needs = `They didn't give a date the kit can read. ${who} answers, and picks one.`;
      item.later_on = later || addDays(ctx.now, ctx.desk.not_now_wait_days);
      const times = !item.needs && e.kind === "wants to talk" ? await offerTimes(ctx, rep.id) : [], asked = times.length && (e.text.match(/\b(mon|tues|wednes|thurs|fri)day\b/gi) || []).filter(d => !sayTimes(times).toLowerCase().includes(d.toLowerCase()));
      if (asked?.length) item.needs = `They named ${asked[0]}, and the draft would offer other days. ${who} answers this one.`;
      if (!item.needs) {
        const text = m.text.replace(/\{\{(\w+)\}\}/g, (w, k) => ({ first_name: c.first_name, company: c.company, sender_name: rep.name, answer, times: times.length ? `${sayTimes(times)}, ${ctx.desk.clock_name}` : "", later: monthOf(item.later_on) })[k] ?? w);
        const v = applyVoice(text, rep.id, rules);
        Object.assign(item, { draft: v.text, voice: v.used.map(r => `"${r.from}" became "${r.to}": ${r.why}`), offered: times, bar: grade(v.text, "reply", ctx.barFor({ account: {} })) });
        const bad = misses(item.bar); if (bad.length) item.needs = bad.join("; ");
      }
    } else item.needs = m.move;
    item.read = r ? `Your AI read this as "${e.kind}".${odd.length ? ` The word lists don't know ${odd.slice(0, 4).map(w => `"${w}"`).join(", ")}, so read it yourself.` : ""}` : "";
    if (item.draft && e.kind === "later" && !r?.when && laterDate(e.text, e.received) === null) item.read += ` They gave no date, so ${monthOf(item.later_on)} is your own setting, ${ctx.desk.not_now_wait_days} days on. Change it if you know better.`;
    item.lane = why[0] || "email replies";
    item.may = item.draft && !item.needs ? mayGo(ctx, item.lane, `answer.${e.id}`, !item.used && e.kind === "wants to talk" && surelyPlain(e.text, moves)) : { go: "ask", why: why.length ? `${why[0]} always goes to a person.` : item.needs };
    if (!item.closed) out.push(item);
  }
  return out;
}
const monthOf = d => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(d.slice(5, 7)) - 1];

/**
 * Sends one answer and writes down what the person did with the draft.
 * text: their version, if they changed it. verdictIs: "skipped", "unsafe" or "no" when nothing should go. seen: the draft they were shown.
 */
export async function answer(ctx, { id, by, text, tags = [], why = "", verdictIs, auto = false, seen, whoIsIt }) {
  const { state } = ctx, shut = await lookFirst(ctx), item = (await owed(ctx)).find(o => o.id === id);
  if (!auto) by = person(ctx, by, "is answering", item?.rep);
  if (shut) throw new InputError(shut);
  // The message is from an older campaign, or another results folder, and it still holds them. A person says what it was.
  const left = !item && ["no", "skipped"].includes(verdictIs) ? openAsks(ctx).filter(r => r.name === id && r.value.includes("@")) : [];
  if (left.length) { if (verdictIs === "no") for (const r of left) addNo(ctx, r.value, `${by} read ${id} as a no`, ctx.now, { company: r.company }); unask(ctx, id, `${by} read it`, r => r.value.includes("@")); ctx.save(); return { item: { id, lane: "email replies" }, verdict: verdictIs }; }
  if (!item) throw new InputError(state.answers[id]?.status === "done" ? `${id} was already answered.` : `Nothing is owed for ${id}.`);
  for (const t of tags) if (!TAGS.includes(t)) throw new InputError(`"${t}" isn't a reason I know. Use ${TAGS.join(", ")}.`);
  const key = `${ctx.campaign.id}.answer.${id}`, laneId = item.lane, note = v => verdict(ctx, { lane: laneId, item: `answer.${id}`, verdict: v, contact_id: item.contact_id, sent_at: v === "same" || v === "edited" ? ctx.now : undefined, why });
  // Skipping a message that had no draft says nothing about the drafts, so it doesn't touch the count.
  if (whoIsIt && !state.contacts[whoIsIt]) throw new InputError(`There is no contact called ${whoIsIt}.`);
  const e = state.events[id] || state.unmatched[id];
  if (verdictIs === "no") {
    const mates = whoIsIt || e.how === "company" ? [] : e.maybe || [], ids = [...new Set([item.contact_id, whoIsIt, ...mates].filter(Boolean))];
    takeNo(ctx, { id, from: item.from, name: e.from_name, text: item.text, on: e.received, why: `${by} read ${id} as a no`, ids, reading: judge(ctx, { ...e, kind: "reply" }).reading });
    for (const i of ids) Object.assign(state.contacts[i], { stage: "replied", reason: "Reply: no", from_reply: true });
  }
  else if (whoIsIt && !item.contact_id) Object.assign(state.contacts[whoIsIt], { stage: "replied", reason: "Wrote from another address", from_reply: true });
  if (verdictIs) unask(ctx, id, `${by} read it`, r => r.value.includes("@"));
  if (verdictIs) { if (item.draft || verdictIs === "unsafe") note(verdictIs); state.answers[id] = { status: "done", closed: verdictIs, by, at: ctx.now }; ctx.save(); return { item, verdict: verdictIs }; }
  if (!item.contact_id) throw new InputError(`${id} doesn't match anyone in the campaign. Answer it from your own mailbox, then: node run.mjs answer ${id} --skip --by "${by}".`);
  if (seen !== undefined && !text && item.draft && seen !== digest(item.draft)) throw new InputError(`The draft for ${id} isn't the one on the desk page you read. Open the desk again, then answer.`);
  const body = text?.trim() || item.draft;
  if (!body) throw new InputError(`${id} has no draft. ${item.needs} Write one with --text FILE.`);
  if (auto && (item.may.go !== "auto" || text)) throw new InputError(`${id} can't go without a person. ${item.may.why}`);
  if (halted(ctx)) throw new InputError(halted(ctx));
  const shutTo = off(ctx, state.contacts[item.contact_id]); if (shutTo && shutTo.about !== "person") throw new InputError(`${sayOff(shutTo)}.`);
  const gift = /\battached\b/i.test(body) ? ctx.offer.file : ""; // Never say it's attached when nothing is.
  // From here the answer is owed until the sender says it has it.
  const sender = await ctx.getReplySender(), old = state.answers[id];
  let sent = null;
  if (old?.status === "started") { const r = await sender.lookup(key); if (r.status === "sent") sent = r; else if (r.status !== "not sent") throw new InputError(`Nobody can say whether the answer to ${id} went out. Look in the mailbox before you try again.`); }
  if (!sent) {
    const rep = ctx.team.reps.find(r => r.id === item.rep);
    let past;
    try { past = await goesOut(ctx, { kind: "answer", id: item.contact_id, to: item.from, answering: [id] }, () => { state.answers[id] = { status: "started", tries: (old?.tries || 0) + 1, by, at: ctx.now }; ctx.save(); return sender.send({ key, campaign: ctx.campaign.id, from: rep.from, to: item.from, subject: `Re: ${firstSubject(ctx, item.contact_id)}`, body, planned: ctx.now, ...(gift ? { attached: gift } : {}) }); }); }
    catch (e) { if (e instanceof InputError) throw e; return { item, failed: e.message, still_owed: true }; }
    if (past.held) { if (auto) return { item, held: past.held, still_owed: true }; throw new InputError(`${past.held.replace(/[.]$/, "")}. ${id} is still owed.`); }
    sent = past.result;
  }
  state.answers[id] = { ...state.answers[id], status: "done", at: ctx.now, by, body, offered: (item.offered || []).filter(t => body.includes(sayTimes([t]))), ...(item.kind === "later" ? { later_on: item.later_on } : {}), ...(gift ? { attached: gift } : {}), provider_id: sent.provider_id, late: ctx.now > item.due };
  unask(ctx, id, `${by} read it and answered`, r => r.value.includes("@"));
  const d = item.draft ? compare(item.draft, body) : { kind: "written by a person", exact: false, share: 0, changes: [] };
  // The ladder is stricter than the voice check: one changed word is an edit.
  if (!auto) { if (item.draft) note(d.exact ? "same" : "edited"); if (item.draft && !d.exact) state.edits.push({ id: `answer.${id}`, rep: item.rep, at: ctx.now, draft: item.draft, sent: body, tags, why }); }
  ctx.save();
  await ctx.crm.addActivity(item.from, { key: `answer.${id}`, type: "answer", at: ctx.now, detail: body.split("\n").find(l => l && !/^(Hi|Hello)/.test(l)) || "" });
  return { item, verdict: item.draft ? d.exact ? "same" : "edited" : "written by a person", diff: d };
}
const firstSubject = (ctx, id) => Object.values(ctx.state.drafts).find(d => d.contact_id === id && d.step === 0)?.subject || "Your note";

/** Any file or folder with the word stop in its name, anywhere in the kit. Word adds .txt or .docx by itself, and a brake can't depend on that. */
const stopFile = ctx => fs.readdirSync(ctx.root, { recursive: true }).map(String).find(f => /(^|[^a-z])stop([^a-z]|$)/i.test(path.basename(f)));
/** The two brakes. Emails, answers and LinkedIn steps all stop for either one. */
export const halted = ctx => stopFile(ctx) ? `A file called ${stopFile(ctx)} is in the kit folder. Delete it to continue.` : ctx.state.paused ? `Campaign is paused: ${ctx.state.paused.reason}` : null;

/** Sends only what a lane has earned. Everything else stays on the desk. */
export async function answerEarned(ctx) {
  const done = []; if (halted(ctx)) return done;
  for (const o of await owed(ctx)) if (o.may.go === "auto") done.push(await answer(ctx, { id: o.id, by: `${o.may.signed.by}, who signed for this kind`, auto: true }));
  return done;
}
/** What somebody said somewhere the inbox can't see. From here on it's a reply like any other. */
export function heard(ctx, { id, words, by }) {
  const who = person(ctx, by, "heard it"), c = ctx.state.contacts[id];
  if (!c?.email) throw new InputError(`There is no contact called ${id} with an address.`); if (!String(words || "").trim()) throw new InputError('Write down what they said: --words "...".');
  // It holds them in every results folder from this second. A plain no goes straight on the list.
  const e = keepHeard(ctx, { from: c.email, name: c.name, received: ctx.now, kind: "reply", text: words.trim(), heard_by: who });
  if (plainNo(e.text)) takeNo(ctx, { id: e.id, from: e.from, name: e.name, text: e.text, on: e.received, why: "Said no", ids: [id] });
  ctx.save(); return e;
}
export function teach(ctx, { asks, keys, answer: text, by }) {
  if (!by || !asks || !text || !keys?.length || keys.length < 2) throw new InputError('Teach needs --ask, --answer, --by and at least two --keys, such as --keys "van,park".');
  if (alarms(`${asks} ${text}`, ctx.moves).length) throw new InputError(`That's about ${alarms(`${asks} ${text}`, ctx.moves)[0]}. A person answers those every time, so it isn't saved.`);
  const who = person(ctx, by, "stands behind this answer"), row = { id: `Q${readJson(ctx.file("answers.json")).length + ctx.state.faq.length + 1}`, asks, keys: keys.map(k => k.toLowerCase()), answer: text, by: who, on: day(ctx.now) };
  row.seal = seal(row);
  ctx.state.faq.push(row); ctx.save(); return row;
}
