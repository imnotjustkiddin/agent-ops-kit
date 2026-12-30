// How much does a clean run prove? Less than it feels like.

/** The highest failure rate that could still give n clean ones in a row 1 time in 20. For 20 it's 13.9%, and for 60 it's 4.9%. */
export const couldStillFail = (n, chance = 0.05) => n > 0 ? 1 - chance ** (1 / n) : 1;
/** How often a lane with this failure rate would pass a run of n anyway. */
export const luckyRun = (rate, n) => (1 - rate) ** n;
/** How many in a row you'd need before the failure rate is likely below this. */
export const needed = (rate, chance = 0.05) => Math.ceil(Math.log(chance) / Math.log(1 - rate));

/** Twenty of the same easy question is one question asked twenty times. */
export function variety(rows) {
  const n = {}; for (const r of rows) n[r.kind] = (n[r.kind] || 0) + 1;
  const [top, most] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || ["", 0];
  return { kinds: Object.keys(n).length, top, most, of: rows.length, samey: rows.length >= 10 && most / rows.length > 0.6 };
}
