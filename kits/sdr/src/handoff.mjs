// A person takes the call. The kit gets them ready and types up what they learned.
import path from "node:path";
import fs from "node:fs";
import { InputError, readJson } from "./files.mjs";
import { byHand, keepCopy } from "./gate.mjs";
import { day } from "./clock.mjs";
import { advance } from "./stages.mjs";
import { grade, misses } from "./bar.mjs";
import { alarms } from "./replies.mjs";
import { unask } from "./never.mjs";
import { person } from "./yes.mjs";

const FACTS = { metrics: "What does it cost them now, in numbers?", buyer: "Who says yes to the money?", decision: "How do they decide things like this?", paperwork: "What paperwork comes before a start date?", pain: "What happened the last time?", champion: "Who inside wants this to happen?" };

export function history(ctx, id) {
  const { state } = ctx, c = state.contacts[id], L = [];
  const add = (at, what, detail, proof) => L.push({ at, what, detail, proof });
  const live = Object.values(state.posts).filter(p => p.rep === c.rep && p.live_at).sort((a, b) => a.live_at.localeCompare(b.live_at)).slice(0, ctx.team.posts_needed_before_invites);
  if (live.length) add(live.at(-1).live_at, `${ctx.repName(c.rep)}'s page is ready`, `${live.length} relevant posts live`, live.at(-1).url);
  for (const [k, s] of Object.entries(state.sends)) if (s.contact_id === id && s.status === "sent") add(s.planned, s.step ? "Follow-up email" : "First email", state.drafts[k]?.subject || "", s.provider_id);
  for (const t of Object.values(state.touches)) if (t.contact_id === id) add(t.done_at, `LinkedIn ${t.kind}`, t.text || "Looked at their page", t.task_id);
  for (const e of Object.values(state.events)) if (e.contact_id === id) add(e.received, `They replied: ${e.kind}`, e.text, e.id);
  for (const [k, a] of Object.entries(state.answers)) if (state.events[k]?.contact_id === id && a.body) add(a.at, `${a.by} answered`, a.body.split("\n").filter(Boolean)[1] || "", a.provider_id);
  const m = state.meetings[id]; if (m) add(m.start, "Call booked for this time", `${m.start.replace("T", " ")}`, m.record);
  for (const g of state.deals[id]?.log || []) if (["Call held", "Plan agreed", "Customer"].includes(g.to)) add(g.at, g.to, "", Object.values(g.proof).join(", "));
  return L.sort((a, b) => a.at.localeCompare(b.at));
}
export function prepCard(ctx, id) {
  const c = ctx.state.contacts[id], m = ctx.state.meetings[id];
  if (!m) throw new InputError(`${id} has no call in the calendar, so there's nothing to prepare for.`);
  const asks = Object.entries(FACTS).filter(([k]) => k !== "champion").map(([, q]) => q);
  return { id, name: c.name, title: c.title, company: c.company, rep: ctx.repName(m.rep), start: m.start, record: m.record, why_now: ctx.state.accounts[c.account_id].signal, source: ctx.state.accounts[c.account_id].signal_source, history: history(ctx, id).filter(h => h.at <= ctx.now), said: Object.values(ctx.state.events).filter(e => e.contact_id === id).map(e => e.text), open_with: `"I've got ${ctx.desk.meeting_minutes} minutes down. I'd like to hear how it works today, and if we're no help I'll say so. Does that suit you?"`, ask: asks, dont: ctx.desk.on_the_call_dont };
}

/** Drafts the recap and the plan from the rep's own call note. What nobody knows is written down as not known. */
export function recap(ctx, id) {
  const file = ctx.file(path.join("calls", `${id}.json`));
  if (!fs.existsSync(file)) throw new InputError(`There's no call note at data/calls/${id}.json. The person who took the call writes it.`);
  const call = readJson(file), c = ctx.state.contacts[id], m = ctx.state.meetings[id];
  if (!m || m.start !== call.held_at) throw new InputError(`The call note for ${id} doesn't match a booked call.`);
  if (day(ctx.now) < day(call.held_at)) throw new InputError("That call hasn't happened yet.");
  const gaps = Object.keys(FACTS).filter(f => !call.facts[f]);
  const body = [`Hi ${c.first_name},`, "", "Here's what I heard. Correct anything I got wrong.", "", `Now: ${call.current}. You said, "${call.their_words[0]}"`, `What you want: ${call.wants}.`, `In the way: ${call.in_the_way}.`, "", "What we agreed to do:", ...call.steps.map(s => `- ${s.by}: ${s.who} (${s.side === "us" ? ctx.campaign.sender.company : c.company}). ${s.what}`), "", `We talk again on ${call.next_meeting}.`, ...(gaps.length ? [`I don't know this yet: ${gaps.join(", ")}. Could you tell me?`] : []), "", call.by].join("\n");
  const results = grade(body, "recap", { ...ctx.barFor({ account: {} }), call }), bad = misses(results);
  const why = [...new Set([...alarms(body, ctx.moves), ...(call.price_discussed ? ["price"] : [])])];
  const out = { id, call, body, bar: results, bad, reserved: why, gaps };
  ctx.state.recaps[id] = { drafted_at: ctx.now, status: "draft", ...out };
  if (!bad.length) advance(ctx, id, "Call held", { call });
  ctx.save();
  return out;
}
export async function sentRecap(ctx, { id, by }) {
  const r = ctx.state.recaps[id];
  if (!r) throw new InputError(`There's no recap for ${id}.`);
  by = person(ctx, by, "read it and sent it", ctx.state.contacts[id].rep);
  if (r.bad.length) throw new InputError(`The recap isn't ready: ${r.bad.join("; ")}`);
  await byHand(ctx, { kind: "recap", id }, () => {
    Object.assign(r, { status: "sent by a person", by, sent_at: ctx.now });
    keepCopy(ctx, `recap.${id}.txt`, `DRY RUN. This message was not sent.\nBy: ${by}\n\n${r.body}\n`);
  });
  ctx.save(); return r;
}
export function agreed(ctx, { id, reply }) {
  const r = ctx.state.recaps[id], e = ctx.state.events[reply];
  if (r?.status !== "sent by a person") throw new InputError(`${id} can't agree to a plan nobody has sent.`);
  if (!e || e.contact_id !== id || e.received < r.sent_at) throw new InputError("The yes has to come from them, after the plan went out.");
  const d = advance(ctx, id, "Plan agreed", { reply, buyer: r.call.facts.buyer, next_meeting: r.call.next_meeting });
  ctx.state.answers[reply] ||= { status: "done", by: r.by, at: ctx.now, closed: "plan agreed" }; unask(ctx, reply, `${r.by} read it`, r => r.value.includes("@"));
  ctx.save(); return d;
}
