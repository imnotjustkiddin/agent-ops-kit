// Offers times that are really free, and says "booked" only when the calendar can show the record.
import { InputError } from "./files.mjs";
import { addDays, day, weekday, minutes, hhmm, makeClock } from "./clock.mjs";
import { off, sayOff, unask } from "./never.mjs";
import { byHand } from "./gate.mjs";
import { advance } from "./stages.mjs";
import { person } from "./yes.mjs";

const NAMES = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" };
export const sayTime = t => `${NAMES[weekday(t)]} at ${t.slice(11)}`;
export const sayTimes = ts => ts.length > 1 ? `${ts.slice(0, -1).map(sayTime).join(", ")} or ${sayTime(ts.at(-1))}` : ts.map(sayTime).join("");
const end = (start, m) => `${day(start)}T${hhmm(minutes(start.slice(11)) + m)}`;
const clash = (busy, start, stop) => busy.find(b => b.start < stop && b.end > start);

export async function offerTimes(ctx, repId) {
  const busy = await ask(() => ctx.calendar.list(repId)), { offer_at, offer_days, meeting_minutes: m } = ctx.desk, out = []; let d = day(ctx.now);
  for (let looked = 0; out.length < offer_days && looked < 14; looked++) {
    d = addDays(d, 1); if (!NAMES[weekday(d)]) continue;
    const free = offer_at.map(t => `${d}T${t}`).find(t => !clash(busy, t, end(t, m)));
    if (free) out.push(free);
  }
  if (!out.length) throw new InputError(`${ctx.repName(repId)} has no free time in the next two weeks. Offer nothing until that changes.`);
  return out;
}
const PLAIN = new Set("yes ok okay please thanks thank you great perfect good fine works suits is best for me us at on the that would be it let's do say see then hi and pm am o'clock clock".split(" "));
/** Which offered time did they mean? Only a clear answer counts. A word it doesn't know, such as "London", means a person asks. */
export function pickTime(text, offered) {
  const t = String(text).toLowerCase().replace(/\u2019/g, "'"), days = [...new Set(Object.values(NAMES).map(n => n.toLowerCase()).filter(n => t.includes(n)))];
  const bare = t.replace(/(\d{1,2})[:.]?(\d\d)?\s*(am|pm)?/g, " "), odd = (bare.match(/[a-z']+/g) || []).filter(w => !PLAIN.has(w) && !days.includes(w));
  if (days.length !== 1 || odd.length) return null;
  const times = [...t.matchAll(/(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?/g)]; if (times.length > 1) return null;
  const said = times[0], fits = o => { if (!said) return true; const h = Number(said[1]), m = said[2] || "00", hours = said[3] === "pm" ? [h % 12 + 12] : said[3] === "am" ? [h % 12] : h < 8 && !said[2] ? [h + 12] : [h]; return hours.some(x => o.slice(11) === `${String(x).padStart(2, "0")}:${m}`); };
  const hits = [...new Set(offered)].filter(o => NAMES[weekday(o)].toLowerCase() === days[0] && fits(o));
  return hits.length === 1 ? hits[0] : null;
}
/** Every time we've put in writing to this person, that hasn't passed. */
export const offeredTo = (ctx, id) => [...Object.entries(ctx.state.answers).filter(([k, a]) => ctx.state.events[k]?.contact_id === id && a.offered).flatMap(([, a]) => a.offered), ...(ctx.state.missed[id] || []).flatMap(m => m.offered || [])].filter(t => t > ctx.now);
const ask = async fn => { try { return await fn(); } catch (e) { if (e instanceof InputError) throw e; throw new InputError(`The calendar didn't answer (${e.message}), so nothing is booked. Try again, or ask them to wait.`); } };

export async function book(ctx, { id, start, by, why = "" }) {
  const { state } = ctx, e = state.events[id];
  if (!e) throw new InputError(`There is no reply called ${id}.`);
  const c = state.contacts[e.contact_id], who = person(ctx, by, "is booking", c.rep), offered = offeredTo(ctx, c.id), at = start || pickTime(e.text, offered);
  const no = off(ctx, c); if (no?.how === "ask" && no.about !== "person") throw new InputError(`${sayOff(no)}.`);
  if (no?.how === "no") throw new InputError(`${c.first_name} is on the do-not-contact list, so there's nothing to book.`);
  if (!at) throw new InputError(`I can't tell which time ${c.first_name} means. Ask: "Which of these suits you, in ${ctx.desk.clock_name}: ${sayTimes(offered.length ? offered : await offerTimes(ctx, c.rep))}?" Then pass --time.`);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at) || makeClock(at) <= ctx.now) throw new InputError(`"${at}" has to be a day and a time still to come, such as 2027-01-21T14:00.`);
  if (!offered.includes(at) && state.meetings[c.id]?.start !== at) {
    const hour = minutes(at.slice(11));
    if (!NAMES[weekday(at)] || hour < minutes(ctx.desk.open) || hour + ctx.desk.meeting_minutes > minutes(ctx.desk.close)) throw new InputError(`${at.replace("T", " ")} is outside working hours, and nobody offered it to ${c.first_name}. Offer a time first.`);
    if (!why.trim()) throw new InputError(`Nobody offered ${c.first_name} ${sayTime(at)}. If they asked for it, say how you know: --why "She asked for it on the phone".`);
  }
  const had = state.meetings[c.id];
  if (had?.start === at) return had;
  // Our own half-finished booking is not a clash. A retry has to be able to finish it.
  const key = `${ctx.campaign.id}.${c.id}`, stop = end(at, ctx.desk.meeting_minutes), hit = clash((await ask(() => ctx.calendar.list(c.rep))).filter(b => b.key !== key), at, stop);
  if (hit) throw new InputError(`${sayTime(at)} was taken since you offered it. Free now: ${sayTimes(await offerTimes(ctx, c.rep))}.`);
  const r = await byHand(ctx, { kind: "invite", id: c.id, answering: [id] }, () => ask(() => ctx.calendar.create({ key, rep: c.rep, start: at, end: stop, title: `${ctx.campaign.sender.company} and ${c.company}`, guest: c.email, notes: "" })));
  const seen = await ask(() => ctx.calendar.get(r.id));
  if (!seen || seen.start !== at || seen.guest !== c.email) throw new InputError("The calendar has no matching record, so this isn't booked. Nothing was marked.");
  state.meetings[c.id] = { contact_id: c.id, rep: c.rep, start: at, end: stop, record: r.id, by: who, booked_at: ctx.now, ...(why ? { why } : {}), ...(had ? { moved_from: had.start } : {}) };
  state.answers[id] = { status: "done", by: who, at: ctx.now, booked: r.id }; unask(ctx, id, `${who} read it and booked`, r => r.value.includes("@"));
  advance(ctx, c.id, "Booked", { calendar: r.id });
  await ctx.crm.addActivity(c.email, { key: `meeting.${r.id}`, type: "meeting", at, detail: `Calendar record ${r.id}${had ? `, moved from ${had.start}` : ""}` });
  ctx.save();
  return state.meetings[c.id];
}
