// Scores one account against config/customer-profile.json.
// Returns a decision and the reason for every point, so a person can argue with it.
import { daysBetween, isDate } from "./clock.mjs";

export function scoreAccount(account, profile, now) {
  const missing = profile.required_fields.filter(f => !account[f]);
  if (missing.length) return { decision: "hold", score: null, reason: `Missing ${missing.join(", ")}`, points: [] };
  if (profile.never.industries.includes(account.industry)) return { decision: "stop", score: null, reason: profile.never.why, points: [] };
  if ((profile.avoid_signals || []).includes(account.signal_kind)) return { decision: "stop", score: null, reason: `We've learned that "${account.signal_kind}" isn't a reason people answer`, points: [] };
  if (!/^\d+$/.test(account.employees)) return { decision: "hold", score: null, reason: "Employees is not a whole number", points: [] };

  const points = profile.rules.map(rule => {
    let met = false;
    if (rule.type === "one_of") met = rule.values.includes(account[rule.field]);
    else if (rule.type === "between") met = Number(account[rule.field]) >= rule.min && Number(account[rule.field]) <= rule.max;
    else if (rule.type === "fresh_signal") {
      const age = isDate(account.signal_date) ? daysBetween(account.signal_date, now) : null;
      met = Boolean(account.signal && /^https:\/\//.test(account.signal_source) && age !== null && age >= 0 && age <= rule.max_age_days);
    } else throw new Error(`Unknown rule type "${rule.type}" in customer-profile.json`);
    return { id: rule.id, got: met ? rule.points : 0, of: rule.points };
  });
  const score = points.reduce((n, p) => n + p.got, 0);
  const lost = points.filter(p => !p.got).map(p => p.id);
  // Points can't make up for a rule that has to be met. A big company in the wrong town isn't nearly right.
  const must = profile.rules.filter(r => r.must && lost.includes(r.id));
  if (must.length) return { decision: "stop", score, reason: `Score ${score}. It has to match on ${must.map(r => r.id).join(" and ")}, and it doesn't`, points };
  if (score < profile.pass_score) return { decision: "stop", score, reason: `Score ${score}, needs ${profile.pass_score}. No points for ${lost.join(", ")}`, points };
  // The message quotes the signal, so an account can't pass on the other rules alone.
  if (lost.includes("signal")) return { decision: "hold", score, reason: "No fresh public reason to write", points };
  return { decision: "pass", score, reason: `Score ${score}`, points };
}
