// Reads the inbox. Everything that writes to a person reads it first, so a no that landed a minute ago still counts.
import path from "node:path";
import { InputError } from "./files.mjs";
import { addDays } from "./clock.mjs";
import { BOUNCED, normal } from "./suppress.mjs";
import { addNo, maybeNo, openAsks, scope, takeNo, unask } from "./never.mjs";
import { settled } from "./keep.mjs";
import { NEXT, STOPS, NEEDS_PERSON, plainNo } from "./replies.mjs";
import { couldBeStop, judge } from "./reading.mjs";
import { whoIs } from "./facts.mjs";
import { formNo, stopThoseWhoWroteFirst } from "./door.mjs";

/** Every message up to now: the inbox, and what somebody was told out loud. Words from another results folder count until they've been read. */
export async function incoming(ctx) {
  const open = new Set(openAsks(ctx).map(r => r.name)), here = path.relative(ctx.root, ctx.outDir), known = e => ctx.state.events[e.id] || ctx.state.unmatched[e.id];
  return [...await ctx.replies.fetch({ until: ctx.now }), ...ctx.state.heard.filter(e => known(e) || open.has(e.id) || !("folder" in e) || e.folder === here)];
}
export async function replies(ctx) {
  const { state, sending } = ctx, handled = [], said = new Set(state.heard.map(e => e.id));
  let repeated = 0;
  for (const e of await incoming(ctx)) {
    if (!e.id || !e.from || !["reply", "bounce", "complaint", "unsubscribe"].includes(e.kind)) throw new InputError(`Reply ${e.id || "with no id"} needs an id, a from address and a known kind.`);
    const print = JSON.stringify([e.id, e.from, e.kind, e.text]);
    const seen = state.events[e.id] || state.unmatched[e.id];
    if (seen) {
      if (seen.print !== print) throw new InputError(`Reply ${e.id} arrived twice with different contents. Check the inbox before continuing.`);
      // Your AI read it after the kit first saw it. Look again, unless a person has dealt with it. A no stays a no.
      const now = judge(ctx, e);
      if (!now.reading || seen.read === now.reading.print || state.answers[e.id] || ["no", "complaint", "bounce"].includes(seen.kind)) { repeated++; continue; }
      unask(ctx, e.id, `Read again as "${now.kind}"`);
      const c = state.contacts[seen.contact_id]; if (c?.reason === `Reply: ${seen.kind}`) c.reason = `Reply: ${now.kind}`;
      if (now.kind === "auto-reply" && c?.reason === "Reply: auto-reply" && !Object.values(state.events).some(x => x.id !== e.id && x.contact_id === c.id && STOPS(x.kind))) { Object.assign(c, { stage: "ready", reason: "Away, and coming back" }); delete c.from_reply; }
      delete state.events[e.id]; delete state.unmatched[e.id];
    }
    const j = judge(ctx, e), named = j.reading?.who && state.contacts[j.reading.who], email = normal(e.from), kind = j.kind, who = whoIs(ctx, email, e.name) || (named ? { how: "name", ids: [named.id] } : null), sure = who?.how === "address", names = (who?.ids || []).map(id => state.contacts[id].name).join(" and ");
    if (said.has(e.id) && !(j.might || kind === "unclear")) unask(ctx, e.id, `Read again as "${kind}"`);
    // A no counts even when it comes from someone we can't match.
    if (["no", "complaint", "bounce"].includes(kind)) {
      if (kind === "bounce") addNo(ctx, email, BOUNCED, e.received);
      else takeNo(ctx, { id: e.id, kind, from: email, name: e.name, text: e.text, on: e.received, why: kind === "no" ? "Said no" : "Marked us as spam", ids: who?.how !== "company" ? who?.ids : [], reading: j.reading, unread: !j.reading && !plainNo(e.text) });
    } else {
      const m = { id: e.id, from: email, name: e.name, text: e.text, on: e.received, ids: who?.how !== "company" ? who?.ids : [], reading: j.reading };
      // Nobody can say what it means yet. They wait, and so does the next campaign.
      if (j.might || kind === "unclear") maybeNo(ctx, m);
      if (j.words === "no" || j.reading?.covers && j.reading.covers !== "me") scope(ctx, m);
      else if (who?.how === "company" && !j.reading && couldBeStop(ctx, e.text, j)) scope(ctx, { ...m, reading: { covers: "not read yet" } });
    }
    const next = sure ? NEXT[kind] : who?.how === "name" ? `This looks like ${names}, writing from another address. Their messages have stopped. A person checks.` : who ? `Somebody at the same company as ${names}. Those messages have stopped. A person looks.`
      : kind === "no" ? "They said no, and we can't tell who they are. No email goes out until a person finds out." : "Doesn't match anyone we wrote to. A person looks.";
    const known = !who && Object.values(state.contacts).find(c => c.email === email), listed = Boolean(known), quiet = listed && ["no", "bounce"].includes(kind);
    const record = { id: e.id, email, kind, text: String(e.text || ""), ...(j.about?.includes("tries to give orders") ? { alarm_orders: true } : {}), ...(j.might ? { might_be_no: true } : {}), ...(j.reading ? { read: j.reading.print } : {}), ...(!who && !listed && !said.has(e.id) && couldBeStop(ctx, e.text, j) ? { holds: true } : {}), ...(who && !sure ? { maybe: who.ids } : {}), ...(who ? { how: who.how } : {}), ...(e.name ? { from_name: e.name } : {}), received: e.received, next: quiet ? `${NEXT[kind]} We hadn't written to them yet.` : next, person: sure ? NEEDS_PERSON(kind) : !quiet, print };
    if (!sure) {
      state.unmatched[e.id] = record;
      if (known && STOPS(kind) && !known.from_reply) Object.assign(known, { stage: "stop", reason: `Wrote before we did: ${kind}`, from_reply: true });
      if (STOPS(kind) && kind !== "bounce") for (const id of who?.ids || []) { const c = state.contacts[id]; if (!c.from_reply) Object.assign(c, { stage: "replied", reason: who.how === "name" ? `Wrote from another address: ${kind}` : "Somebody else at their company wrote to us", from_reply: true }); }
    } else {
      const id = who.ids[0], c = state.contacts[id];
      state.events[e.id] = { ...record, contact_id: id };
      // "Stopped" beats everything: a later cheerful reply can't undo a no.
      if (STOPS(kind)) { if (!c.from_reply || kind === "no" || kind === "complaint") Object.assign(c, { stage: "replied", reason: `Reply: ${kind}`, from_reply: true }); }
      else c.wait_until = addDays(e.received, sending.auto_reply_wait_days);
    }
    ctx.save();
    if (sure) await ctx.crm.addActivity(email, { key: `event.${e.id}`, type: kind, at: e.received, detail: record.next, task: record.person });
    handled.push(record);
  }
  const out = Object.values(state.sends).filter(s => s.status === "sent").length, ev = [...Object.values(state.events), ...Object.values(state.unmatched)], n = k => ev.filter(e => e.kind === k).length, rule = sending.pause_campaign_if, lifted = state.restarts?.at(-1)?.at || "";
  const spam = ev.filter(e => e.kind === "complaint" && e.received > lifted).length;
  if (!state.paused) {
    if (spam >= rule.complaints) state.paused = { reason: `${spam} spam complaint`, at: ctx.now };
    else if (out >= rule.bounce_rate_after_sends && n("bounce") / out > rule.bounce_rate && ev.some(e => e.kind === "bounce" && e.received > lifted)) state.paused = { reason: `${n("bounce")} of ${out} messages bounced`, at: ctx.now };
  }
  ctx.save();
  return { handled, repeated, paused: state.paused };
}

/** The look before anything goes out. If the inbox won't open, nothing goes, because a no could be waiting in it. */
export async function lookFirst(ctx) {
  try { ctx.now = ctx.clock(); ctx.reread(); await replies(ctx); stopThoseWhoWroteFirst(ctx); return null; }
  catch (e) { if (e instanceof InputError) throw e; return `The inbox didn't answer (${e.message}). Somebody may have said no, so nothing goes out until it does.`; }
}
/** A no, or words nobody has read, from somebody we can't name. It could be anyone on the list, so everybody waits. */
export function holdsAll(ctx) {
  const { state } = ctx, e = Object.values(state.unmatched).find(e => e.holds && !state.answers[e.id] && !settled(ctx, e)), f = !e && formNo(ctx);
  if (!e && !f) return null;
  const [from, id, kind, how] = e ? [e.email, e.id, e.kind, `Then close reply ${e.id}.`] : [f.email, f.id, f.kind, `Then close form ${f.id}.`];
  return kind === "no" ? `Somebody said no from ${from}, and we can't tell who they are. Find out first. ${how}` : `${id} came from ${from}, and we can't tell who they are or whether it's a no. Read it first. ${how}`;
}
