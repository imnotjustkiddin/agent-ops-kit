// A lead moves one stage at a time, and only with proof. Hope is not a stage.
import { InputError } from "./files.mjs";
export const STAGES = ["Found", "Written to", "Replied", "Booked", "Call held", "Plan agreed", "Customer"];
const FACTS = ["metrics", "buyer", "decision", "paperwork", "pain", "champion"];
const PROOF = {
  "Written to": (p, s) => s.sends[p.send]?.status === "sent" || "a message the sender has a copy of",
  "Replied": (p, s) => Boolean(s.events[p.reply]) || "a reply from them",
  "Booked": (p, s) => Boolean(p.calendar) || "a calendar record",
  "Call held": p => p.call?.current && p.call?.in_the_way && FACTS.filter(f => p.call.facts?.[f]).length >= 3 || "a call note with where they are, what's in the way and 3 of 6 buying facts",
  "Plan agreed": (p, s) => p.buyer && p.next_meeting && s.events[p.reply] || "their own yes, a named buyer and a next meeting",
  "Customer": p => /\S{4,}/.test(p.order || "") || "a signed order reference",
};
export function advance(ctx, id, to, proof) {
  const d = ctx.state.deals[id] ||= { stage: "Found", log: [] }, at = STAGES.indexOf(d.stage), want = STAGES.indexOf(to);
  if (want < 0) throw new InputError(`"${to}" isn't a stage. They are: ${STAGES.join(", ")}.`);
  if (want <= at) return d;
  if (want > at + 1) throw new InputError(`${id} is at "${d.stage}". The next stage is "${STAGES[at + 1]}", so it can't jump to "${to}".`);
  const ok = PROOF[to](proof, ctx.state);
  if (ok !== true && typeof ok !== "object") throw new InputError(`${id} stays at "${d.stage}". "${to}" needs ${ok || "proof"}.`);
  d.stage = to; d.log.push({ to, at: ctx.now, proof: Object.fromEntries(Object.entries(proof).map(([k, v]) => [k, typeof v === "string" ? v : "call note"])) });
  return d;
}
/** The first three stages prove themselves from the records. */
export function syncStages(ctx) {
  const { state } = ctx;
  for (const [key, s] of Object.entries(state.sends)) if (s.status === "sent" && s.step === 0) advance(ctx, s.contact_id, "Written to", { send: key });
  for (const e of Object.values(state.events)) if (!["bounce", "auto-reply", "complaint"].includes(e.kind) && state.deals[e.contact_id]?.stage === "Written to") advance(ctx, e.contact_id, "Replied", { reply: e.id });
  ctx.save();
}
