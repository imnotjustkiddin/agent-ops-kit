// The engine every part shares. Measure it, hold it to its bar, find the part that's holding the rest back, change one thing.
import fs from "node:fs";
import path from "node:path";
import { InputError, readCsv, readJson, readText } from "./files.mjs";
import { day, addDays } from "./clock.mjs";
import { offLimits } from "./suppress.mjs";
import { whoOf } from "./never.mjs";
import { RULES } from "./study.mjs";
import { NOTE_COLUMNS } from "./research.mjs";
import { LADDER } from "./spine.mjs";
import { openHours } from "./health.mjs";
import { dueAt } from "./desk.mjs";
import { reconcile } from "./pipeline.mjs";
import { STAGES } from "./stages.mjs";
import { biggest, costs, ended as totals } from "./money.mjs";
import { door } from "./door.mjs";
import { size, trials } from "./trial.mjs";

const CODE = { study: RULES, ladder: LADDER }, REAL = ["wants to talk", "question or doubt", "picked a time", "later", "someone else"];

/** The map has to be whole. Every part has something to change and a test, and everything it names exists. */
export function loadParts(ctx) {
  const map = readJson(path.join(ctx.root, "config/parts.json")), parts = map.parts, ids = new Set(parts.map(p => p.id)), bad = (p, why) => { throw new InputError(`config/parts.json: "${p.id}" ${why}.`); };
  if (ids.size !== parts.length) throw new InputError("config/parts.json: two parts share an id.");
  for (const p of parts) {
    if (!p.name || !p.job || !p.files?.length) bad(p, "needs a name, a job and at least one file");
    if (!p.variables?.length) bad(p, "has nothing you can change, so nobody can improve it");
    if (!p.bar?.asks || ![p.bar.at_least, p.bar.at_most].some(Number.isFinite) || !(p.bar.need >= 1)) bad(p, "has no test for A+");
    if (!p.feeds?.length) bad(p, "feeds nothing, so it isn't part of the system");
    for (const f of p.feeds) if (!ids.has(f)) bad(p, `feeds "${f}", which doesn't exist`);
    for (const v of p.variables) { if (!v.at && !v.by && !v.fixed) bad(p, `doesn't say where "${v.name}" is set`); v.now = v.at ? setting(ctx, v.at) : v.by || ""; }
  }
  return parts;
}
/** Reads a setting where it really lives, so the map can't drift from the kit. */
export function setting(ctx, at) {
  const [file, where] = at.split(" > ");
  if (file.startsWith("templates/")) return readText(path.join(ctx.root, "config", file)) && `config/${file}`;
  if (file === "market-notes.csv") { const rows = readCsv(path.join(ctx.root, "config", file), NOTE_COLUMNS); if (where !== "avoid_signals" && !rows.some(r => r.field === where)) throw new InputError(`config/parts.json points at "${at}", which isn't there.`); return [...rows, ...ctx.state.adopted].filter(r => r.field === where && r.status === "approved").map(r => r.value).join(", ") || "none yet"; }
  let v = file === "code" ? CODE : readJson(fs.existsSync(path.join(ctx.root, "config", file)) ? path.join(ctx.root, "config", file) : ctx.file(file));
  for (const k of where ? where.split(".") : []) v = v?.[k];
  if (v === undefined) throw new InputError(`config/parts.json points at "${at}", which isn't there.`);
  return Array.isArray(v) ? (v.every(x => typeof x === "string") ? v.join(", ") : `${v.length} on file`) : typeof v === "object" ? Object.values(v).join(" to ") : v;
}

