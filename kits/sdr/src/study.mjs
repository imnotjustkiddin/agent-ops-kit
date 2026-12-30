// Finds which openings work for this buyer. A post is compared with its own account's normal, never with a bigger account.
// It keeps the shape of a good post, not its words.
import { InputError } from "./files.mjs";
import { daysBetween, isDate } from "./clock.mjs";

export const RULES = { times: 3, min_posts: 5, min_age_days: 7, min_winners: 2, min_accounts: 2 };
export const BEATS = ["opening", "moment", "steps", "proof", "ask"];

export function openingOf(text) {
  const first = String(text || "").split("\n")[0].trim();
  if (/\b(mistake|got .{0,30}wrong|in the wrong place|carried the wrong)\b/i.test(first)) return "mistake";
  if (/^\d+\b/.test(first)) return "number";
  if (/\?$/.test(first)) return "question";
  return "statement";
}
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function study(posts, now) {
  const by = {}, seen = new Set(), left = [];
  for (const p of posts) {
    if (!p.url || !p.authorName || !isDate(p.postedAtISO)) throw new InputError("A post in the export has no url, author or date.");
    if (seen.has(p.url)) continue; seen.add(p.url);
    if (daysBetween(p.postedAtISO, now) < RULES.min_age_days) { left.push({ url: p.url, why: "Too new to judge" }); continue; }
    (by[p.authorName] ||= []).push({ url: p.url, account: p.authorName, format: p.type, opening: openingOf(p.text), total: [p.numLikes, p.numComments, p.numShares].reduce((a, n) => a + (Number(n) || 0), 0) });
  }
  const scored = [];
  for (const [account, ps] of Object.entries(by)) {
    if (ps.length < RULES.min_posts) { left.push(...ps.map(p => ({ url: p.url, why: `${account} has only ${ps.length} posts, so there's no normal to compare with` }))); continue; }
    const mid = median(ps.map(p => p.total));
    for (const p of ps) scored.push({ ...p, median: mid, times: mid ? p.total / mid : 0, winner: mid > 0 && p.total / mid >= RULES.times });
  }
  const groups = {};
  for (const p of scored) (groups[p.opening] ||= []).push(p);
  const table = Object.entries(groups).map(([opening, ps]) => {
    const w = ps.filter(p => p.winner), accounts = new Set(w.map(p => p.account)).size;
    return { opening, posts: ps.length, winners: w.length, accounts, times: w.length ? Number(median(w.map(p => p.times)).toFixed(1)) : 0, formula: w.length >= RULES.min_winners && accounts >= RULES.min_accounts, seen_in: w.map(p => p.url), format: [...new Set(w.map(p => p.format))].join(", ") };
  }).sort((a, b) => b.winners - a.winners || a.opening.localeCompare(b.opening));
  return { scored, left, table, formulas: table.filter(t => t.formula).map(t => ({ id: `F-${t.opening}`, opening: t.opening, format: t.format, beats: BEATS, times: t.times, winners: t.winners, accounts: t.accounts, seen_in: t.seen_in })) };
}
