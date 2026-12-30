// Step 3. Compare with your own records: supplier, order, delivery, and bills you already have.
import { readDay } from "./read.mjs";
import { cents, dollars, wholeNumber } from "./money.mjs";

// RW-298, RW 298, rw298 and RW-0298 are the same bill.
export const sameNumber = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, " ").replace(/([A-Z])(?=\d)/g, "$1 ").replace(/(\d)(?=[A-Z])/g, "$1 ").split(" ").filter(Boolean).map((p) => p.replace(/^0+(?=\d)/, "")).join("");
// The same number in disguise: C-2O70 with a letter O, C-2070-2, C-2070A, INV-C-2070. An honest next number, C-2071, isn't one.
const parts = (s) => String(s).normalize("NFKC").toUpperCase().match(/[A-Z]+|\d+/g)?.map((p) => p.replace(/^0+(?=\d)/, "")) || [];
const digitsFor = (s) => { let t = String(s).normalize("NFKC").toUpperCase(); for (let i = 0; i < 3; i++) t = t.replace(/(?<=\d[^A-Z0-9]?)O|O(?=\d)/g, "0").replace(/(?<=\d)[IL](?=\d|$)|(?<=\d)[IL]\b/g, "1").replace(/(?<=\d)S(?=\d|$)/g, "5").replace(/(?<=\d)B(?=\d|$)/g, "8").replace(/(?<=\d)Z(?=\d|$)/g, "2"); return t; };
const inside = (a, b) => a.some((p) => /\d{3}|^\d+$/.test(p) && (p.length > 2 || a.length > 1)) && b.some((_, i) => a.every((p, n) => p === b[i + n]));
export const nearNumber = (a, b) => [String, digitsFor].some((f) => { const [x, y] = [parts(f(a)), parts(f(b))]; return x.length && y.length && (inside(x, y) || inside(y, x)); });
const samePo = (a, b) => sameNumber(a) === sameNumber(b);
const wordsIn = (s) => (s.toLowerCase().replace(/['’]s\b/g, "").match(/[a-z0-9]+/g) || []).map((w) => w.replace(/(?<=.{3})s$/, ""));
const plain = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

// What a bill was for, kept short: "ROPE-50 x3; CLEAT-S x30". It's how the next part of an order knows what's left.
export const linesOf = (lines) => lines.filter((l) => l.code && l.quantity !== undefined).map((l) => `${l.code} x${l.quantity}`).join("; ");
const countOf = (text, code) => String(text || "").split("; ").map((x) => /^(.+) x(\d+)$/.exec(x)).filter((m) => m?.[1] === code).reduce((n, m) => n + Number(m[2]), 0);
// Is this bill the one somebody put aside, or like it? The same signs that find a duplicate, against a bill nobody will pay. It says which sign.
export function likeAside(bill, gone) {
  const no = bill.invoice_no, old = gone.invoice_no, sameTotal = Boolean(bill.total && gone.total) && cents(bill.total) === cents(gone.total);
  if (no && old && sameNumber(no) === sameNumber(old)) return { sign: "the same number", number: true };
  if (no && old && nearNumber(old, no)) return { sign: "nearly the same number" };
  if (bill.po && gone.po) {
    if (!samePo(bill.po, gone.po)) return null;
    if (!linesOf(gone.lines)) return { sign: `the same order, ${bill.po}, and I can't tell what that one was for` };
    return linesOf(bill.lines) === linesOf(gone.lines) ? { sign: `the same things on the same order, ${bill.po}` } : sameTotal ? { sign: `the same amount on the same order, ${bill.po}` } : null;
  }
  // The rent is the same every month. In another month, that can be remembered.
  return sameTotal ? { sign: "the same amount", again: Boolean(bill.date && gone.date) && bill.date.slice(0, 7) !== gone.date.slice(0, 7) } : null;
}
// An account, and nothing else: digits, or an IBAN, with or without a mask. "9999 (was 4417)" isn't one.
const plainAccount = (v) => /^[*xX•.\s-]*([A-Z]{2}\d{2}[A-Z0-9 ]+|[\d -]+|[A-Za-z0-9]{4})$/.test(v);

// `billed` is every bill you already have: the ledger, the register, and earlier ones in this batch.
export function matchInvoice(reading, { supplier, orders, deliveries, billed, policy, notes = [], call = `Call ${supplier.name}, on a number you had before this.` }) {
  // `answer` is there when a person may settle it. It holds the exact thing they'd be saying yes to.
  const problems = [], add = (code, why, ask, answer) => problems.push({ code, why, ask, ...(answer ? { answer } : {}) });
  const { fields, lines, source } = reading;
  const names = [supplier.name, ...supplier.other_names.split(";")].map(plain).filter(Boolean);
  if (!names.some((n) => plain(source.join(" ")).includes(n))) add("wrong_name", `The invoice doesn't have the name ${supplier.name} on it.`, call);
  if (fields.currency && fields.currency.value.toUpperCase() !== policy.currency) add("currency", `It's in ${fields.currency.value}. This kit only adds ${policy.currency}.`, "Handle this one by hand.");

  const bank = fields.bank && fields.bank.value.replace(/[^A-Za-z0-9]/g, "").slice(-4);
  const wrote = fields.bank?.value || "";
  if (!supplier.bank_ending) add("bank_change", `You have no account on file for ${supplier.name}, so there's nothing to compare this bill with.`, `${call} Then two people write the ending in suppliers.csv.`);
  else if (wrote && !plainAccount(wrote)) add("bank_change", `The account line says "${wrote}", and that's more than an account number.`, call);
  else if (reading.clash.includes("bank") || (bank && bank !== supplier.bank_ending)) add("bank_change", `The invoice asks for an account${bank ? ` ending ${bank}` : ""}. Your records say ${supplier.bank_ending}.`, call);
  else if (!bank && !reading.notes.bank) notes.push(`The bill names no account. Pay the one in your records, ending ${supplier.bank_ending}, and no other`);

  const total = fields.total && cents(fields.total.value);
  const mine = billed.filter((b) => b.supplier_id === supplier.supplier_id);
  const again = fields.invoice_no && mine.find((b) => sameNumber(b.invoice_no) === sameNumber(fields.invoice_no.value));
  if (again) {
    add("duplicate", `Invoice ${fields.invoice_no.value} is already here: ${again.where}, for ${again.total}.`, "Don't enter it again. If the amounts differ, ask why.");
    return problems;
  }

  const like = fields.invoice_no && mine.find((b) => nearNumber(b.invoice_no, fields.invoice_no.value));
  if (like) add("looks_same", `${fields.invoice_no.value} is nearly the same number as ${like.invoice_no}: ${like.where}, for ${like.total}.`, "Put the two side by side. If this really is a new bill, a named person can say so.", { words: [`${fields.invoice_no.value} is a new bill, not ${like.invoice_no} again`] });

  if (!fields.po) {
    if (reading.notes.po) add("missing", `Order number: ${reading.notes.po}`, "Ask whoever ordered it.");
    else if (!supplier.no_po_up_to) add("no_po", "There's no order number on it.", "Ask who ordered it and who agreed the price. Don't guess the order.");
    else if (total !== undefined && total > cents(supplier.no_po_up_to)) add("no_po", `Over the ${supplier.no_po_up_to} this supplier may bill without an order.`, "Ask who ordered it.");
    const twins = total === undefined ? [] : mine.filter((b) => b.total && cents(b.total) === total), month = readDay(fields.date?.value).slice(0, 7), twin = twins[0];
    // "The rent is always the same" can be remembered. It never covers two bills dated in one month.
    if (twin) add("same_amount", `${twin.invoice_no}${twin.invoice_date ? `, dated ${twin.invoice_date},` : ""} from the same supplier is for the same amount: ${twin.where}.`, "Put the two side by side. If both are real, a named person can say so.", { words: [`same amount ${dollars(total)}`], again: Boolean(month) && twins.every((b) => readDay(b.invoice_date).slice(0, 7) !== month) });
    return problems;
  }

  const po = fields.po.value, order = orders.filter((o) => samePo(o.po, po));
  if (!order.length) add("no_such_po", `${po} isn't in your orders.`, "Ask who ordered it.");
  else if (order.some((o) => o.supplier_id !== supplier.supplier_id)) add("wrong_po", `${po} belongs to a different supplier.`, `Ask ${supplier.name} which order they mean.`);
  else {
    const before = mine.filter((b) => b.po && samePo(b.po, po)), blind = before.find((b) => !b.lines);
    if (blind) add("po_billed", `${po} was already billed on ${blind.invoice_no}: ${blind.where}. I don't know what that bill was for.`, "Look at the old bill. If this one is for the rest of the order, a named person can say so.", { words: [`${po} was billed on ${blind.invoice_no}, and ${fields.invoice_no?.value} is for the rest`] });
    // No code on the line, so go by the name. Exactly one thing on the order has to fit.
    for (const l of lines.filter((l) => !l.code && l.item)) { const said = wordsIn(l.item), fits = order.filter((x) => wordsIn(x.item).every((w) => said.includes(w))); if (fits.length === 1) l.code = fits[0].code; }
    const twin = !like && lines.length && before.find((b) => b.lines && b.lines === linesOf(lines));
    if (twin) add("looks_same", `It's for the same things on the same order as ${twin.invoice_no}: ${twin.where}.`, "Put the two side by side. If both are real, a named person can say so.", { words: [`${fields.invoice_no?.value} and ${twin.invoice_no} are two real bills on ${po}`] });
    const wanted = new Map();
    for (const l of lines) {
      const o = order.find((x) => l.code && x.code === l.code);
      if (!o) { add("not_ordered", `Line ${l.line}: ${l.code || l.item || "an item"} isn't on ${po}.`, "Ask who ordered it."); continue; }
      if (l.unit_price !== undefined && l.unit_price !== cents(o.unit_price)) add("price", `Line ${l.line}: ${l.code} is billed at ${dollars(l.unit_price)}. The order says ${o.unit_price}.`, `Ask ${supplier.name} for a corrected invoice.`);
      if (l.quantity !== undefined) wanted.set(l.code, (wanted.get(l.code) || 0) + l.quantity);
    }
    for (const [code, n] of wanted) {
      const ordered = order.filter((o) => o.code === code).reduce((t, o) => t + wholeNumber(o.quantity), 0);
      const got = deliveries.filter((d) => samePo(d.po, po) && d.code === code).reduce((t, d) => t + wholeNumber(d.received), 0);
      const earlier = before.reduce((t, b) => t + countOf(b.lines, code), 0), all = n + earlier, so = earlier ? `billed ${n} here and ${earlier} before, on ${before.map((b) => b.invoice_no).join(" and ")}. That's ${all}` : `billed ${n}`;
      if (earlier || all < ordered) notes.push(`${po}, ${code}: ${so}, of ${ordered} ordered`);
      if (all > ordered) add("too_many", `${code}: ${so}, ordered ${ordered}.`, "Ask who agreed to more.");
      if (!policy.no_delivery_needed.includes(code) && all > got) add("short_delivery", `${code}: ${so}, received ${got}.`, "Ask whoever checked the delivery. Then ask the supplier.");
    }
  }
  return problems;
}
