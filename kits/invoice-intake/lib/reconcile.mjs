// Step 4. Do the numbers on the page agree with each other? All sums are in whole cents.
// A sum made here is only ever compared with the invoice. It never becomes the invoice's total.
import { cents, dollars, percentOf } from "./money.mjs";

export function addUp(reading, supplier) {
  const problems = [], sums = [];
  const { fields, lines } = reading, ask = `Ask ${supplier.name} for a corrected invoice.`;
  const read = (f) => (fields[f] ? cents(fields[f].value) : undefined);
  const compare = (code, what, counted, written) => {
    const gap = written - counted;
    sums.push(`${what}: adds up to ${dollars(counted)}, invoice says ${dollars(written)}${gap ? `, difference ${dollars(gap)}` : ", agrees"}`);
    if (gap) problems.push({ code, why: `${what}: I get ${dollars(counted)}. The invoice says ${dollars(written)}. The difference is ${dollars(gap)}.`, ask });
  };
  if (!lines.length) problems.push({ code: "no_lines", why: "I found no item lines to add up.", ask: "Read it yourself, or ask for an itemized invoice." });
  let whole = lines.length > 0 && reading.problems.length === 0;
  for (const l of lines) {
    if ([l.quantity, l.unit_price, l.amount].includes(undefined)) { whole = false; continue; }
    if (l.quantity * l.unit_price !== l.amount) compare("line_wrong", `Line ${l.line}, ${l.quantity} x ${dollars(l.unit_price)}`, l.quantity * l.unit_price, l.amount);
  }
  if (!whole) { sums.push("Not added up, because an item line has a gap in it."); return { problems, sums }; }

  const goods = lines.reduce((n, l) => n + l.amount, 0);
  if (read("subtotal") === undefined && !reading.notes.subtotal) sums.push(`No subtotal on the page. The item lines add up to ${dollars(goods)}`);
  if (read("subtotal") !== undefined) compare("subtotal_wrong", "Item lines", goods, read("subtotal"));
  const due = percentOf(goods, supplier.tax_percent);
  if (read("tax") !== undefined) compare("tax_wrong", `Tax at ${supplier.tax_percent || "0"}%`, due, read("tax"));
  else if (due) problems.push({ code: "missing", why: `Tax: ${reading.notes.tax || `I expected ${supplier.tax_percent}%, and I can't find a line that gives the tax by itself`}.`, ask });
  if (read("total") !== undefined && (read("tax") !== undefined || !due)) compare("total_wrong", "Items plus tax", goods + (read("tax") || 0), read("total"));
  return { problems, sums };
}

// Control totals: every message and every cent that went in must come out in exactly one pile.
export function controlTotals(messages, items, written) {
  const sum = (rows) => rows.reduce((n, r) => n + (r.total ? cents(r.total) : 0), 0);
  const piles = Object.fromEntries(["ready", "hold", "not_a_bill", "done"].map((d) => { const rows = items.filter((i) => i.decision === d); return [d, { count: rows.length, cents: sum(rows) }]; }));
  const count = Object.values(piles).reduce((n, p) => n + p.count, 0), money = Object.values(piles).reduce((n, p) => n + p.cents, 0);
  const lost = messages.filter((m) => !items.some((i) => i.message === m.id)).map((m) => m.id);
  const ok = !lost.length && count === items.length && written.length === items.length && sum(written) === money && sum(items) === money;
  return { ok, piles, count, cents: money, lost, no_total: items.filter((i) => i.decision !== "not_a_bill" && !i.total).map((i) => i.item) };
}
