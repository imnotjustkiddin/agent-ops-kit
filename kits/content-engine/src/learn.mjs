// Results in, one careful change out.
import { median, round, hours } from "./files.mjs";
/** An empty form isn't a reading. */
export const hasNumbers = n => !!n && typeof n === "object" && Object.values(n).some(v => typeof v === "number" && Number.isFinite(v));
export function numbers(n, usual) {
  const per = (a, b) => a != null && b ? round(a / b * 1000, 1) : null;
  return { skip_rate: n.skip_rate ?? null, watched_pct: n.watched_pct ?? null, sends_per_1000: per(n.sends, n.reach), saves_per_1000: per(n.saves, n.reach), shares_per_1000: per(n.shares, n.views), subs_per_1000: per(n.subs, n.views), replies_per_1000: per(n.replies, n.views), conversations: n.conversations ?? null, views_vs_median: usual && n.views != null ? round(n.views / usual, 2) : null };
}
/** Which opening won? Read at 72 hours, trial against trial, and only when both got a fair showing. */
export function readTrial(card, a, b, cfg, test_id) {
  const base = { card_id: card.card_id, cycle: card.cycle, source_id: card.source_id, test_id, mode: card.mode, arms: [a.kind, b.kind], skip: [a.n?.skip_rate ?? null, b.n?.skip_rate ?? null], reach: [a.reach ?? null, b.reach ?? null] };
  const ask = why => ({ ...base, winner: null, clear: false, counts: false, why: `${why} A person picks.` });
  if (a.skipped || b.skipped) return { ...base, winner: a.skipped ? "B" : "A", clear: false, counts: false, why: `Version ${a.skipped ? "A" : "B"} was skipped, so there was no test. The other one carries on.` };
  if ([a.reach, b.reach, ...base.skip].some(v => v == null)) return ask("There's no skip rate or reach for one of them, so there's nothing to compare.");
  if (a.late || b.late) return ask("One of them was read late, so it isn't a fair test.");
  const small = Math.min(a.reach, b.reach), big = Math.max(a.reach, b.reach), wide = a.reach >= b.reach ? "A" : "B", low = a.n.skip_rate <= b.n.skip_rate ? "A" : "B", gap = Math.abs(a.n.skip_rate - b.n.skip_rate);
  if (small < big * cfg.duplicate_share) return { ...base, winner: wide, clear: false, counts: false, why: `${wide === "A" ? "B" : "A"} reached ${small.toLocaleString("en-US")} people and ${wide} reached ${big.toLocaleString("en-US")}. That isn't a fair test. The platform may have treated it as a copy, so this pair is left out.` };
  if (small < cfg.min_reach) return { ...base, winner: null, clear: false, counts: false, why: `Only ${small} people saw one of them. Wait, or ask a person.` };
  if (gap < cfg.clear_gap) return { ...base, winner: null, clear: false, counts: true, why: `${gap} point${gap === 1 ? "" : "s"} apart. That's a coin toss, so a person picks.` };
  return { ...base, winner: low, clear: true, counts: true, why: `${low} lost ${low === "A" ? base.skip[0] : base.skip[1]}% in the first three seconds. The other lost ${low === "A" ? base.skip[1] : base.skip[0]}%.` };
}
export function scoreboard(cycle, lanes, posts, snaps, trials, tests, now, cfg, usual, names = {}) {
  return lanes.map(l => {
    const unfair = new Set(trials.filter(t => !t.counts).map(t => t.card_id)), mine = posts.filter(p => p.lane === l.lane && p.published_at && !(l.lane === "instagram-trial" && unfair.has(p.card_id))), read = mine.map(p => ({ p, s: snaps.find(s => s.post_id === p.post_id && s.hours === 168 && !s.late && hasNumbers(s.numbers)) })).filter(x => x.s).map(x => ({ ...x, n: numbers(x.s.numbers, usual[l.lane]) }));
    const times = read.map(x => x.p.published_at).sort(), span = times.length ? hours(times[0], times.at(-1)) / 24 : 0, mid = k => { const v = read.map(x => x.n[k]).filter(v => v != null); return v.length ? round(median(v), 1) : null; };
    const row = { cycle, lane: l.lane, job: l.job, at: now, posts: read.length, over_days: Math.round(span), one: { name: l.one.name, unit: l.one.unit || "", value: mid(l.one.key), line: l.one.line, better: l.one.better }, two: { name: l.two.name, unit: l.two.unit || "", value: mid(l.two.key) }, ready: read.length >= cfg.posts && span >= cfg.over_days, source_ids: [...new Set(read.map(x => x.p.source_id))], list: read.map(x => ({ post_id: x.p.post_id, source_id: x.p.source_id, hook_kind: x.p.hook_kind, pattern_id: x.p.pattern_id, one: x.n[l.one.key], two: x.n[l.two.key] })) };
    if (!row.ready) return { ...row, verdict: `Too early. ${read.length} of ${cfg.posts} posts are a week old${read.length >= cfg.posts ? `, but over ${Math.round(span)} days and it needs ${cfg.over_days}` : ""}.` };
    if (l.lane === "instagram-trial") return { ...row, ...verdict(tests.find(t => t.cycle === cycle), trials.filter(t => t.cycle <= cycle && t.counts), row, cfg) };
    const g = [...new Set(row.list.map(x => x.pattern_id))].map(k => ({ k, l: row.list.filter(x => x.pattern_id === k && x.one != null) })).map(({ k, l: q }) => ({ k, v: q.length ? round(median(q.map(x => x.one)), 1) : null, n: q.length })).filter(x => x.n >= 3).sort((a, b) => l.one.better === "lower" ? a.v - b.v : b.v - a.v);
    const top = g[0], next = g[1], apart = next && (row.one.unit === "%" ? Math.abs(top.v - next.v) >= cfg.clear_gap : Math.max(top.v, next.v) >= Math.min(top.v, next.v) * 1.1 + 1e-9); // a tenth better, or 3 points. Less than that is a tie
    return { ...row, groups: g, verdict: apart ? `Ready to read. “${names[top.k] || top.k}” leads, ${top.v}${row.one.unit} against ${g.slice(1).map(x => x.v + row.one.unit).join(" and ")}. The topics differed as well, so it's a thing to test next and not a rule.` : g.length > 1 ? `Ready to read. The shapes are too close to call, ${g.map(x => x.v + row.one.unit).join(" against ")}.` : "Ready to read. No clear difference between the shapes." };
  });
}
function verdict(test, pairs, row, cfg) {
  const tested = pairs.filter(p => p.mode === "test" && p.arms.join() === test.arms.join()); // the same test in an earlier batch counts too
  const arms = test.arms.map(k => { const v = row.list.filter(x => x.hook_kind === k && tested.some(p => x.post_id.includes(p.card_id))).map(x => x.one).filter(x => x != null); return { kind: k, n: v.length, median: v.length ? round(median(v), 1) : null }; }), wins = tested.filter(p => p.skip[0] < p.skip[1]).length;
  if (tested.length * 2 < cfg.posts) return { test: { ...test, arms, pairs: tested.length }, verdict: `The new test, ${test.arms[1]} against ${test.arms[0]}, has ${tested.length} fair pair${tested.length === 1 ? "" : "s"}. It needs ${cfg.posts / 2}. Keep going.` };
  const gap = round(arms[1].median - arms[0].median, 1), best = gap > 0 ? 0 : 1, won = best ? tested.length - wins : wins;
  if (Math.abs(gap) < cfg.clear_gap || won / tested.length < .6) return { test: { ...test, arms, pairs: tested.length, gap }, verdict: `No clear winner between ${test.arms.join(" and ")}. Try a different variable.` };
  return { test: { ...test, arms, pairs: tested.length, gap: Math.abs(gap), winner: test.arms[best], won }, verdict: `${test.arms[best]} beat ${test.arms[1 - best]} in ${won} of ${tested.length} fair pairs. Median skip rate ${arms[best].median}% against ${arms[1 - best].median}%.` };
}
/** The part that matters: who got in touch, how they heard, and what it cost you in time. No list means we don't know, and that isn't zero. */
export function customers(enquiries, minutes, from, to, ideas, batch) {
  const mine = enquiries?.filter(e => e.at >= from && e.at <= to), said = (mine || []).filter(e => e.heard), count = said.reduce((m, e) => m.set(e.heard, (m.get(e.heard) || 0) + 1), new Map()), spent = minutes?.log?.filter(m => m.batch === batch), total = spent?.reduce((n, m) => n + m.minutes, 0);
  return { from, to, enquiries: mine ? mine.length : null, asked: said.length, from_posts: said.filter(e => e.post).length, heard: [...[...count].sort((a, b) => b[1] - a[1]), ...(mine && mine.length > said.length ? [["Nobody asked them", mine.length - said.length]] : [])], minutes: spent?.length ? total : null, ideas, each: spent?.length && ideas ? Math.round(total / ideas) : null, before: minutes?.before_each ?? null };
}
/** At most one change a lane, and it's written as a rule the script gate already knows how to check. A person says yes before it counts. */
export function propose(cycle, board, rules, now, old) {
  const out = [], b = board.find(b => b.lane === "instagram-trial"), t = b?.test, id = `L-${cycle}`;
  if (old.some(o => o.cycle === cycle)) return out;
  if (t?.winner) out.push({ change_id: id, cycle, at: now, rule_id: "L-01", kind: "add", rule: { id: "L-01", check: "hook_kinds", value: [t.winner], says: `Cards that aren't tests open on a ${t.winner}, never a ${t.arms.find(a => a.kind !== t.winner).kind}`, from: `Our own ${t.pairs} fair pairs in cycle ${cycle}`, status: "tested" }, why: `Median skip rate ${t.arms.find(a => a.kind === t.winner).median}% against ${t.arms.find(a => a.kind !== t.winner).median}%. It won ${t.won} of ${t.pairs} fair pairs.`, unsure: "Five pairs is a small number, and the two versions differed in more than the words. The next batch checks it again.", source_ids: b.source_ids, status: "waiting" });
  const mine = rules.find(r => r.id === "L-01" && r.status === "tested");
  if (mine && b?.ready && !out.length) { // one change at a time
    const kinds = b.list.filter(x => x.one != null && mine.value.includes(x.hook_kind)), fresh = kinds.filter(x => x.post_id.startsWith(`P-C${cycle}-`)), before = kinds.filter(x => !fresh.includes(x));
    if (fresh.length >= 8 && before.length) { const a = round(median(fresh.map(x => x.one)), 1), z = round(median(before.map(x => x.one)), 1), holds = a <= z + 3; out.push({ change_id: id, cycle, at: now, rule_id: "L-01", kind: holds ? "confirm" : "drop", why: `${fresh.length} new posts that open on a ${mine.value[0]} have a median skip rate of ${a}%. Last time it was ${z}%. ${holds ? "It held." : "It didn't hold."}`, unsure: "It held on this account, for this audience, this season.", source_ids: [...new Set(fresh.map(x => x.source_id))], status: "waiting" }); }
  }
  return out;
}
export function applyChange(rules, c) {
  if (c.kind === "add") return [...rules.filter(r => r.id !== c.rule.id), c.rule];
  return rules.map(r => r.id !== c.rule_id || r.status === "off" ? r : /* a rule you took back stays back */ { ...r, status: c.kind === "confirm" ? "held twice" : "off" });
}
export const dueSnapshots = (p, now, plan, have) => plan.filter(s => (!s.only || s.only === p.lane) && hours(p.published_at, now) >= s.hours && !have.some(h => h.post_id === p.post_id && h.hours === s.hours)).map(s => ({ hours: s.hours, late: hours(p.published_at, now) > s.hours + s.late_after }));
