// What worked, by reason for writing, by message and by rep. Small numbers get the words "too early" and nothing else.
import { readCsv, writeSafely, InputError } from "./files.mjs";
import path from "node:path";
import { day } from "./clock.mjs";
import { person } from "./yes.mjs";
const REAL = ["wants to talk", "question or doubt", "picked a time", "later", "someone else"];

export function judge(r, L) {
  if (r.reached >= L.working.reached && r.replies >= L.working.replies && r.replies / r.reached >= L.working.share) return "working";
  if (r.reached >= L.not_working.reached && r.replies <= L.not_working.replies) return "not working";
  return "too early";
}
export function learn(ctx) {
  const rows = {}, add = (about, value, reached, replies, now = 0) => { const k = `${about}|${value}`, r = rows[k] ||= { about, value, reached: 0, replies: 0, this_time: 0 }; r.reached += reached; r.replies += replies; r.this_time += now; };
  for (const r of readCsv(ctx.file("last-season.csv"), ["about", "value", "reached", "replies"])) {
    if (!/^\d+$/.test(r.reached) || !/^\d+$/.test(r.replies)) throw new InputError("last-season.csv: reached and replies must be whole numbers.");
    add(r.about, r.value, Number(r.reached), Number(r.replies));
  }
  const { state } = ctx, bounced = new Set(Object.values(state.events).filter(e => e.kind === "bounce").map(e => e.contact_id)), back = new Set(Object.values(state.events).filter(e => REAL.includes(e.kind) && !e.alarm_orders).map(e => e.contact_id));
  for (const id of new Set(Object.values(state.sends).filter(s => s.status === "sent").map(s => s.contact_id))) {
    if (bounced.has(id)) continue; // They never had a chance to answer.
    const c = state.contacts[id], n = back.has(id) ? 1 : 0;
    add("signal", state.accounts[c.account_id].signal_kind || "other", 1, n, 1); add("message", "first email", 1, n, 1); add("rep", c.rep, 1, n, 1);
  }
  const table = Object.values(rows).map(r => ({ ...r, verdict: judge(r, ctx.learning) })).sort((a, b) => a.about.localeCompare(b.about) || b.reached - a.reached);
  // A result becomes a proposed note. It can't become a rule until a person approves it.
  const proposed = table.filter(r => r.about === "signal" && r.verdict === "not working").map((r, i) => ({ id: `L${String(i + 1).padStart(2, "0")}`, finding: `Writing because of "${r.value}" got ${r.replies} real replies from ${r.reached} people`, field: "avoid_signals", value: r.value, source: `Our own results to ${day(ctx.now)}`, link: ctx.campaign.our_results_link, checked_on: day(ctx.now), grade: "C", status: "proposed", approved_by: "" }));
  state.learned = { at: ctx.now, table, proposed }; ctx.save();
  writeSafely(path.join(ctx.outDir, "learned.json"), state.learned);
  return state.learned;
}
export function adopt(ctx, { id, by }) {
  const p = ctx.state.learned?.proposed.find(p => p.id === id);
  if (!p) throw new InputError(`There is no proposal called ${id}. Run learn first.`);
  by = person(ctx, by, "is approving it");
  if (!ctx.state.adopted.some(a => a.field === p.field && a.value === p.value)) ctx.state.adopted.push({ ...p, status: "approved", approved_by: by });
  ctx.save(); return p;
}
