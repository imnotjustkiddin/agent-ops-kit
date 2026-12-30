// Whose yes counts, for which exact words, and for how long. Every place that asks a person for a yes comes through here.
import { createHash } from "node:crypto";
import { InputError, readJson, writeSafely } from "./files.mjs";
import path from "node:path";
import { day, daysBetween, isDate } from "./clock.mjs";

export const digest = (...x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
export const team = ctx => [ctx.campaign.sender.owner, ...ctx.team.reps.map(r => r.name), ...(ctx.team.also_may_approve || [])];

/** A name on the team list, or it stops. Give a rep's id when only that rep or the owner may say yes. */
export function person(ctx, by, doing, repId) {
  const name = String(by || "").trim(), found = team(ctx).find(n => n.toLowerCase() === name.toLowerCase());
  if (!name) throw new InputError(`Say who ${doing}: --by "Your name".`);
  if (!found) throw new InputError(`"${name}" isn't on the team list. A yes has to come from one of these people: ${team(ctx).join(", ")}.`);
  const rep = repId && ctx.repName(repId);
  if (rep && found !== rep && found !== ctx.campaign.sender.owner) throw new InputError(`This one goes out under ${rep}'s name, so ${rep} or ${ctx.campaign.sender.owner} decides. Not ${found}.`);
  return found;
}
/** The code at the bottom of the review page. It changes when any word on the page does. */
export const pageCode = hashes => digest([...hashes].sort()).slice(0, 4).toUpperCase();
export const waitingCode = ctx => pageCode([...Object.values(ctx.state.drafts).filter(d => !ctx.state.sends[d.key]), ...Object.values(ctx.state.touch_drafts)].map(d => `${d.key} ${d.hash}`));
export function needCode(ctx, code) {
  const want = waitingCode(ctx);
  if (!code) throw new InputError("Read the review page first. The four-letter code at the bottom goes with your yes: --code ABCD.");
  if (String(code).toUpperCase() !== want) throw new InputError(`The code ${code} belongs to an older page. Something has changed since. Read the review page again.`);
}
export const tooOld = (at, now, days) => !isDate(at) || daysBetween(at, now) > days || daysBetween(at, now) < 0;

/** A saved line or answer carries a seal over its words, the name and the date. Change one letter and the yes is gone. */
export const seal = x => digest(x.text ?? x.answer, x.by, x.approved_on ?? x.on);
/** Puts a named person's yes on one saved line or answer, for the exact words it has now. */
export function approveLine(ctx, { id, by }) {
  const who = person(ctx, by, "stands behind this line"), bar = path.join(ctx.root, "config/copy-bar.json"), said = ctx.file("answers.json");
  for (const [file, rows, on] of [[bar, d => d.lines || [], "approved_on"], [said, d => d, "on"]]) {
    const data = readJson(file), row = rows(data).find(r => r.id === id); if (!row) continue;
    if (file === bar && !String(row.proof || "").trim()) throw new InputError(`"${row.text}" has no proof. Write down how you know it's true, then approve it.`);
    // The lines at the bottom live in campaign.json. A yes there is a yes to what that file says now.
    if (row.on?.includes?.("legal")) row.text = { "legal-address": ctx.campaign.sender.postal_address, "legal-stop": ctx.campaign.opt_out_line, "legal-sales": ctx.campaign.sales_line }[id];
    row.by = who; row[on] = day(ctx.now); row.seal = seal(row);
    writeSafely(file, JSON.stringify(data, null, 2) + "\n"); return { ...row, words: row.text ?? row.answer };
  }
  throw new InputError(`There's no line or answer called ${id}. Lines are in config/copy-bar.json, answers in data/answers.json.`);
}
