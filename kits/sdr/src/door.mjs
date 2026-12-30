// The front door. Someone who writes to us first gets a faster clock, one owner and no cold email.
import { InputError, readCsv, readText } from "./files.mjs";
import { isDate, day, addDays, weekday, minutes, hhmm } from "./clock.mjs";
import { normal, sameNames } from "./suppress.mjs";
import { maybeNo, offWho, sayOff, scope, takeNo, unask } from "./never.mjs";
import { faq } from "./desk.mjs";
import { covers, plainNo } from "./replies.mjs";
import { couldBeStop, judge } from "./reading.mjs";
import { sameName, whoIs } from "./facts.mjs";
import { mayWrite } from "./crm.mjs";
import { person } from "./yes.mjs";
import { safeField } from "./copycheck.mjs";
import { known } from "./voice.mjs";
import { offerTimes, sayTimes } from "./booking.mjs";
import { formSettled, settleForm } from "./keep.mjs";
import { byHand, whyNot } from "./gate.mjs";
import { lookFirst } from "./inbox.mjs";
import path from "node:path";

const COLUMNS = ["id", "received", "name", "email", "company", "industry", "country", "route", "introduced_by", "asked"];
/** Counts open hours only. A form sent at midnight is due an hour after opening. */
export function dueBy(received, desk) {
  let d = day(received), at = Math.max(minutes(received.slice(11)), minutes(desk.open)), left = desk.answer_inbound_within_hours * 60;
  for (;;) {
    const shut = ["Sat", "Sun"].includes(weekday(d)) || at >= minutes(desk.close), room = shut ? 0 : minutes(desk.close) - at;
    if (!shut && left <= room) return `${d}T${hhmm(at + left)}`;
    left -= room; d = addDays(d, 1); at = minutes(desk.open);
  }
}
export const forms = ctx => readCsv(ctx.file("inbound.csv"), COLUMNS);
const judged = (ctx, r) => judge(ctx, { id: r.id, text: r.asked, kind: "reply" });
/** Who on our list could this form be from? The address, the name, the company they typed, or the person your AI named. */
const people = (ctx, r) => Object.values(ctx.state.contacts).filter(c => c.email === normal(r.email) || whoIs(ctx, r.email, r.name)?.ids.includes(c.id) || sameName(r.name, c.name) || sameName(r.company, c.company) || judged(ctx, r).reading?.who === c.id);
/** The person themselves, not a colleague. */
const themselves = (ctx, r) => Object.values(ctx.state.contacts).filter(c => { const w = whoIs(ctx, r.email, r.name); return c.email === normal(r.email) || w?.how !== "company" && w?.ids.includes(c.id) || sameName(r.name, c.name) || sameNames(r.name, c.name) === "yes" && sameName(r.company, c.company) || judged(ctx, r).reading?.who === c.id; });
/** A form that could be asking us to stop, from somebody we can't place. */
export function formNo(ctx) { const r = forms(ctx).find(r => r.received <= ctx.now && !ctx.state.door[r.id] && !formSettled(ctx, r) && !people(ctx, r).length && couldBeStop(ctx, r.asked, judged(ctx, r))); return r && { ...r, kind: judged(ctx, r).kind }; }
/** They wrote to us, so the cold sequence is over, whatever happens next. A different address with the same name counts. */
export function stopThoseWhoWroteFirst(ctx, rows = forms(ctx)) {
  for (const r of rows) {
    if (r.received > ctx.now) continue;
    const j = judged(ctx, r), read = JSON.stringify([j.kind, j.might, j.reading?.print]), ids = themselves(ctx, r).map(c => c.id), m = { id: r.id, from: r.email, name: r.name, company: r.company, text: r.asked, on: r.received, ids, reading: j.reading, why: `Said no on a web form, ${r.id}`, unread: !j.reading && !plainNo(r.asked) }, old = ctx.state.form_read[r.id];
    if (r.asked && old !== read) {
      if (old) unask(ctx, r.id, `Read again as "${j.kind}"`); ctx.state.form_read[r.id] = read;
      if (j.kind === "no") { takeNo(ctx, m); if (Object.values(ctx.state.contacts).some(c => c.email === normal(r.email))) settleForm(ctx, r); } else { if (j.might || j.kind === "unclear") maybeNo(ctx, m); if (j.words === "no" || j.reading?.covers && j.reading.covers !== "me") scope(ctx, m); }
    }
    for (const c of people(ctx, r)) { if (!c.from_reply) Object.assign(c, { stage: "stop", reason: "Wrote to us first", from_reply: true }); }
  }
}
/** What the gate needs to know about a form. They wrote to us, so an older no doesn't stop an answer. Anything since then does. */
const going = (ctx, i, id) => ({ kind: "front door answer", id: id || Object.values(ctx.state.contacts).find(c => c.email === i.email)?.id, to: i.email, name: i.name, company: i.company, answering: [i.id, ...i.also], since: i.received });
export async function door(ctx) {
  const closed = await lookFirst(ctx);
  const { state } = ctx, seen = new Map(), out = [];
  for (const r of forms(ctx)) {
    if (!r.id || !isDate(r.received) || !/T\d\d:\d\d$/.test(r.received)) throw new InputError(`inbound.csv: ${r.id || "a row"} needs an id and a time such as 2027-01-14T10:20.`);
    if (r.received > ctx.now) continue;
    const email = normal(r.email), first = seen.get(email);
    if (first) { first.also.push(r.id); if (r.asked && !first.asked.includes(r.asked)) first.asked += ` ${r.asked}`; continue; }
    const item = { ...r, email, also: [], alarms: [], draft: "", needs: "", offered: [] };
    seen.set(email, item); out.push(item);
  }
  for (const item of out) {
    item.due = dueBy(item.received, ctx.desk);
    const did = state.door[item.id];
    if (did) { Object.assign(item, { done: true, late: did.at > item.due }); continue; }
    item.late = ctx.now > item.due;
    const crm = await ctx.crm.find(item.email), contact = Object.values(state.contacts).find(c => c.email === item.email);
    // One person, one owner. Whoever already knows them keeps them.
    const rep = ctx.team.reps.find(r => r.id === contact?.rep) || ctx.repFor({ industry: item.industry });
    item.owner = crm && !mayWrite(ctx, crm) ? crm.owner : rep.name; const j = item.asked ? judged(ctx, item) : { kind: "", about: [] }; item.alarms = j.about || [];
    const from = item.route === "introduction" && Object.values(state.contacts).find(c => c.name === item.introduced_by);
    const shut = offWho(ctx, { email: item.email, name: item.name, places: [item.company].filter(Boolean) });
    if (shut?.how === "no") item.needs = "They once asked us not to write, and now they've written to us. A person reads this first.";
    else if (j.kind === "no" || j.might) item.needs = `This might be a no. ${item.owner} reads it first.`;
    else if (shut && shut.about !== "person") item.needs = `${sayOff(shut)}.`;
    else if (crm && !mayWrite(ctx, crm)) item.needs = `${crm.owner} is already talking to them, so it goes to ${crm.owner}.`;
    else if (item.route === "introduction" && !from) item.needs = `We can't find ${item.introduced_by || "who introduced them"} in our records. Ask before you use the name.`;
    else if (item.alarms.length) item.needs = `${item.alarms.join(", ")}: always a person. Say it in your own words.${from ? ` Thank ${from.name} too.` : ""}`;
    else if (![item.name, item.company].every(safeField)) item.needs = "The name or company has characters that don't belong in an email.";
    else {
      const said = faq(ctx), told = j.reading?.kind === "question or doubt" && said.find(a => a.id === j.reading.answer), near = told || item.asked && known(item.asked, said), k = near && (told || covers(item.asked, near, ctx.moves)) ? near : null;
      if (item.asked && near && !k) item.needs = `A saved answer, ${near.id}, is close, and it may not cover everything they asked. ${item.owner} answers this one.`;
      else if (item.asked && !k) item.needs = `Nobody has answered this before, and it could be about price, health or the law. ${item.owner} answers it once, and saves the words.`;
      else {
        item.offered = await offerTimes(ctx, rep.id);
        const words = { first_name: item.name.split(" ")[0], opening: `Thanks for writing to us${from ? `, and thanks to ${from.name} for the introduction` : ""}. ${k?.answer || ""}`.trim(), times: `${sayTimes(item.offered)}, ${ctx.desk.clock_name}`, sender_name: rep.name };
        item.draft = readText(path.join(ctx.root, "config/templates/door.txt")).trim().replace(/\{\{(\w+)\}\}/g, (w, n) => words[n] ?? w);
      }
    }
  }
  for (const i of out) { const why = !i.done && i.draft && (closed || whyNot(ctx, going(ctx, i), { unread: false })); if (why) Object.assign(i, { draft: "", needs: `${why.replace(/[.]$/, "")}.` }); }
  ctx.save();
  return out;
}
export async function doorDone(ctx, { id, by, no, whoIsIt }) {
  const who = person(ctx, by, "answered");
  const item = (await door(ctx)).find(i => i.id === id || i.also.includes(id));
  if (!item) throw new InputError(`Nobody called ${id} has written to us yet.`);
  const c = whoIsIt && ctx.state.contacts[whoIsIt]; if (whoIsIt && !c) throw new InputError(`There is no contact called ${whoIsIt}.`);
  if (no) takeNo(ctx, { id: item.id, from: item.email, name: item.name, company: item.company, text: item.asked, on: item.received, why: `${who} read ${item.id} as a no`, ids: c ? [c.id] : themselves(ctx, item).map(c => c.id), reading: judged(ctx, item).reading });
  else if (!item.done) await byHand(ctx, going(ctx, item, c?.id));
  unask(ctx, item.id, `${who} read it`, r => r.value.includes("@"));
  if (c) Object.assign(c, { stage: "stop", reason: no ? "Reply: no" : "Wrote to us first", from_reply: true });
  for (const x of [item.id, ...item.also]) ctx.state.door[x] ??= { by: who, at: ctx.now };
  for (const f of forms(ctx)) if ([item.id, ...item.also].includes(f.id)) settleForm(ctx, f);
  ctx.save();
  return { ...item, late: ctx.state.door[item.id].at > item.due };
}
