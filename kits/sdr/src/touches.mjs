// The LinkedIn half of the sequence: visit, invite with a short note, one message if they accept.
// The kit decides who, when and what. A person does it by hand on the site, because LinkedIn forbids tools that act for you without its permission.
import path from "node:path";
import { readText } from "./files.mjs";
import { addDays, day, weekday, daysBetween } from "./clock.mjs";
import { off, sayOff } from "./never.mjs";
import { credible } from "./content.mjs";
import { halted } from "./desk.mjs";
import { mayGo, verdict } from "./ladder.mjs";
import { grade, misses } from "./bar.mjs";
import { digest, needCode, person, tooOld } from "./yes.mjs";
import { holdsAll, lookFirst } from "./inbox.mjs";
import { crmProblem } from "./crm.mjs";
import { goesOut } from "./gate.mjs";

export const touchKey = (ctx, id, kind) => `${ctx.campaign.id}.${id}.li-${kind}`;

/** Finds what's due today for each person already written to. Returns a list a rep can work down in ten minutes. */
export async function touches(ctx) {
  const { state, sequence, team, now } = ctx, S = sequence.linkedin, done = [], held = [], stopped = [], waiting = [];
  if (halted(ctx)) return { done, held, stopped, waiting, note: halted(ctx) };
  const shut = await lookFirst(ctx) || halted(ctx) || holdsAll(ctx);
  if (shut) return { done, held, stopped, waiting, note: shut };
  if (!ctx.sending.window.days.includes(weekday(now))) return { done, held, stopped, waiting, note: `No LinkedIn work on ${weekday(now)}` };
  const accepted = await ctx.network.results({ until: now }), used = {};
  for (const t of Object.values(state.touches)) if (t.kind === "invite" && t.done_at && day(t.done_at) === day(now)) used[t.rep] = (used[t.rep] || 0) + 1;

  for (const c of Object.values(state.contacts)) {
    const first = state.sends[`${ctx.campaign.id}.${c.id}.${sequence.steps[0].id}`];
    if (!first || first.status !== "sent") continue;
    const rep = ctx.team.reps.find(r => r.id === c.rep), at = k => state.touches[touchKey(ctx, c.id, k)];
    const say = (list, kind, why) => list.push({ contact_id: c.id, name: c.name, rep: rep.name, kind, why });
    if (!c.linkedin) { say(stopped, "visit", "No profile link on file"); continue; }
    const sup = off(ctx, c);
    if (sup || c.stage !== "ready") { if (!at("message")?.done_at) say(stopped, at("invite")?.done_at ? "message" : "invite", sup ? sayOff(sup) : c.reason); continue; }
    const taken = await crmProblem(ctx, c.email, Object.values(state.drafts).find(d => d.contact_id === c.id)?.account || { domain: c.email.split("@")[1], name: c.company }); if (taken) { say(stopped, "message", taken); continue; }
    if (c.wait_until && day(now) < c.wait_until) { say(waiting, "invite", `Waiting until ${c.wait_until}`); continue; }

    if (!at("visit")) await go("visit", "");
    const sentToday = Object.values(state.sends).some(s => s.contact_id === c.id && day(s.planned) === day(now));
    if (!at("invite")) {
      const due = addDays(first.planned, S.invite.wait_days), gate = credible(ctx, rep.id);
      if (day(now) < due) say(waiting, "invite", `Due ${due}`);
      else if (!gate.ok) say(held, "invite", gate.why);
      else if (sentToday) say(waiting, "invite", "They got an email today");
      else if ((used[rep.id] || 0) >= team.invites_per_day) say(waiting, "invite", `${rep.name} has sent ${team.invites_per_day} today`);
      else if (await go("invite", S.invite.template)) used[rep.id] = (used[rep.id] || 0) + 1;
    } else if (at("invite").done_at && !at("message")) {
      const yes = accepted[c.id]?.accepted, sent = at("invite").done_at;
      if (!yes) say(waiting, "message", daysBetween(sent, now) > team.accept_window_days ? "Not accepted. Email only from here" : "Invite not accepted yet");
      else if (daysBetween(sent, yes) > team.accept_window_days) say(waiting, "message", "Accepted late. A person decides");
      else if (day(now) < addDays(yes, S.message.wait_days)) say(waiting, "message", `Due ${addDays(yes, S.message.wait_days)}`);
      else if (sentToday) say(waiting, "message", "They got an email today");
      else await go("message", S.message.template);
    }

    async function go(kind, template) {
      const key = touchKey(ctx, c.id, kind); let text = "", by = rep.name, read = "";
      if (template) {
        text = readText(path.join(ctx.root, "config", "templates", template)).trim().replace(/\{\{(\w+)\}\}/g, (w, k) => ({ first_name: c.first_name, company: c.company, sender_name: rep.name })[k] ?? w);
        const bad = misses(grade(text, kind, ctx.barFor({ account: {}, values: { first_name: c.first_name, company: c.company, sender_name: rep.name } })));
        if (/\{\{/.test(text)) bad.push("A blank was not filled in");
        if (bad.length) { say(held, kind, bad.join("; ")); return false; }
        const laneId = kind === "invite" ? "invite notes" : "linkedin messages", ok = state.approvals[key], m = mayGo(ctx, laneId, key, true);
        if (ok?.hash !== digest(text) || tooOld(ok.at, now, ctx.campaign.approval_good_for_days)) {
          if (m.go !== "auto") { state.touch_drafts[key] = { key, contact_id: c.id, name: c.name, rep: rep.id, kind, text, hash: digest(text), lane: laneId, why: m.why }; say(waiting, kind, `Needs a yes. ${m.why}`); return false; }
          by = `${m.signed.by}, who signed for this kind`;
        } else { by = ok.by; read = laneId; }
      }
      const past = await goesOut(ctx, { kind: `linkedin ${kind}`, id: c.id, also: () => c.stage === "ready" ? "" : c.reason }, () => ctx.network.task({ key, rep: rep.id, kind, to: c.name, to_email: c.email, profile: c.linkedin, text, day: day(now) }));
      if (past.held) { say(stopped, kind, past.held); return false; }
      const r = past.result; if (read) verdict(ctx, { lane: read, item: key, verdict: "same", contact_id: c.id, sent_at: now });
      state.touches[key] = { contact_id: c.id, rep: rep.id, kind, text, done_at: now, task_id: r.id, approved_by: by };
      delete state.touch_drafts[key];
      await ctx.crm.addActivity(c.email, { key, type: `linkedin ${kind}`, at: now, detail: text || "Looked at their page" });
      done.push({ contact_id: c.id, name: c.name, rep: rep.name, kind, text, by }); return true;
    }
  }
  // Say once that somebody's steps are over, not every morning.
  const fresh = stopped.filter(s => state.touch_stops[s.contact_id] !== s.why);
  for (const s of fresh) state.touch_stops[s.contact_id] = s.why;
  ctx.save();
  return { done, held, stopped: fresh, waiting };
}
export function approveTouches(ctx, { by, code }) {
  const who = person(ctx, by, "is approving");
  const list = Object.values(ctx.state.touch_drafts).filter(d => [ctx.repName(d.rep), ctx.campaign.sender.owner].includes(who) && !off(ctx, ctx.state.contacts[d.contact_id]));
  if (list.length) needCode(ctx, code);
  for (const d of list) ctx.state.approvals[d.key] = { hash: digest(d.text), by: who, at: ctx.now, text: d.text };
  ctx.save(); return list;
}
