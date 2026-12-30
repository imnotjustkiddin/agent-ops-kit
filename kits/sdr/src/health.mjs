// The alarm. It looks for what didn't happen: a desk that didn't run, a reply nobody answered, a page that will go quiet.
import { card, limitCards } from "./spine.mjs";
import { addDays, day, minutes, weekday } from "./clock.mjs";
import { owed } from "./desk.mjs";
import { door } from "./door.mjs";
import { mailboxes } from "./mailbox.mjs";
import { reminders } from "./meetings.mjs";
import { lookFirst } from "./inbox.mjs";
import { off, questions } from "./never.mjs";
import { whyNot } from "./gate.mjs";

export function openHours(from, to, desk) {
  let n = 0; for (let d = day(from); d <= day(to); d = addDays(d, 1)) { if (["Sat", "Sun"].includes(weekday(d))) continue; const a = Math.max(d === day(from) ? minutes(from.slice(11)) : 0, minutes(desk.open)), b = Math.min(d === day(to) ? minutes(to.slice(11)) : 1440, minutes(desk.close)); n += Math.max(0, b - a); } return n / 60;
}
export async function cards(ctx, { closedLastWeek = 10 } = {}) {
  const { state, desk } = ctx, out = [], soon = addDays(ctx.now, 1), last = [...state.runs].reverse().find(r => r.system === "desk" && r.state !== "failed");
  const quiet = last ? openHours(last.at, ctx.now, desk) : null;
  if (last && quiet > desk.desk_must_run_every_hours) out.push(card({ id: "desk-quiet", kind: "problem", title: "The reply desk hasn't run", why: `Last run ${last.at.replace("T", " ")}, ${quiet.toFixed(1)} open hours ago. It should run every ${desk.desk_must_run_every_hours}.`, recommend: "Run it by hand now, then find out why it stopped.", expires: soon }));
  const wrote = Object.values(state.sends).map(s => s.planned).sort()[0];
  if (!last && wrote && openHours(wrote, ctx.now, desk) > desk.desk_must_run_every_hours) out.push(card({ id: "desk-quiet", kind: "problem", title: "The reply desk has never run", why: `The first message went out ${wrote.replace("T", " ")}, and nobody has looked for replies since.`, recommend: "Run it by hand now, then put it on a schedule.", expires: soon }));
  // "I'll write once in March" is a promise. It comes back on the day it's due and stays for a month, and never for somebody who has said no since, by any road.
  // The inbox and the forms are read first. If they won't open, no card tells anybody to write.
  const isDue = Object.entries(state.answers).some(([id, a]) => state.events[id]?.kind === "later" && a.body && day(ctx.now) >= (a.later_on || addDays(a.at, desk.not_now_wait_days))), shut = isDue && await lookFirst(ctx);
  if (!shut) for (const [id, a] of Object.entries(state.answers)) {
    const e = state.events[id], due = a.later_on || addDays(a.at, desk.not_now_wait_days); if (e?.kind !== "later" || !a.body || day(ctx.now) < due || day(ctx.now) > addDays(due, 30) || off(ctx, state.contacts[e.contact_id]) || whyNot(ctx, { id: e.contact_id })) continue;
    out.push(card({ id: `later-${id}`, kind: "send", title: `${state.contacts[e.contact_id].name} said later. It's later`, why: `They wrote "${e.text}" on ${day(e.received)}, and we said we'd write once, about now.`, recommend: "Write one new note yourself. If nothing comes back, stop.", expires: addDays(due, 30) }));
  }
  for (const q of questions(ctx)) out.push(card({ id: `covers-${q.id}-${q.value}`, kind: "decide", title: "Who does this no cover?", why: `${q.company}. ${q.id}, on ${q.on}: ${q.words} Nothing goes to anybody there until you say.`, recommend: "Only them, the people you name, or everyone there.", expires: soon, reserved: true }));
  if (state.paused) out.push(card({ id: "paused", kind: "problem", title: "The campaign is paused", why: state.paused.reason, recommend: "Find the cause before anyone restarts it.", expires: soon }));
  for (const b of Object.values(mailboxes(ctx))) if (!b.ok) out.push(card({ id: `mailbox-${b.rep}`, kind: "problem", title: `${ctx.repName(b.rep)}'s mailbox is stopped`, why: `${b.why}.`, recommend: "Fix the cause. Don't move the messages to another mailbox.", expires: soon }));
  for (const i of await door(ctx)) if (!i.done) out.push(card({ id: `door-${i.id}`, kind: i.late ? "problem" : i.draft ? "send" : "decide", title: `${i.late ? "Late: " : ""}${i.name} wrote to us first`, why: `They asked: "${i.asked}" ${i.needs}`, draft: i.draft, recommend: `${i.owner} answers by ${i.due.slice(11)} on ${day(i.due)}.`, expires: day(i.due), reserved: i.alarms.length > 0 }));
  for (const r of await reminders(ctx)) out.push(card({ id: `remind-${r.contact_id}`, kind: "send", title: `Remind ${r.name} about the call`, why: `It's at ${r.start.replace("T", " ")}.`, draft: r.draft, recommend: "Read it and send it today.", expires: day(r.start) }));
  for (const o of await owed(ctx)) out.push(card({ id: `reply-${o.id}`, kind: o.late ? "problem" : o.draft && !o.needs ? "send" : "decide", title: `${o.late ? "Late: " : ""}${o.name || o.from} is waiting`, why: `${o.kind}. ${o.needs || o.may.why}`, draft: o.draft, recommend: o.late ? `${desk.late_list_goes_to} sees this first each morning. ${o.goes_to} answers.` : o.draft && !o.needs ? "Read it and send it." : o.alarms.length ? `${o.rep_name || "A person"} answers this personally.` : "Read it and decide.", expires: day(o.due), reserved: o.alarms.length > 0 }));
  for (const rep of ctx.team.reps) {
    const left = Object.values(state.posts).filter(p => p.rep === rep.id && ["draft", "queued"].includes(p.status)).length;
    if (left < 3) out.push(card({ id: `stories-${rep.id}`, kind: "unblock", title: `${rep.name} needs new stories`, why: `${left} posts are left in the queue. Three a week needs three stories.`, recommend: `Ask ${rep.name} what happened at work this week, and what proves it.`, expires: addDays(ctx.now, 5) }));
  }
  return limitCards(out, closedLastWeek);
}
