// Step 2. Pull the fields out, and keep the line each one came from.
// A field that isn't there stays missing. Nothing in this file works out or fills in a value.
import { parseRows } from "./csv.mjs";
import { cents, wholeNumber } from "./money.mjs";

export const FIELDS = ["invoice_no", "date", "po", "subtotal", "tax", "total"];
const MONEY = ["subtotal", "tax", "total"];
// "Sales tax (6%)" is the label "sales tax". The rate itself is checked by the sum.
const plain = (s) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*\(?\d{1,2}(\.\d+)?\s?%\)?/, "").replace(/\s*:$/, "");
const lookUp = (table, word) => Object.keys(table).find((k) => table[k].includes(plain(word)));

export const splitLines = (text) => text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);

// Is this value really written on this line? "92.54" is not on a line that says "592.54".
export function onLine(value, line) {
  const v = String(value ?? "").trim();
  if (!v || !line) return false;
  for (let i = line.indexOf(v); i !== -1; i = line.indexOf(v, i + 1)) {
    const before = line.slice(0, i), after = line.slice(i + v.length);
    if (!/([A-Za-z0-9]|\d[.,]|-)$/.test(before) && !/^([A-Za-z0-9]|[.,]\d|-\w)/.test(after)) return true;
  }
  return false;
}

// A date a person would read only one way. 03/04/2026 is two different days, so it isn't read at all. 13/12/2026 is one.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function readDay(value) {
  const s = String(value ?? "").trim(), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), a = /^(\d{1,2}) ([A-Za-z]+),? (\d{4})$/.exec(s), b = /^([A-Za-z]+) (\d{1,2}),? (\d{4})$/.exec(s);
  const sl = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (sl) { const [x, y] = [Number(sl[1]), Number(sl[2])]; return x > 12 ? readDay(`${sl[3]}-${sl[2].padStart(2, "0")}-${sl[1]}`) : y > 12 || x === y ? readDay(`${sl[3]}-${sl[1].padStart(2, "0")}-${sl[2].padStart(2, "0")}`) : ""; }
  const month = (w) => (/^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i.test(w) ? MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1 : 0);
  const [y, n, d] = m ? [m[1], m[2], m[3]] : a ? [a[3], month(a[2]), a[1]] : b ? [b[3], month(b[1]), b[2]] : [];
  const day = `${y}-${String(n).padStart(2, "0")}-${String(d).padStart(2, "0")}`, at = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day ? day : "";
}
export const termDays = (value) => (/^(?:payable |due )?(?:up)?on receipt$/i.test(String(value).trim()) ? "0" : /^(?:net |within )?(\d{1,3})(?: days)?(?: (?:from|of) (?:the )?(?:invoice date|date of invoice))?$/i.exec(String(value).trim())?.[1]);

// When to pay, in a line with no label: "Net 15", "Payment due within 21 days", "Please pay by 24 December".
// The whole line has to be that and nothing else. Anything looser comes back as `seen`, so a person hears about it.
const LEAD = "(?:(?:please|kindly|make|pay|payment|payable|terms?|is|are|our|due|date|net|strictly|within|in|by|before|on|this|the|invoice|bill|balance|amount|total|full)[\\s:]+)*";
const DAYS = new RegExp(`^${LEAD}(\\d{1,3})\\s*(?:calendar )?(days?)?(?: net)?(?: (?:of|from|after) (?:the )?(?:invoice date|date of (?:the )?invoice|invoice|bill date))?$`, "i");
const NOW = new RegExp(`^${LEAD}(?:up)?on receipt(?: of (?:this |the )?(?:invoice|bill))?$`, "i"), ON = new RegExp(`^${LEAD}(\\S.*)$`, "i");
export function whenToPay(text, billed = "") {
  const t = String(text).normalize("NFKC").replace(/\s+/g, " ").replace(/[\s.!]+$/, "").trim(), near = /\b(?:net|due|pay|payable|payment|terms)\b/i.test(t);
  if (NOW.test(t)) return { days: 0 };
  const d = DAYS.exec(t);
  if (d && (d[2] ? near || /^within\b/i.test(t) : /\bnet\b/i.test(t))) return { days: Number(d[1]) };
  if (!near) return null;
  const on = /\b(?:due|pay|payable|payment)\b/i.test(t) && ON.exec(t)?.[1].replace(/(\d)(?:st|nd|rd|th)\b/i, "$1");
  if (on) {
    if (readDay(on)) return { on: readDay(on) };
    // A day with no year is the next one after the bill's own date.
    const year = Number(billed.slice(0, 4)), next = year ? [year, year + 1].map((y) => readDay(`${on} ${y}`)).find((x) => x && x >= billed) : "";
    if (next) return { on: next };
  }
  return /\b(?:due|terms)\b|\bnet\s*\d|\b(?:pay|payable|payment)\b.{0,30}\b(?:by|within|in|before|on|until|end)\b/i.test(t) && new RegExp(`\\d|\\b(?:days?|weeks?|months?|receipt|${MONTHS.join("|")}|[a-z]+day)\\b`, "i").test(t) ? { seen: true } : null;
}

