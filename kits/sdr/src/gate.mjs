// The one way out. Every email, answer, LinkedIn step, invite, reminder and recap goes through goesOut, at the moment it goes.
// It reads the inbox, the web forms and the do-not-contact list again first. If somebody has said no, or has written and nobody has read it, nothing goes.
import path from "node:path";
import { InputError, writeSafely } from "./files.mjs";
import { day } from "./clock.mjs";
import { halted } from "./desk.mjs";
import { forms } from "./door.mjs";
import { holdsAll, lookFirst } from "./inbox.mjs";
import { offWho, openAsks, sayOff, whoOf } from "./never.mjs";
import { offLimits, normal, sameNames, workDomain } from "./suppress.mjs";

const inside = new WeakMap(); // Who the gate is open for right now. Closed the rest of the time.
/** Wraps anything that can reach a person. Called from outside the gate, or for somebody else, it refuses. */
export function guard(ctx, adapter, verb) {
  if (!adapter?.[verb]) return adapter;
  return Object.assign(Object.create(Object.getPrototypeOf(adapter)), adapter, { [verb]: async ({ to_email, ...m }) => {
    const open = inside.get(ctx); if (!open || normal(to_email || m.guest || m.to) !== open) throw new InputError("Nothing goes out except through the gate in src/gate.mjs. Nothing was sent.");
    return adapter[verb](m);
  } });
}
const same = (a, b) => Boolean(a && b && normal(a) === normal(b));
/** Is this message from the person, or from anybody at their company? */
function concerns(ctx, who, id, e) {
  const { contacts } = ctx.state, c = contacts[id], from = contacts[e.contact_id], d = workDomain(e.email), homes = [workDomain(who.email), ...who.places].filter(Boolean);
  return same(e.email, who.email) || id && (e.contact_id === id || (e.maybe || []).includes(id)) || Boolean(c && from && c.account_id === from.account_id) || Boolean(d && homes.some(h => same(h, d) || d.endsWith(`.${normal(h)}`))) || homes.some(h => same(h, e.company)) || sameNames(e.from_name || "", who.name || "") === "yes";
}
/** Records that a person has had these messages in front of them. Only a run of the desk or of the front door does that. */
export function deskRead(ctx, ids = [...Object.keys(ctx.state.events), ...Object.keys(ctx.state.unmatched)]) { for (const id of ids) ctx.state.desk_read[id] ??= ctx.now; ctx.save(); }

/**
 * Why nothing may go to this person now, or null. id is a contact, or give email, name and company for somebody who isn't one.
 * answering: the messages this one replies to. Those are being read, so they don't stop it. since: when they wrote to us, if they did so first.
 */
export function whyNot(ctx, { id, to, name, company, answering = [], since }, { unread = true } = {}) {
  const { state } = ctx, c = state.contacts[id], base = c ? whoOf(ctx, c) : { email: to, name, places: [company].filter(Boolean) }, who = { ...base, email: to || base.email };
  // They wrote to us after an old no, so a person may answer that. A no from that day or later still counts.
  const rows = ctx.suppression(), shut = since ? offLimits(rows.filter(r => ["ask", "settled", "cleared"].includes(r.type) || r.added_on >= day(since)), who) : offWho(ctx, who);
  if (shut && shut.about !== "person" && !(since && shut.about === "same")) return sayOff(shut);
  const mine = new Set([normal(who.email), normal(base.email)]), ask = openAsks(ctx).find(r => mine.has(normal(r.value)) && !answering.includes(r.name));
  if (ask) return `${ask.name} might be a no: ${ask.reason} Read that one first`;
  if (!unread) return null;
  const e = [...Object.values(state.events), ...Object.values(state.unmatched)].find(e => e.person && !answering.includes(e.id) && !state.desk_read[e.id] && state.answers[e.id]?.status !== "done" && concerns(ctx, who, id, e));
  if (e) return `${e.id} from ${e.email} came in and nobody has read it on the desk. Run the desk, read it, then decide`;
  const f = forms(ctx).find(f => f.received <= ctx.now && !answering.includes(f.id) && !state.desk_read[f.id] && !state.door[f.id] && concerns(ctx, who, id, { email: normal(f.email), from_name: f.name, company: f.company }));
  return f ? `${f.id} is a web form from ${f.email} that nobody has read. Look at the front door first` : null;
}
/**
 * m: { kind, id, to, name, company, answering, since, also }. also: the caller's own checks, asked again after the inbox has been read.
 * Gives { held } with the reason, and everyone: true when nothing at all may go. Otherwise { result }.
 */
export async function goesOut(ctx, m, go) {
  const all = halted(ctx) || await lookFirst(ctx) || halted(ctx) || holdsAll(ctx); if (all) return { held: all, everyone: true };
  ctx.reread(); // The inbox can take a while to answer. The list on the disk is read last of all.
  const why = whyNot(ctx, m) || await m.also?.(); if (why) return { held: why };
  const to = normal(m.to || ctx.state.contacts[m.id]?.email); if (!to) return { held: "There's no address to check against the do-not-contact list" };
  inside.set(ctx, to); try { return { result: await go() }; } finally { inside.delete(ctx); }
}
/** For the ones a person sends by hand. Throws the reason, so the draft is never handed over and never marked as sent. */
export async function byHand(ctx, m, go = () => true) { const r = await goesOut(ctx, m, go); if (r.held) throw new InputError(`${r.held.replace(/[.]$/, "")}. Don't send it.`); return r.result; }
/** The copy we keep of something a person sent from their own mailbox. */
export function keepCopy(ctx, name, text) {
  if (!inside.get(ctx)) throw new InputError("Nothing goes in the outbox except through the gate in src/gate.mjs.");
  writeSafely(path.join(ctx.outDir, "outbox-replies", name), text);
}
