// What a call and a customer cost, counting people's hours. Cheap tools with expensive reading are not cheap.
import path from "node:path";
import { InputError, readCsv, readJson } from "./files.mjs";
import { STAGES } from "./stages.mjs";

export function cost(rows, rules, { calls, customers }) {
  if (![rules.an_hour_costs, rules.a_customer_is_worth].every(n => Number.isFinite(n) && n > 0)) throw new InputError("config/money.json: both numbers must be more than 0.");
  let money = 0, hours = 0;
  for (const r of rows) {
    const n = Number(r.amount); if (!["money", "hours"].includes(r.kind) || r.amount === "" || !(n >= 0)) throw new InputError(`costs.csv: "${r.item}" needs money or hours, and an amount.`);
    if (r.kind === "money") money += n; else hours += n;
  }
  const total = money + hours * rules.an_hour_costs, each = n => n > 0 ? total / n : null;
  return { money, hours, total, a_call: each(calls), a_customer: each(customers), share: customers > 0 ? total / customers / rules.a_customer_is_worth : null };
}
/** Calls held and customers won: last season's totals plus this campaign. */
export function ended(ctx) {
  const last = Object.fromEntries(readCsv(ctx.file("season-parts.csv"), ["part", "good", "total"]).map(r => [r.part, Number(r.good) || 0])), done = s => Object.values(ctx.state.deals).filter(d => STAGES.indexOf(d.stage) >= STAGES.indexOf(s)).length;
  return { calls: (last.show || 0) + done("Call held"), customers: (last.customers || 0) + done("Customer") };
}
/** The one line that costs the most, with hours turned into money. */
export function biggest(ctx) { const rules = readJson(path.join(ctx.root, "config/money.json")); return readCsv(ctx.file("costs.csv"), ["item", "kind", "amount"]).map(r => ({ ...r, cost: Number(r.amount) * (r.kind === "hours" ? rules.an_hour_costs : 1) })).sort((a, b) => b.cost - a.cost)[0]; }
export function costs(ctx, ended) { const rules = readJson(path.join(ctx.root, "config/money.json")); return { ...cost(readCsv(ctx.file("costs.csv"), ["item", "kind", "amount"]), rules, ended), worth: rules.a_customer_is_worth }; }