export function badValue(field, value) {
  if (MONEY.includes(field)) { try { cents(value); return ""; } catch (e) { return e.message; } }
  if (field === "invoice_no" && !/^(?=.*\d)[A-Za-z0-9][A-Za-z0-9 ./-]{0,29}$/.test(value)) return `"${value}" doesn't look like an invoice number.`;
  if (field === "po" && !/^(?=.*\d)[A-Za-z0-9][A-Za-z0-9 ./-]{0,29}$/.test(value)) return `"${value}" doesn't look like an order number.`;
  if (["invoice_no", "po"].includes(field) && value.split(" ").slice(1).some((w) => !/\d/.test(w))) return `"${value}" has words in it.`;
  if (["date", "due"].includes(field) && !readDay(value)) return `"${value}" isn't a date I can read only one way.`;
  if (field === "terms" && !termDays(value)) return `"${value}" isn't a number of days.`;
  if (field === "currency" && !/^[A-Za-z]{3}$/.test(value)) return `"${value}" isn't a currency code.`;
  return "";
}

// Split a line into its label and value, or into the cells of a table.
function cut(quote, rules) {
  if (quote.includes("|")) return quote.split("|").map((c) => c.trim());
  const m = /^([^:]+):(.*)$/.exec(quote);
  if (m && lookUp(rules.labels, m[1])) return [m[1], m[2].trim()];
  const wide = quote.trim().split(/\s{2,}|\t+/);
  if (wide.length > 1) return wide;
  // "Total due 592.54", with only a space. The longest label wins, so "Invoice date" is never read as "Invoice".
  // It counts only when what follows is a value of the right kind.
  const t = quote.trim(), all = Object.entries(rules.labels).flatMap(([field, labels]) => labels.map((l) => [field, l])).sort((x, y) => y[1].length - x[1].length);
  const [field, label] = all.find(([, l]) => t.toLowerCase().startsWith(`${l} `)) || [], rest = label ? t.slice(label.length).trim() : "";
  if (label && field !== "bill_to" && (field === "bank" ? /^[*xX•.\s-]*\d[\d -]{3,}$/.test(rest) : !badValue(field, rest))) return [label, rest];
  return m ? [m[1], m[2].trim()] : [quote];
}

