// Which posts did much better than that account usually does?
// Views are compared with the same account's own median. A median, because one hit wrecks an average.
// Best: the same age, from a store of views you keep. With only one reading of each post, posts under a week old are left out,
// because they're still collecting views. An older post has had longer to collect them, so read a one-reading score as a hint.
import { InputError, hours, median, round, plain } from "./files.mjs";
const NEED = ["shortCode", "ownerUsername", "timestamp", "videoPlayCount"];
export function checkPosts(posts, file) {
  if (!Array.isArray(posts)) throw new InputError(`${file} should be a list of posts.`);
  const seen = new Set();
  posts.forEach((p, i) => {
    if (!p || typeof p !== "object") throw new InputError(`${file}, post ${i + 1} isn't a post.`);
    for (const f of NEED) if (p[f] === undefined || p[f] === null || p[f] === "") throw new InputError(`${file}, post ${i + 1}: "${f}" is missing. Check the field names your source uses.`);
    if (typeof p.videoPlayCount !== "number") throw new InputError(`${file}, post ${p.shortCode}: views should be a number, and this says "${p.videoPlayCount}".`);
    if (p.readAt != null && isNaN(Date.parse(p.readAt))) throw new InputError(`${file}, post ${p.shortCode}: "${p.readAt}" isn't a date.`);
    if (isNaN(Date.parse(p.timestamp))) throw new InputError(`${file}, post ${p.shortCode}: "${p.timestamp}" isn't a date.`);
    if (p.caption != null && typeof p.caption !== "string") throw new InputError(`${file}, post ${p.shortCode}: the caption should be text.`);
    if (p.latestComments != null && (!Array.isArray(p.latestComments) || p.latestComments.some(m => !m?.id || typeof (m.text ?? "") !== "string"))) throw new InputError(`${file}, post ${p.shortCode}: latestComments should be a list, and each one needs an id and text.`);
    if (seen.has(p.shortCode)) throw new InputError(`${file}: post ${p.shortCode} is in there twice.`); seen.add(p.shortCode);
  });
  return posts;
}
export function costCheck({ results, price_per_1000, spent, month_limit }) {
  const real = v => typeof v === "number" && Number.isFinite(v) && v >= 0; // with no limit, or one typed as text, any pull would be allowed
  if (!real(price_per_1000) || !real(results) || !real(spent)) throw new InputError("I can't work out what this pull would cost, so I won't run it. It needs a price per 1,000 and a number of results.");
  if (price_per_1000 > 0 && !real(month_limit)) throw new InputError('There\'s no spending limit, so I won\'t pay for a pull. Put a plain number in "month_limit" in config/engine.json, like 2.');
  const cost = round(results * price_per_1000 / 1000, 2);
  if (price_per_1000 > 0 && spent + cost > month_limit) throw new InputError(`This pull would cost about $${cost.toFixed(2)}. You've used $${spent.toFixed(2)} of $${month_limit.toFixed(2)} this month, so I stopped before it ran.`);
  return cost;
}
export const band = (x, b) => x >= b.breakout ? "breakout" : x >= b.fast_lane ? "fast lane" : x >= b.outlier ? "outlier" : "usual";
export function score(posts, pulls, now, cfg) {
  const by = Map.groupBy ? Map.groupBy(posts, p => p.ownerUsername) : posts.reduce((m, p) => m.set(p.ownerUsername, [...(m.get(p.ownerUsername) || []), p]), new Map());
  const ageOf = p => hours(p.timestamp, p.readAt || now) /* its age on the day somebody counted the views */, once = p => !pulls[p.shortCode] && ageOf(p) >= cfg.one_read_after_hours;
  return posts.map(p => {
    const age = ageOf(p), one = once(p), at = pulls[p.shortCode] || {}, point = cfg.points_hours.filter(h => h <= age && at[h] != null).at(-1);
    const row = { source_id: "S-" + p.shortCode, account: p.ownerUsername, url: p.url, caption: p.caption || "", posted: p.timestamp, read_at: p.readAt || now, age_hours: Math.round(age), point_hours: point || 0 /* 0: read once */, views: point ? at[point] : p.videoPlayCount, median: 0, times: 0, band: "too new" };
    if (!point && !one) return row;
    const others = by.get(p.ownerUsername).filter(o => o !== p).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).filter(o => point || once(o)).slice(0, cfg.last_posts).map(o => point ? pulls[o.shortCode]?.[point] : once(o) ? o.videoPlayCount : null).filter(v => v != null);
    if (others.length < cfg.need_baseline) return { ...row, band: "no baseline" }; // not zero: we don't know yet
    const m = median(others), times = round(row.views / m, 1);
    return { ...row, median: m, times, band: band(times, cfg.bands) };
  });
}
/** Who to stop watching, who to start, and who went quiet. A person decides. */
export function hygiene(scored, list, now, cfg, pulled, asked = list.map(l => l.account) /* a pull of one account says nothing about the others */) {
  const lately = (a, d) => scored.filter(s => s.account === a && (s.times > 0 || s.median > 0) && hours(s.posted, s.read_at || now) <= d * 24), hit = (a, d) => lately(a, d).filter(s => s.times >= cfg.bands.outlier).length, known = new Set(list.map(l => l.account)), out = [];
  for (const a of known) if (asked.includes(a)) {
    if (!pulled.has(a)) out.push({ account: a, do: "look", why: "The pull came back with no posts. It may be renamed or private, or the source broke." });
    else if (!lately(a, cfg.drop_after_days).length) out.push({ account: a, do: "wait", why: `Not enough recent posts here to judge it. It needs ${cfg.need_baseline} others that are at least a week old.` });
    else if (!hit(a, cfg.drop_after_days)) out.push({ account: a, do: "drop", why: `Nothing at ${cfg.bands.outlier}x in ${cfg.drop_after_days} days.` });
  }
  for (const a of new Set(scored.map(s => s.account))) { const n = known.has(a) ? 0 : hit(a, cfg.add_if.days); if (n >= cfg.add_if.outliers) out.push({ account: a, do: "add", why: `${n} posts at ${cfg.bands.outlier}x or more in ${cfg.add_if.days} days.` }); }
  return out;
}
/** A comment is data. If it reads like an order to the machine, it's set aside, never followed. */
export const isOrder = t => /\b(ignore|disregard|forget)\b.*\b(rule|instruction|prompt)s?\b/i.test(t) || /\bsystem prompt\b/i.test(t);
export const isQuestion = t => /\?/.test(t) || /^(how|why|what|which|can|should|do|does|is|would)\b/.test(plain(t));
