// Between "booked" and "held". A reminder the working day before, one kind note if the call is missed, and then we stop.
import path from "node:path";
import { InputError, readText } from "./files.mjs";
import { addDays, day, minutes, weekday } from "./clock.mjs";
import { off } from "./never.mjs";
import { byHand, goesOut } from "./gate.mjs";
import { person } from "./yes.mjs";
import { offerTimes, sayTime, sayTimes } from "./booking.mjs";

const fill = (ctx, file, words) => readText(path.join(ctx.root, "config/templates", file)).trim().replace(/\{\{(\w+)\}\}/g, (w, k) => words[k] ?? w);
export function reminderDay(start) { let d = addDays(start, -1); while (["Sat", "Sun"].includes(weekday(d))) d = addDays(d, -1); return d; }
/** Reminders due today, each with its draft. Somebody who has said no, or written since, gets none, and says why. */
export async function reminders(ctx) {
  const due = Object.values(ctx.state.meetings).filter(m => {
    if (m.reminded || m.missed || m.start <= ctx.now || day(ctx.now) !== reminderDay(m.start)) return false;
    // Nobody needs a reminder about something they agreed this morning.
    return !m.booked_at || day(m.booked_at) < day(ctx.now) || minutes(ctx.now.slice(11)) - minutes(m.booked_at.slice(11)) >= 240;
  }), out = [];
  for (const m of due) {
    const c = ctx.state.contacts[m.contact_id], past = await goesOut(ctx, { kind: "reminder", id: c.id }, () => ({ contact_id: c.id, name: c.name, start: m.start, draft: fill(ctx, "reminder.txt", { first_name: c.first_name, time: `${sayTime(m.start)}, ${ctx.desk.clock_name}`, why: ctx.desk.why_the_call, sender_name: ctx.repName(m.rep) }) }));
    if (past.held) (out.held ||= []).push({ contact_id: c.id, name: c.name, why: past.held }); else out.push(past.result);
  }
  return out;
}
export async function reminded(ctx, { id, by }) {
  by = person(ctx, by, "sent it", ctx.state.meetings[id]?.rep);
  const due = await reminders(ctx), shut = due.held?.find(r => r.contact_id === id); if (shut) throw new InputError(`${shut.why.replace(/[.]$/, "")}. Don't send it.`);
  if (!due.some(r => r.contact_id === id)) throw new InputError(`No reminder is due for ${id} today.`);
  await byHand(ctx, { kind: "reminder", id }, () => { ctx.state.meetings[id].reminded = { by, at: ctx.now }; }); ctx.save();
}
export async function missed(ctx, { id, by }) {
  const { state, desk } = ctx, m = state.meetings[id], c = state.contacts[id];
  by = person(ctx, by, "was on the call", m?.rep);
  if (!m) throw new InputError(`${id} has no booked call.`);
  if (m.start > ctx.now) throw new InputError(`That call is ${sayTime(m.start)}. It hasn't happened yet.`);
  if (state.recaps[id]) throw new InputError(`There's a recap for ${c.name}, so the call happened.`);
  const all = state.missed[id] ||= [];
  if (!m.missed) { m.missed = { by, at: ctx.now }; all.push({ start: m.start, by }); }
  const past = await goesOut(ctx, { kind: "missed call note", id }, () => true), no = off(ctx, c);
  if (past.held) { ctx.save(); return { count: all.length, stop: true, draft: "", next: no?.how === "no" ? `${c.name} is on the do-not-contact list. Don't write.` : `Don't write yet. ${past.held.replace(/[.]$/, "")}.` }; }
  const stop = all.length >= desk.stop_after_missed_calls; ctx.save();
  if (stop) return { count: all.length, stop, draft: "", next: `${c.name} has missed ${all.length} calls. Stop here, and don't write again unless they do.` };
  const times = await offerTimes(ctx, m.rep); all.at(-1).offered = times; ctx.save();
  return { count: all.length, stop, next: "Read it, send it once, and wait.", draft: fill(ctx, "missed.txt", { first_name: c.first_name, times: `${sayTimes(times)}, ${ctx.desk.clock_name}`, sender_name: ctx.repName(m.rep) }) };
}