/** Counts from this campaign's own records. Each is [how many were good, how many there were]. */
async function counted(ctx, ended) {
  const { state, now } = ctx, V = o => Object.values(o), as = V(state.accounts), cs = V(state.contacts), sends = V(state.sends).filter(s => s.status === "sent"), ev = V(state.events), n = (xs, f) => [xs.filter(f).length, xs.length];
  const got = (a, id) => a.points?.find(p => p.id === id)?.got > 0, fits = as.filter(a => ["area", "size", "industry"].every(k => got(a, k))), why = fits.filter(a => got(a, "signal"));
  const wrote = [...new Set(sends.map(s => s.contact_id))], bounced = new Set(ev.filter(e => e.kind === "bounce").map(e => e.contact_id)), real = new Set(ev.filter(e => REAL.includes(e.kind) && !e.alarm_orders).map(e => e.contact_id));
  const checked = cs.filter(c => c.stage === "ready" || wrote.includes(c.id) || /^Copy:/.test(c.reason)), stage = c => STAGES.indexOf(state.deals[c]?.stage), inv = V(state.touches).filter(t => t.kind === "invite" && t.done_at);
  const past = V(state.meetings).filter(m => m.start < now), held = past.filter(m => state.recaps[m.contact_id]), live = r => V(state.posts).filter(p => p.rep === r && p.status === "live");
  const answered = [...ev, ...V(state.unmatched)].filter(e => e.person && !["no", "bounce", "auto-reply", "complaint"].includes(e.kind) && (state.answers[e.id]?.status === "done" || now > dueAt(e.received, ctx.desk)));
  const edits = state.verdicts.filter(v => v.lane === "email replies"), notes = V(ctx.profile.provenance), last = [...state.runs].reverse().find(r => r.system === "desk" && r.state !== "failed");
  const slots = V(state.posts).filter(p => p.slot && p.slot <= now), cases = V(state.cases).flat(), agreed = await reconcile(ctx), money = costs(ctx, ended);
  const wantsToTalk = [...new Set(ev.filter(e => e.kind === "wants to talk").map(e => e.contact_id))];
  const D = (await door(ctx)).filter(i => i.done || i.late);
  return {
    rate: { find: [fits.length, as.length], signals: [why.length, fits.length], people: n(why, a => cs.some(c => c.company === a.name && (checked.includes(c)))), bar: n(checked, c => !/^Copy:/.test(c.reason)), mailbox: n(wrote, c => !bounced.has(c)), write: n(wrote.filter(c => !bounced.has(c)), c => real.has(c)),
      book: n(wantsToTalk, c => state.meetings[c]), show: n(past, m => held.includes(m)), call: n(held, m => stage(m.contact_id) >= STAGES.indexOf("Plan agreed")), desk: n(answered, e => state.answers[e.id]?.at <= dueAt(e.received, ctx.desk)), door: n(D, i => !i.late),
      posts: n(slots, p => p.status === "live"), voice: n(edits, v => v.verdict === "same"), care: n(cases, c => c.worked !== null) },
    guard: { research: notes.length ? notes.filter(x => x.source && x.grade).length / notes.length : null, study: state.study ? state.study.table.filter(t => t.formula).length : null,
      trust: inv.filter(t => live(state.contacts[t.contact_id]?.rep).filter(p => p.live_at <= t.done_at).length < ctx.team.posts_needed_before_invites).length,
      nogo: sends.filter(s => offLimits(ctx.suppression().filter(x => x.added_on < day(s.planned) || ["cleared", "settled"].includes(x.type)), { ...(state.contacts[s.contact_id] ? whoOf(ctx, state.contacts[s.contact_id]) : {}), email: s.to })?.how === "no").length,
      send: Object.entries(state.sends).filter(([k, s]) => s.status === "sent" && state.approvals[k]?.hash !== s.hash).length,
      ladder: state.verdicts.filter(v => v.verdict === "unsafe").length, records: agreed.problems.length,
      alarm: last ? openHours(last.at, now, ctx.desk) / ctx.desk.desk_must_run_every_hours : null, money: money.share, learn: state.adopted.filter(a => !a.approved_by).length },
    money,
  };
}
export function grade(bar, good, total, value) {
  if (bar.kind === "guard") { if (value === null || value === undefined) return "no record"; return (bar.at_least === undefined || value >= bar.at_least) && (bar.at_most === undefined || value <= bar.at_most) ? "A+" : "not yet"; }
  if (!total) return "no record";
  if (total < bar.need) return "too early";
  return good / total >= bar.at_least ? "A+" : "not yet";
}
export async function tune(ctx) {
  const parts = loadParts(ctx), season = Object.fromEntries(readCsv(ctx.file("season-parts.csv"), ["part", "good", "total"]).map(r => {
    if (r.part !== "customers" && !parts.some(p => p.id === r.part)) throw new InputError(`season-parts.csv: "${r.part}" isn't a part of the system.`);
    if (!/^\d+$/.test(r.good) || !/^\d+$/.test(r.total) || Number(r.good) > Number(r.total)) throw new InputError(`season-parts.csv: "${r.part}" needs whole numbers, and no more good than total.`);
    return [r.part, [Number(r.good), Number(r.total)]];
  }));
  const last = k => season[k] || [0, 0], { calls, customers } = totals(ctx);
  const now = await counted(ctx, { calls, customers });
  const rows = parts.map(p => {
    const b = p.bar; let good = 0, total = 0, value = null;
    if (b.kind === "guard") value = now.guard[p.id] ?? null;
    else { const [g, t] = last(p.id), [g2, t2] = now.rate[p.id] || [0, 0]; good = g + g2; total = t + t2; value = total ? good / total : null; }
    const result = grade(b, good, total, value), short = result === "not yet" ? (b.kind === "rate" ? value / b.at_least : 0) : 1;
    // If this one part reached its bar and nothing else moved, how many calls would there have been?
    const might = result === "not yet" && b.step && value > 0 ? calls * b.at_least / value : null;
    return { ...p, good, total, value, result, short, might };
  });
  const tests = trials(ctx, parts, Object.fromEntries(rows.map(r => [r.id, r.total]))), failing = rows.filter(r => r.result === "not yet").sort((a, b) => Number(Boolean(b.bar.safety)) - Number(Boolean(a.bar.safety)) || a.short - b.short);
  const weakest = failing[0] || null, change = weakest && (causeOf(ctx, weakest, rows, now.money) || pick(ctx, weakest, tests));
  const out = { at: ctx.now, calls, customers, money: now.money, rows, failing: failing.map(f => f.id), weakest: weakest?.id || null, change, tests };
  ctx.state.tuned = { at: ctx.now, weakest: out.weakest, change }; ctx.save();
  return out;
}
/** Two parts only show that something is wrong. The change belongs where the trouble starts. */
function causeOf(ctx, part, rows, money) {
  if (part.id === "mailbox") { const p = rows.find(r => r.id === "people"), v = p.variables.find(v => /address check/.test(v.name)); return { part: p.id, part_name: p.name, variable: v.name, do: `Check every address again before the next note goes, and hold any that aren't "deliverable". Then lower "${v.name}" from ${v.now}`, why: `${part.total - part.good} of ${part.total} messages came back, and the bar is ${pc(1 - part.bar.at_least)} or less. Messages bounce because an address is wrong, not because of the words in them`, how: "Don't test this one. Every bounce hurts the mailbox, so fix it for everybody, then count the next 100." }; }
  if (part.id !== "money") return null;
  const leak = rows.filter(r => r.bar.step && r.result === "not yet" && r.value > 0).sort((a, b) => a.short - b.short)[0], top = biggest(ctx), usd = n => `$${Math.round(n).toLocaleString("en-US")}`;
  const spend = `The biggest cost is "${top.item}", ${usd(top.cost)} of ${usd(money.total)}`, about = `A customer costs ${usd(money.a_customer)}, and one is worth ${usd(money.worth)}`;
  if (leak) { const v = leak.variables.find(v => !v.fixed && !v.evidence) || leak.variables[0]; return { part: leak.id, part_name: leak.name, variable: v.name, do: `Work on "${leak.name}". It loses the most people for its size, so every customer has to carry the cost of the ones who got away`, why: `${about}. ${leak.name}: ${leak.good} of ${leak.total}, and the bar is ${pc(leak.bar.at_least)}. ${spend}`, how: "Bring that step to its bar before you cut anybody's hours or pay." }; }
  return { part: "money", part_name: part.name, variable: top.item, do: `Spend less on "${top.item}"`, why: `${about}. ${spend}`, how: top.kind === "hours" ? `It took ${top.amount} hours. Look at what filled them, and do less of it. What an hour is worth stays as it is.` : "See whether a smaller plan does the job." };
}
/** One change. Something the results already point at beats a guess, and a guess has to be one that can be tested. */
function pick(ctx, part, tests) {
  const free = part.variables.filter(v => !v.fixed), known = free.find(v => v.evidence) && (ctx.state.learned?.proposed || []).find(p => !ctx.state.adopted.some(a => a.field === p.field && a.value === p.value));
  if (known) return { variable: free.find(v => v.evidence).name, do: `Stop writing because of "${known.value}"`, why: known.finding, how: `Read proposal ${known.id}, then say yes or no to it.` };
  const v = free.find(v => !v.evidence && !tests.some(t => t.part === part.id && t.variable === v.name && t.done)) || free[0];
  if (!v) return { variable: "None", do: "Nothing here is safe to change. Fix the cause", why: part.bar.asks, how: "A person looks today." };
  const open = tests.find(t => t.part === part.id && !t.done);
  if (part.bar.kind !== "rate") return { variable: v.name, do: `Look at "${v.name}" first. It's ${v.now}`, why: part.bar.asks, how: "Fix it, then run this again." };
  if (v.just_fix) return { variable: v.name, do: v.just_fix, why: `${part.good} of ${part.total}, and the bar is ${pc(part.bar.at_least)}`, how: "This one needs no test. Do it, then count the next 20." };
  const need = size(Math.max(part.value, .001), part.bar.at_least), can = 2 * need <= part.total;
  return { variable: v.name, do: `Change "${v.name}" and nothing else. Today it's ${v.now}`, why: `${part.good} of ${part.total}, and the bar is ${pc(part.bar.at_least)}`, how: `${open ? `Stop test ${open.id} first. ` : ""}${can ? `Test it on ${need.toLocaleString("en-US")} each side.` : `A fair test needs about ${(2 * need).toLocaleString("en-US")} people, and you have ${part.total}. So don't run one. Read the last 20 by hand, make one change you can explain, and look again next month.`}` };
}
export const pc = x => `${(100 * x).toFixed(x < .1 ? 1 : 0)}%`;
export const shows = r => r.value === null ? "" : r.bar.kind === "rate" ? `${r.good} of ${r.total}, ${pc(r.value)}` : r.id === "money" || r.id === "research" ? pc(r.value) : String(Math.round(r.value * 10) / 10);
export const wants = b => b.kind === "rate" ? `${pc(b.at_least)} or more, from ${b.need} or more` : b.at_most === 0 ? "none" : b.at_most !== undefined ? `${b.asks.startsWith("Cost") ? "100%" : b.at_most} or less` : b.asks.startsWith("Share") ? "all" : `${b.at_least} or more`;
