// What the customer records say about a person and their company. Only a state you listed as fine lets a cold note go. "Won", "client" and "do not contact" aren't on that list, and neither is a word nobody thought of.
import { mightBeNo } from "./replies.mjs";
export const mayWrite = (ctx, r) => ctx.campaign.crm_states_we_may_write_to.includes(String(r.status || "").trim().toLowerCase()) && !mightBeNo(r.notes, "unclear");
/** The first record that says leave them alone: their own, or anybody's at the same company. Empty means go ahead. */
export async function crmProblem(ctx, email, account) {
  const r = [await ctx.crm.find(email), ...await ctx.crm.company(account.domain, account.name)].find(r => r && !mayWrite(ctx, r)); if (!r) return "";
  return `${r.email === email ? "Already in the CRM" : `${r.name || r.email} at the same company is in the CRM`} as "${r.status || "no status"}". Ask ${r.owner || "whoever knows them"}`;
}
