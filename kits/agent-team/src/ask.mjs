// One question to one role. The contract is checked on the way in and on the way out,
// money is set aside first, and the ticket is saved before and after, so a crash can't hide a cost.
import fs from "node:fs";
import path from "node:path";
import { contracts, check, parseReply } from "./contracts.mjs";
import { reserve, settle, worstCase } from "./budget.mjs";
import { ModelError } from "./models/errors.mjs";
import { InputError } from "./files.mjs";

/** The work can't go on. status is where the ticket is left. */
export class Halt extends Error { constructor(status, message) { super(message); this.status = status; } }
/** A file called STOP in the kit folder stops the next call and the next release. */
export function stopIfAsked(root) { if (fs.existsSync(path.join(root, "STOP"))) throw new Halt("stopped", "A file called STOP is in the kit folder. Delete it, then run again"); }
const round6 = n => Math.round(n * 1e6) / 1e6;

export async function ask(ctx, rec, role, input, extra = () => []) {
  const { team, root } = ctx, L = team.limits, wrong = check(input, contracts[role].takes, `${role} input`);
  if (wrong.length) throw new Halt("failed", `Bad handoff to ${role}: ${wrong.join("; ")}`);
  const conf = team.roles[role], system = fs.readFileSync(path.join(root, conf.instructions), "utf8");
  // Risky work can go to a stronger reviewer. Its price is its own, so the ceiling stays right.
  const by = team.providers[team.provider].by_role || {}, own = (role === "reviewer" && rec.risk && rec.risk !== "small" && by.reviewer_risky) || by[role] || {};
  const prices = { ...team.providers[team.provider], ...own }, round = rec.answers_from[role] || 0, slot = `${role}.${round}`;
  const accounts = [{ state: rec, max_calls: L.max_calls_per_ticket, ceiling_usd: L.ticket_ceiling_usd, name: "ticket" }, { state: ctx.spend, max_calls: L.max_calls_per_run, ceiling_usd: L.run_ceiling_usd, name: "run" }];
  let feedback = "";
  while ((rec.attempts[slot] || 0) < L.attempts_per_task) {
    stopIfAsked(root);
    const attempt = rec.attempts[slot] || 0, user = JSON.stringify(input, null, 2) + feedback;
    reserve(accounts, worstCase(prices, system + user, conf.max_output_tokens));
    rec.attempts[slot] = attempt + 1;
    ctx.save(rec); // Saved before the call. If we crash now, the money set aside is counted as spent.
    let reply;
    try { reply = await ctx.model.call({ ref: rec.ref, role, round, attempt, system, user, maxOutputTokens: conf.max_output_tokens, seconds: L.seconds_per_call, model: own.model }); }
    catch (e) {
      if (!(e instanceof ModelError)) throw e;
      const cost = settle(accounts, prices, e.billed ? e.usage : { input_tokens: 0, output_tokens: 0 });
      ctx.note(rec, role, "call failed", e.message, { cost_usd: round6(cost) });
      if (!e.retry) throw new Halt("failed", `${role}: ${e.message}`);
      if (rec.attempts[slot] < L.attempts_per_task) await ctx.sleep(Math.min(60, Math.max(e.wait, 2 ** attempt)) * 1000);
      continue;
    }
    const cost = settle(accounts, prices, reply.usage), { value, problem } = parseReply(reply.text);
    const problems = problem ? [problem] : check(value, contracts[role].gives);
    if (!problems.length) problems.push(...extra(value));
    if (!problems.length) { rec.answers_from[role] = round + 1; rec.last_cost = round6(cost); return value; } // The caller saves it together with what it does next.
    ctx.note(rec, "code", `refused the ${role}'s reply`, problems.map(p => p.replace(/\.$/, "")).join(". ") + ".", { cost_usd: round6(cost) });
    feedback = `\n\nYour last reply was refused by a program. Problems:\n- ${problems.join("\n- ")}\nReply again with the corrected JSON object only.`;
  }
  throw new Halt("failed", `${role} did not give a usable answer in ${L.attempts_per_task} attempts`);
}

export function loadTeam(root, { provider, ceiling } = {}, readJson) {
  const team = readJson(path.join(root, "team.json"));
  team.provider = provider || team.provider;
  if (!Object.hasOwn(team.providers, team.provider)) throw new InputError(`There is no provider called "${team.provider}". Choose one of: ${Object.keys(team.providers).join(", ")}.`);
  const L = team.limits, p = team.providers[team.provider], money = v => Number.isFinite(v) && v >= 0, whole = v => Number.isInteger(v) && v > 0;
  if (ceiling !== undefined) L.run_ceiling_usd = ceiling;
  for (const k of ["run_ceiling_usd", "ticket_ceiling_usd"]) if (!money(L[k])) throw new InputError(`team.json: limits.${k} must be a number of dollars, 0 or more.`);
  for (const k of ["max_calls_per_run", "max_calls_per_ticket", "attempts_per_task", "fix_rounds", "seconds_per_call", "claim_minutes"]) if (!whole(L[k])) throw new InputError(`team.json: limits.${k} must be a whole number above 0.`);
  for (const [name, x] of [[team.provider, p], ...Object.entries(p.by_role || {}).map(([r, y]) => [`${team.provider}.by_role.${r}`, y])]) for (const k of ["usd_per_million_input", "usd_per_million_output"]) if (!money(x[k])) throw new InputError(`team.json: ${name}.${k} must be a number.`);
  if (!Array.isArray(team.people) || !team.people.length) throw new InputError('team.json: "people" must list at least one name. They are the only ones who can answer a card.');
  if (!team.lanes?.length) throw new InputError('team.json: "lanes" must list at least one kind of work.');
  return team;
}