// `unread` is every line this file didn't understand. It's never dropped: a person sees it.
export function readInvoice(text, { rules, csv = false }) {
  const source = splitLines(text), fields = {}, notes = {}, lines = [], problems = [], unread = [];
  const clash = new Set();
  let columns = null;
  source.forEach((quote, i) => {
    if (!quote.trim()) return;
    const line = i + 1;
    let cells;
    if (csv) {
      try { cells = parseRows(quote)[0]; } catch { problems.push({ code: "unreadable_line", why: `Line ${line} has a quote mark that never closes.` }); return; }
    } else cells = cut(quote, rules);
    const leave = () => unread.push({ line, text: csv ? cells.filter(Boolean).join(" ") : quote.trim() });

    // An item can have a code like TAX. A whole row, with a count, a price and an amount in their own columns, is an item.
    const at = (name) => cells[columns?.indexOf(name)], number = (read, v) => { try { return read(v) !== undefined; } catch { return false; } };
    const row = columns && cells.length === columns.length && columns.includes("unit_price") && number(wholeNumber, at("quantity")) && number(cents, at("unit_price")) && number(cents, at("amount")) && /\p{L}/u.test(at("item") || "");
    const field = !row && cells.length > 1 && lookUp(rules.labels, cells[0]);
    if (field) {
      if (field === "bill_to" && !cells[1]) notes.bill_to = `Line ${line} says "${cells[0].trim()}" with nothing after it.`;
      const given = cells.slice(1).filter((c) => c), value = (given[0] || "").replace(field === "invoice_no" ? /^(no\.?|number|#)\s*(?=\S)/i : /^$/, "");
      if (given.length > 1) leave();   // a second value on the line is words nobody asked for
      const bad = value ? badValue(field, value) : `Line ${line} says "${cells[0].trim()}" with nothing after it.`;
      if (bad && !FIELDS.includes(field) && field !== "bank") { unread.push({ line, text: quote.trim(), bad: true }); return; }   // "Due by: end of month" isn't a day
      if (bad) { notes[field] ||= value ? `Line ${line}: ${bad}` : bad; return; }
      if (fields[field] && fields[field].value !== value) { clash.add(field); if (!FIELDS.includes(field) && field !== "bank") unread.push({ line, text: quote.trim(), bad: true }); }
      fields[field] ||= { value, line, quote, by: "rules" };
      if (clash.has(field)) notes[field] = `Lines ${fields[field].line} and ${line} give two different answers.`;
      return;
    }
    if (cells.length > 2 && cells.filter(Boolean).length > 1) {
      const found = cells.map((c) => lookUp(rules.columns, c));
      if (found.includes("quantity") && found.includes("amount")) { columns = found; cells.forEach((c, n) => { if (c && !found[n]) unread.push({ line, text: c }); }); return; }   // a heading is words too
      if (!quote.includes("|") && cells.length !== columns?.length) { leave(); return; }
      if (!columns || cells.length !== columns.length) { problems.push({ code: "unreadable_line", why: `Line ${line} looks like part of the item table, and I can't read it.` }); return; }
      cells.forEach((c, n) => { if (c && !columns[n]) unread.push({ line, text: c }); });   // a column I don't know, with something in it
      const row = Object.fromEntries(columns.map((c, n) => [c, cells[n]]).filter(([c]) => c));
      const item = { code: row.code || "", item: row.item || "", line, quote };
      for (const [name, read] of [["quantity", wholeNumber], ["unit_price", cents], ["amount", cents]]) {
        try { item[name] = read(row[name]); } catch { problems.push({ code: "missing", why: `Line ${line}: the ${name.replace("_", " ")} is ${row[name] ? `"${row[name]}"` : "empty"}, not a number.` }); }
      }
      lines.push(item);
    } else leave();
  });
  for (const f of clash) delete fields[f];
  return { source, fields, notes, clash: [...clash], lines, problems, unread };
}

// Add readings from a person or a model. They only fill a gap, and only if the value is on the line they name.
export function addReading(reading, { field, value, line, by }) {
  const no = (why) => ({ ok: false, why });
  if (!FIELDS.includes(field)) return no(`"${field}" isn't a field I accept. Use one of: ${FIELDS.join(", ")}.`);
  if (reading.fields[field]) return no(`${field} was already read from line ${reading.fields[field].line}. I kept that.`);
  const quote = reading.source[Number(line) - 1];
  if (!onLine(value, quote)) return no(`"${value}" isn't written on line ${line}. I didn't use it.`);
  const bad = badValue(field, String(value).trim());
  if (bad) return no(bad);
  reading.fields[field] = { value: String(value).trim(), line: Number(line), quote, by };
  return { ok: true };
}

// The check on every field, whoever read it: the quote is that line, and the value is in the quote.
export const unproven = (reading) => Object.entries(reading.fields).filter(([, f]) => reading.source[f.line - 1] !== f.quote || !onLine(f.value, f.quote)).map(([name]) => name);
