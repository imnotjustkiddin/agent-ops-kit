// Twenty in a row, one lane at a time. A count never lets anything go by itself. A named person has to sign for that kind, after twenty of their own.
// The counting itself lives in spine.mjs. This file feeds it what people did and what happened next.
import fs from "node:fs";
import path from "node:path";
import { InputError, readJsonLines } from "./files.mjs";
import { digest, person, tooOld } from "./yes.mjs";
import { learnRules } from "./voice.mjs";
import { lane, record, outcome, may, worked } from "./spine.mjs";
import { daysBetween } from "./clock.mjs";

/** Builds every lane from the log, oldest first, so a count can always be explained. ours: leave out the made-up rows that come with the kit. */
export function lanes(ctx, { ours = false } = {}) {
  const all = Object.fromEntries([...Object.entries(ctx.desk.lanes).map(([id, rules]) => [id, lane(id, { rules })]), ...ctx.desk.always_a_person.map(id => [id, lane(id, { reserved: true })])]);
  const log = [];
  if (!ours) for (const h of readJsonLines(ctx.file("ladder-history.jsonl"))) { if (h.good !== undefined) log.push({ ...h, type: "outcome" }); log.push({ ...h, type: "verdict" }); }
  for (const v of ctx.state.verdicts) log.push({ ...v, type: "verdict" });
  for (const o of outcomes(ctx)) log.push({ ...o, type: "outcome" });
  for (const x of log) {
    if (!all[x.lane]) continue;
    all[x.lane] = x.type === "verdict" ? record(all[x.lane], { item: x.item, verdict: x.verdict, at: x.at, why: x.why }) : outcome(all[x.lane], { item: x.item, good: x.good });
  }
  return all;
}
export function verdict(ctx, v) { if (!ctx.state.verdicts.some(x => x.item === v.item && x.lane === v.lane)) ctx.state.verdicts.push({ at: ctx.now, why: "", ...v }); }

/** Twenty of your own in a row since the last edit, and proof they worked. Rows typed into a file don't count. */
function earned(ctx, id) { const l = lanes(ctx, { ours: true })[id]; let n = 0; for (const x of [...l.log].reverse()) { if (x.verdict !== "same") break; n++; } return { lane: l, n, ok: !l.reserved && n >= l.rules.bar && worked(l) }; }
/** Everything a message that goes alone is made of: each file in config, the saved answers, the offer and what the kit learned from edits. Change one letter and the signature is gone. */
export function wording(ctx) {
  const dir = path.join(ctx.root, "config"), files = [...fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))).filter(f => fs.statSync(f).isFile()).sort(), ctx.file("answers.json"), path.join(ctx.root, ctx.offer.file)];
  return digest(files.map(f => fs.readFileSync(f, "utf8")), learnRules([...readJsonLines(ctx.file("edits.jsonl")), ...ctx.state.edits]).rules);
}
export const signed = (ctx, id) => { const s = ctx.state.standing[id]; const slip = lanes(ctx, { ours: true })[id].log.filter(x => x.verdict !== "same").at(-1); return s && s.words === wording(ctx) && !tooOld(s.at, ctx.now, ctx.desk.standing_yes_days) && !(slip?.at > s.at) ? s : null; };
export function letGo(ctx, { id, by, off }) {
  if (!lanes(ctx)[id]) throw new InputError(`There's no kind of message called "${id}". They are: ${Object.keys(ctx.desk.lanes).join(", ")}.`);
  const who = person(ctx, by, "is signing for this kind"); if (who !== ctx.campaign.sender.owner) throw new InputError(`Only ${ctx.campaign.sender.owner} can sign for a whole kind of message.`);
  if (off) { delete ctx.state.standing[id]; ctx.save(); return null; }
  if (id === "cold emails") throw new InputError("Cold emails always need a yes to the exact words. No count changes that.");
  const e = earned(ctx, id);
  if (!e.ok) throw new InputError(`"${id}" can't go alone yet. Your own count is ${e.n} of ${e.lane.rules.bar} in a row, and at least ${e.lane.rules.outcomesNeeded} need a known ending. The made-up rows that come with the kit don't count.`);
  ctx.state.standing[id] = { by: who, at: ctx.now, words: wording(ctx) }; ctx.save(); return { ...ctx.state.standing[id], text: ctx.moves.kinds["wants to talk"].text };
}
/** May this one go without a yes? plain: the caller has proved there's nothing in it to misread. */
export function mayGo(ctx, id, item, plain = false) {
  const base = may(lanes(ctx)[id], item);
  const s = signed(ctx, id), e = earned(ctx, id), ask = why => ({ go: "ask", why });
  if (id === "cold emails" && base.go === "auto") return ask("A cold email always needs a yes to its exact words.");
  if (!e.ok || id === "cold emails") return base.go === "ask" ? base : ask(`The count is there, and it leans on the kit's made-up rows. Your own is ${e.n} of ${e.lane.rules.bar}.`);
  if (!s && ctx.state.standing[id] && ctx.state.standing[id].words !== wording(ctx)) return ask(`Something in the wording changed after ${ctx.state.standing[id].by} signed, so ${ctx.campaign.sender.owner} reads it and signs again.`);
  if (!s) return ask(`Earned. A person still reads every one until ${ctx.campaign.sender.owner} signs for this kind.`);
  if (!plain) return ask("Only a short plain yes can go alone. A person reads this one.");
  // Signed for, and still one in five goes to a person, or one in ten later on.
  return { ...may(e.lane.step === "hold" ? { ...e.lane, step: "sampled" } : e.lane, item), signed: s };
}
export { worked };

// Did it work? Good means the person came back wanting to talk. Fourteen quiet days means it didn't.
function outcomes(ctx) {
  const good = ["wants to talk", "question or doubt", "picked a time"], out = [];
  for (const v of ctx.state.verdicts) {
    if (!v.contact_id || !v.sent_at) continue;
    const back = Object.values(ctx.state.events).find(e => e.contact_id === v.contact_id && e.received > v.sent_at && e.kind !== "auto-reply");
    if (back) out.push({ lane: v.lane, item: v.item, good: good.includes(back.kind) });
    else if (ctx.state.meetings[v.contact_id]) out.push({ lane: v.lane, item: v.item, good: true });
    else if (daysBetween(v.sent_at, ctx.now) >= 14) out.push({ lane: v.lane, item: v.item, good: false });
  }
  return out;
}
