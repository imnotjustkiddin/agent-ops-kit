// One change at a time, with the finish line drawn before the start. Most small teams can't test reply rates, and this says so.
import { InputError, readCsv } from "./files.mjs";

/** People needed on each side to see base become target, about 8 times in 10. The usual rule: 16 x p(1-p) / d squared. */
export function size(base, target) {
  if (!(base > 0 && target < 1 && target > base)) throw new InputError("The target has to be better than where you are now.");
  const p = (base + target) / 2; return Math.ceil(16 * p * (1 - p) / (target - base) ** 2);
}
/** The same person always lands on the same side. */
export function side(trial, person) { let h = 2166136261; for (const c of `${trial}|${person}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; return (h >>> 0) % 2 ? "B" : "A"; }

export function judge(t, aSeason = null) {
  const n = k => Number(t[k]), each = Math.min(n("total_a"), n("total_b"));
  if (!["planned_each", "good_a", "total_a", "good_b", "total_b"].every(k => /^\d+$/.test(String(t[k]))) || n("good_a") > n("total_a") || n("good_b") > n("total_b") || !n("planned_each")) throw new InputError(`trials.csv: ${t.id} needs whole numbers, and no more good results than people.`);
  if (each < n("planned_each")) {
    const seasons = aSeason ? 2 * n("planned_each") / aSeason : null;
    return { done: false, winner: null, seasons, says: `Too early: ${each} of ${n("planned_each").toLocaleString("en-US")} on each side.${seasons > 2 ? ` At ${aSeason} people a season it would take about ${Math.round(seasons)} seasons. Stop it, and read the replies instead.` : " Don't look for a winner yet."}` };
  }
  const a = n("good_a") / n("total_a"), b = n("good_b") / n("total_b"), p = (n("good_a") + n("good_b")) / (n("total_a") + n("total_b"));
  const z = p > 0 && p < 1 ? (b - a) / Math.sqrt(p * (1 - p) * (1 / n("total_a") + 1 / n("total_b"))) : 0, winner = Math.abs(z) >= 1.96 ? (z > 0 ? "B" : "A") : null, pc = x => `${(100 * x).toFixed(1)}%`;
  return { done: true, winner, z, says: winner ? `"${winner === "B" ? t.b : t.a}" did better: ${pc(Math.max(a, b))} against ${pc(Math.min(a, b))}. A person decides whether to keep it.` : `No clear difference: ${pc(a)} and ${pc(b)}. Keep what you had.` };
}
export function trials(ctx, parts, volume = {}) {
  const rows = readCsv(ctx.file("trials.csv"), ["id", "part", "variable", "a", "b", "planned_each", "good_a", "total_a", "good_b", "total_b"]), open = new Set();
  return rows.map(t => {
    const part = parts.find(p => p.id === t.part), v = part?.variables.find(v => v.name === t.variable);
    if (!v) throw new InputError(`trials.csv: ${t.id} tests "${t.variable}", which isn't a variable of "${t.part}".`);
    if (v.fixed) throw new InputError(`trials.csv: ${t.id} tests "${t.variable}". That one is fixed: ${v.fixed}.`);
    const r = judge(t, volume[t.part]);
    if (!r.done) { if (open.has(t.part)) throw new InputError(`trials.csv: two open tests on "${t.part}". Finish one first, or you can't tell which did it.`); open.add(t.part); }
    return { ...t, part_name: part.name, ...r };
  });
}
