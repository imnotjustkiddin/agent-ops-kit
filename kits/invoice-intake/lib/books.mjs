// The money desk's rules. Match payments to the bank, sort every line, close a month.
// Nothing in this file opens a message, and nothing in it can pay. All sums are in whole cents.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { readCsv, toCsv } from "./csv.mjs";
import { cents, dollars, signed } from "./money.mjs";
import { moneyFile } from "./desks.mjs";
import { writeSafely } from "./register.mjs";
import { lane, record, outcome } from "./spine.mjs";

export const TABLES = {
  "payments.csv": ["pay_id", "item", "supplier_id", "invoice_no", "amount", "paid_on", "paid_by"],
  "answers.csv": ["ref", "kind", "value", "why", "makes_rule", "bank_text", "by", "on"],
  "closes.csv": ["month", "closed_on", "by", "bank_end", "books_end", "not_cleared", "lines", "mark"],
  "obligations.csv": ["id", "what", "due", "amount", "who", "done_on", "proof"],
  "alerts.csv": ["id", "tier", "on"],
  "snapshots.csv": ["date", "source", "state", "amount", "as_of", "why"],
};
const no = (why) => { throw new Error(why); };
const day = (s) => Date.parse(`${s}T00:00:00Z`) / 864e5;
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const daysBetween = (a, b) => day(b) - day(a);
export const addDays = (s, n) => new Date((day(s) + n) * 864e5).toISOString().slice(0, 10);
const nextMonth = (m) => { const [y, n] = m.split("-").map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`; };
const lastDay = (m) => addDays(`${nextMonth(m)}-01`, -1);
export const monthName = (m) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const tidy = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

/** `handoff` is where the mail desk leaves register.csv and waiting.csv. That's all it leaves. */
export function openBooks({ folder, handoff = {}, bank, today }) {
  if (!isDay(today)) no(`"${today}" isn't a date I can read. Write it like 2027-01-04.`);
  const read = (name, need, from = folder) => { const f = moneyFile(from, name); return fs.existsSync(f) ? readCsv(f, need) : []; };
  const must = (name, need) => readCsv(moneyFile(folder, name), need);
  const start = JSON.parse(fs.readFileSync(moneyFile(folder, "start.json"), "utf8"));
  const bills = [...read("earlier-bills.csv", ["item", "supplier_id", "invoice_no", "total", "approved_by"]).map((x) => ({ ...x, earlier: true })), ...(handoff.register ? read("register.csv", ["item", "supplier_id", "invoice_no", "total", "approved_by"], handoff.register) : [])];
  const b = {
    folder, today, start, bills, bankLines: (m) => bank.lines(folder, m),
    payList: handoff.waiting ? read("pay-list.csv", ["item", "supplier_id", "invoice_no", "total", "state", "checked_on"], handoff.waiting) : [],
    waiting: handoff.waiting ? read("waiting.csv", ["item", "supplier_id", "invoice_no", "total", "state", "reason"], handoff.waiting) : [],
    payees: must("payees.csv", ["supplier_id", "name", "bank_text", "category", "terms_days"]), map: must("category-map.csv", ["bank_text", "direction", "category"]),
    statements: read("statements.csv", ["month", "opening", "closing"]), balances: read("balances.csv", ["source", "date", "amount"]),
    ...Object.fromEntries(Object.entries(TABLES).map(([f, c]) => [f.replace(".csv", ""), read(f, c)])),
  };
  for (const [rows, key, file] of [[bills, "item", "the approved bills"], [b.payments, "pay_id", "payments.csv"], [b.payees, "supplier_id", "payees.csv"], [b.obligations, "id", "obligations.csv"]]) {
    const ids = rows.map((r) => r[key]), twice = ids.find((x, i) => ids.indexOf(x) !== i);
    if (twice !== undefined) no(`"${twice}" is in ${file} twice. Each row needs its own ${key}.`);
  }
  return b;
}
export const save = (b, file, rows) => { writeSafely(moneyFile(b.folder, file), toCsv(rows, TABLES[file])); b[file.replace(".csv", "")] = rows; };

export const categories = (b) => [...new Set([...b.map.map((m) => m.category), ...b.payees.map((p) => p.category)])].filter(Boolean).sort();
// What people taught it. The newest rule for a bank text wins, and the older one stays in the file.
// `asOf` keeps a closed month as it was on the day it closed, whatever people teach later.
export const rules = (b, asOf = "9999") => Object.values(Object.fromEntries(b.answers.filter((a) => a.makes_rule === "yes" && a.on <= asOf).map((a) => [tidy(a.bank_text), a])));

// Every set of two to six payments that adds up to one amount. It stops at two sets, because two is already a question.
function lump(list, want) {
  const found = [], walk = (at, sum, got) => { if (found.length > 1) return; if (sum === want && got.length > 1) { found.push(got); return; } if (sum >= want || got.length === 6) return; for (let i = at; i < Math.min(list.length, 20); i++) walk(i + 1, sum + cents(list[i].amount), [...got, list[i]]); };
  walk(0, 0, []); return found;
}

/** Sort every bank line from the first month up to this one. A line is matched, sorted, answered or a question. */
export function sortLines(b, upTo) {
  const gone = new Map(), asked = new Set(), out = [], side = new Map();
  // What's still to come out of each payment. A part payment takes some of it, and the rest goes on waiting.
  const take = (p) => gone.set(p.pay_id, (gone.get(p.pay_id) || 0) + cents(p.amount)), open = () => b.payments.map((p) => ({ ...p, amount: dollars(cents(p.amount) - (gone.get(p.pay_id) || 0)) })).filter((p) => cents(p.amount) > 0);
  // Which way the money went on the line a rule came from. A rule about money going out says nothing about money coming in.
  for (let m = b.start.first_month; m <= upTo; m = nextMonth(m)) for (const l of b.bankLines(m) || []) side.set(l.id, Boolean(l.out));
  for (let m = b.start.first_month; m <= upTo; m = nextMonth(m)) {
    const learned = rules(b, b.closes.find((c) => c.month === m)?.closed_on);
    for (const l of b.bankLines(m) || []) {
      const amount = l.out ? -cents(l.out) : l.in ? cents(l.in) : no(`${l.id} in ${m} has no amount in or out.`);
      if (l.in && l.out) no(`${l.id} in ${m} has money in and money out on one line.`);
      if (!isDay(l.date) || !l.date.startsWith(m)) no(`${l.id} is dated "${l.date}", and it's in the file for ${m}.`);
      if (out.some((x) => x.id === l.id)) no(`Bank line ${l.id} is there twice. Download that month again.`);
      const line = { ...l, amount, month: m }, here = open(), own = b.answers.filter((a) => a.ref === l.id).at(-1), rule = learned.find((a) => tidy(a.bank_text) === tidy(l.text) && (side.get(a.ref) ?? amount < 0) === amount < 0);
      const done = (how, more) => out.push({ ...line, how, by: own ? own.by : rule && more.taught ? rule.by : "", ...more });
      const ask = (code, why, idea) => out.push({ ...line, how: "question", code, why, idea });
      const payeeId = own?.kind === "payee" ? own.value : b.payees.find((p) => ` ${tidy(l.text)} `.includes(` ${tidy(p.bank_text)} `))?.supplier_id || (rule?.kind === "payee" ? rule.value : "");
      // A payment fits when the amount is the same to the cent and the dates make sense. The name decides whose it is.
      const fits = here.filter((p) => cents(p.amount) === -amount && daysBetween(p.paid_on, l.date) >= 0 && daysBetween(p.paid_on, l.date) <= b.start.clears_within_days);

      // One transfer that settled several bills. A person named them, and they have to add up to the cent.
      if (own?.kind === "payments") {
        const pays = own.value.split("; ").map((id) => here.find((p) => p.pay_id === id));
        if (pays.every(Boolean) && pays.reduce((n, p) => n + cents(p.amount), 0) === -amount) { pays.forEach(take); done("answered", { pay: pays[0], pays, category: b.payees.find((p) => p.supplier_id === pays[0].supplier_id)?.category }); continue; }
      }
      // Part of a payment, or a payment and a bank fee. A person said which, and why. It ties to that exact amount.
      if (own?.kind === "part" || own?.kind === "rest") {
        const [ids, much, rest] = own.value.split(" + "), pays = ids.split("; ").map((id) => here.find((p) => p.pay_id === id)), sum = pays.every(Boolean) ? pays.reduce((n, p) => n + cents(p.amount), 0) : 0;
        const category = b.payees.find((p) => p.supplier_id === pays[0]?.supplier_id)?.category;
        if (own.kind === "part" && sum > -amount && cents(much) === -amount) { const some = { ...pays[0], amount: dollars(-amount) }; take(some); done("answered", { pay: some, category, said: own.why }); continue; }
        if (sum && own.kind === "rest" && signed(much) === amount + sum) { pays.forEach(take); done("answered", { pay: pays[0], pays, category, rest: { cents: amount + sum, category: rest }, said: own.why }); continue; }
      }
      if (own?.kind === "category") { done("answered", { category: own.value }); continue; }
      if (payeeId && amount < 0) {
        // A slow cheque: the right name and amount, too many days later. It fits only when a person says so for this line.
        const slow = here.find((p) => p.supplier_id === payeeId && cents(p.amount) === -amount && daysBetween(p.paid_on, l.date) > b.start.clears_within_days);
        const pay = fits.find((p) => p.supplier_id === payeeId) || (own?.kind === "payee" ? slow : undefined), who = b.payees.find((p) => p.supplier_id === payeeId);
        const same = fits.filter((p) => p.supplier_id === payeeId), theirs = here.filter((p) => p.supplier_id === payeeId && daysBetween(p.paid_on, l.date) >= 0 && daysBetween(p.paid_on, l.date) <= b.start.clears_within_days);
        const sums = lump(theirs, -amount), near = theirs[0], tell = (list) => `If that's right: node books.mjs teach --line ${l.id} --payments ${list.map((p) => p.pay_id).join(",")}`;
        if (same.length > 1) ask("which", `${who.name} was paid ${dollars(-amount)}, and ${same.map((p) => `${p.pay_id} (${p.invoice_no})`).join(" and ")} are both for that amount.`, `Look at the reference at the bank. ${tell(same.slice(0, 1))}`);
        else if (pay) { take(pay); done(own ? "answered" : "matched", { pay, category: who.category, taught: !own && rule?.kind === "payee" ? rule.ref : "" }); }
        else if (slow && asked.add(slow.pay_id)) ask("slow", `${who?.name || payeeId} was paid ${dollars(-amount)}. ${slow.pay_id} is for that amount, and it was written down ${daysBetween(slow.paid_on, l.date)} days earlier.`, `If it's the same payment: node books.mjs teach --line ${l.id} --payee ${payeeId} --once`);
        else if (sums.length === 1) ask("lump", `${who.name} was paid ${dollars(-amount)} in one go. ${sums[0].map((p) => `${p.pay_id} (${p.amount})`).join(" and ")} add up to that.`, tell(sums[0]));
        else if (sums.length) ask("lump", `${who.name} was paid ${dollars(-amount)} in one go, and more than one set of payments adds up to that.`, `Find out which bills it was for. Then: node books.mjs teach --line ${l.id} --payments P-...,P-...`);
        else if (near) ask("no_payment", `${who.name} was paid ${dollars(-amount)}. The payment written down is ${near.pay_id}, for ${near.amount}. That's ${dollars(Math.abs(cents(near.amount) + amount))} ${cents(near.amount) > -amount ? "more" : "less"} than the bank says.`, `Ask whoever paid. ${cents(near.amount) > -amount ? `If the rest is still to come: node books.mjs teach --line ${l.id} --payments ${near.pay_id} --part --why "..."` : "It may be another bill paid twice, so look for that first"}. If the difference is a bank fee or something like it: node books.mjs teach --line ${l.id} --payments ${near.pay_id} --rest "Bank charges" --why "..."`);
        else ask("no_payment", `${who?.name || payeeId} was paid ${dollars(-amount)}, and nobody wrote that payment down.`, "Find out who paid it. It may be the same bill paid twice.");
        continue;
      }
      const known = b.map.find((c) => c.bank_text && c.direction === (amount > 0 ? "in" : "out") && tidy(l.text) === tidy(c.bank_text));
      if (known) { done("sorted", { category: known.category }); continue; }
      if (rule?.kind === "category") { done("sorted", { category: rule.value, taught: rule.ref }); continue; }
      if (fits.length === 1 && asked.add(fits[0].pay_id)) ask("name", `"${l.text}" isn't a name I know. The amount fits ${fits[0].pay_id}, ${b.payees.find((p) => p.supplier_id === fits[0].supplier_id)?.name}.`, `If that's right: node books.mjs teach --line ${l.id} --payee ${fits[0].supplier_id}`);
      else ask("UNKNOWN", `"${l.text}", ${dollars(Math.abs(amount))} ${amount < 0 ? "out" : "in"}. It isn't on the map, so it's UNKNOWN.`, "Ask whoever has the receipt. Don't guess the category.");
    }
  }
  return { lines: out, uncleared: open().filter((p) => !asked.has(p.pay_id) && p.paid_on <= lastDay(upTo)) };
}

const paysTo = (b, l, id) => { const p = b.payees.find((p) => p.supplier_id === id); return Boolean(p?.bank_text) && ` ${tidy(l.text)} `.includes(` ${tidy(p.bank_text)} `); };

/** Everything the close of one month rests on, and every reason it can't happen yet. */
export function closeCheck(b, month) {
  const stop = [], prev = b.closes.filter((c) => c.month < month).at(-1);
  const st = b.statements.find((s) => s.month === month), raw = b.bankLines(month);
  if (raw === null) return { month, stop: [`The bank is unread for ${monthName(month)}. There's no file for it.`], lines: [], uncleared: [] };
  if (!st) return { month, stop: [`statements.csv has no row for ${monthName(month)}. Copy the opening and closing balance from the bank's own statement.`], lines: [], uncleared: [] };
  const { lines: all, uncleared } = sortLines(b, month), lines = all.filter((l) => l.month === month);
  const opening = signed(st.opening), closing = signed(st.closing), moved = lines.reduce((n, l) => n + l.amount, 0);
  if (prev && signed(prev.bank_end) !== opening) stop.push(`The statement opens at ${dollars(opening)}, and ${monthName(prev.month)} closed at ${prev.bank_end}.`);
  if (opening + moved !== closing) stop.push(`The bank lines don't add up to the statement. They're ${dollars(closing - opening - moved)} away, so a line is missing or there twice.`);
  for (const q of lines.filter((l) => l.how === "question")) stop.push(`${q.id}: ${q.why}`);
  // A supplier's line put in a category, while a payment to them is still waiting, counts the same money twice.
  for (const l of lines.filter((l) => l.how === "answered" && !l.pay && l.amount < 0)) { const p = uncleared.find((p) => p.paid_on <= l.date && paysTo(b, l, p.supplier_id)); if (p) stop.push(`${l.id} is a payment to a supplier, and it was put in a category while ${p.pay_id} is still waiting for the bank. Name the payments it settled with teach --payments.`); }
  // "It arrives in January" is a good reason in December. By February it needs a new one.
  const reasons = ({ pay_id, paid_on }) => b.answers.filter((a) => a.ref === pay_id && a.kind === "why" && (a.on > lastDay(month) || daysBetween(paid_on, lastDay(month)) <= b.start.clears_within_days)).at(-1);
  for (const p of uncleared) if (!reasons(p)) stop.push(`${p.pay_id}, ${p.amount}, was paid on ${p.paid_on} and hasn't reached the bank. Nobody has said why.`);

  // Our own books, built from our own records: what came in, less what we wrote down as paid.
  const paid = b.payments.filter((p) => p.paid_on.startsWith(month)).reduce((n, p) => n + cents(p.amount), 0);
  const direct = lines.filter((l) => l.how !== "question").reduce((n, l) => n + (l.rest ? l.rest.cents : l.pay ? 0 : l.amount), 0);
  // Payments written before the first month hadn't left the bank yet, so the books start that much lower.
  const early = b.payments.filter((p) => p.paid_on < `${month}-01`).reduce((n, p) => n + cents(p.amount), 0);
  const booksStart = prev ? signed(prev.books_end) : opening - early, booksEnd = booksStart + direct - paid;
  const waiting = uncleared.reduce((n, p) => n + cents(p.amount), 0), left = closing - booksEnd - waiting;
  if (left && !stop.length) stop.push(`${dollars(left)} is left over, and I can't say why.`);
  return { month, stop, lines, uncleared: uncleared.map((p) => ({ ...p, reason: reasons(p) })), opening, closing, booksEnd, waiting, left };
}

const mark = (b, month) => createHash("sha256").update(JSON.stringify([b.bankLines(month), b.payments.filter((p) => p.paid_on <= lastDay(month)), b.statements.find((s) => s.month === month)])).digest("hex").slice(0, 16);
export const changedSinceClose = (b) => b.closes.filter((c) => c.mark !== mark(b, c.month)).map((c) => c.month);
export const openMonth = (b) => (b.closes.length ? nextMonth(b.closes.at(-1).month) : b.start.first_month);

export function close(b, { month, name }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) no("Say which month, with --month 2026-12.");
  if (b.closes.some((c) => c.month === month)) return { again: true, ...closeCheck(b, month) };
  if (!b.start.closers.includes(name)) no(`Not closed. ${name || "Nobody"} can't close a month. In start.json, these people can: ${b.start.closers.join(", ")}. Whoever pays isn't on that list, on purpose.`);
  const bad = changedSinceClose(b);
  if (bad.length) no(`Not closed. ${monthName(bad[0])} was closed, and its numbers have changed since. Find out who changed them.`);
  if (month !== openMonth(b)) no(`Not closed. ${monthName(openMonth(b))} is still open. Close the oldest month first.`);
  if (b.today <= lastDay(month)) no(`Not closed. ${monthName(month)} isn't over.`);
  const c = closeCheck(b, month);
  if (c.stop.length) no(`Not closed. ${c.stop.length} ${c.stop.length === 1 ? "thing" : "things"} to settle in ${monthName(month)}:\n${c.stop.map((s) => `  - ${s}`).join("\n")}`);
  save(b, "closes.csv", [...b.closes, { month, closed_on: b.today, by: name, bank_end: dollars(c.closing), books_end: dollars(c.booksEnd), not_cleared: dollars(c.waiting), lines: c.lines.length, mark: mark(b, month) }]);
  return c;
}

/** A person's answer about one bank line or payment. As a rule, it also settles the next one like it. */
export function teach(b, { line, payee, payments, category, why, once, name, replace, part, rest }) {
  if (!name) no("Say who is answering, with --name.");
  const say = (row) => { save(b, "answers.csv", [...b.answers.filter((a) => !(a.ref === row.ref && a.kind === row.kind && a.value === row.value)), { ...row, by: name, on: b.today }]); return row; };
  if (why && !payee && !category && !payments) {
    if (!b.payments.some((p) => p.pay_id === line)) no(`${line} isn't a payment in payments.csv. A reason is only for a payment that hasn't reached the bank.`);
    if (why.trim().split(/\s+/).length < 3) no("Give a reason somebody else could check, in three words or more.");
    return say({ ref: line, kind: "why", value: "", why, makes_rule: "no", bank_text: "" });
  }
  const months = b.statements.map((s) => s.month), at = months.flatMap((m) => b.bankLines(m) || []).find((l) => l.id === line);
  if (!at) no(`I can't find a bank line called ${line || "(nothing)"}. Use --line with an id from the check.`);
  if (b.closes.some((c) => at.date.startsWith(c.month))) no(`${line} is in a month that's closed. Put the correction in the open month, with a note.`);
  if ((part || rest) && !payments) no("Say which payment it belongs to, with --payments.");
  if (payments) {
    const ids = [...new Set(payments.split(/[,;]\s*|\s+/).filter(Boolean))], others = sortLines(b, at.date.slice(0, 7)).lines.filter((l) => l.id !== line).flatMap((l) => (l.pays || (l.pay ? [l.pay] : [])).map((p) => ({ ...p, line: l.id }))), went = (id) => others.filter((p) => p.pay_id === id);
    // What's left of each payment once the other lines have had theirs.
    const list = ids.map((id) => b.payments.find((p) => p.pay_id === id) || no(`${id} isn't in payments.csv.`)).map((p) => ({ ...p, amount: dollars(cents(p.amount) - went(p.pay_id).reduce((n, o) => n + cents(o.amount), 0)) })), sum = list.reduce((n, p) => n + cents(p.amount), 0);
    if (payee || category) no("Say --payments alone. The payments already say who was paid.");
    if (new Set(list.map((p) => p.supplier_id)).size > 1) no("Those payments are to different suppliers. One bank line pays one of them.");
    const spent = list.find((p) => cents(p.amount) <= 0), whole = list.reduce((n, p) => n + cents(b.payments.find((x) => x.pay_id === p.pay_id).amount), 0);
    if (spent && (!at.out || part || rest || whole === cents(at.out))) no(`${went(spent.pay_id)[0].line} already settled one of those.`);
    const off = at.out ? cents(at.out) - sum : 0, says = `Those payments come to ${dollars(spent ? whole : sum)}. The bank line says ${at.out || "money came in"}.`;
    if (!at.out || (off && !part && !rest)) no(`${says}${at.out ? ' If the rest is still to come, add --part. If the difference is a bank fee, add --rest "Bank charges". Both need --why.' : ""}`);
    if (part || rest) {
      const cap = Math.round(Number(b.start.small_difference ?? 25) * 100), payer = list.find((p) => p.paid_by === name && b.start.works_alone !== name);
      if (part && rest) no("Say --part or --rest, and not both.");
      if (String(why || "").trim().split(/\s+/).length < 3) no("Say what you found out, in three words or more, with --why.");
      if (payer) no(`${name} made that payment, so somebody else has to explain the difference.`);
      if (part && list.length > 1) no("A part payment is part of one payment. Name one.");
      if (part && off >= 0) no(`${says} So that isn't a part of it.`);
      if (rest && !off) no(`${says} There's no difference to explain. Leave out --rest.`);
      if (rest && !categories(b).includes(rest)) no(`"${rest}" isn't one of your categories. Use one of: ${categories(b).join(", ")}.`);
      if (rest && Math.abs(off) > cap) no(`The difference is ${dollars(Math.abs(off))}, and start.json lets ${dollars(cap)} through as a fee. A bigger one may be a bill paid twice or a wrong payment. Find out first.`);
    }
    const late = list.find((p) => p.paid_on > at.date); if (late) no(`${late.pay_id} was paid after that bank line.`);
    return say({ ref: line, kind: part ? "part" : rest ? "rest" : "payments", value: `${ids.join("; ")}${part ? ` + ${dollars(cents(at.out))}` : rest ? ` + ${dollars(-off)} + ${rest}` : ""}`, why: why || "", makes_rule: "no", bank_text: at.text });
  }
  if (!payee === !category) no("Say either --payee S05 or --category \"Shop supplies\", and not both.");
  if (payee && !b.payees.some((p) => p.supplier_id === payee)) no(`${payee} isn't in payees.csv. A bank line can't add a supplier.`);
  if (category && !categories(b).includes(category)) no(`"${category}" isn't one of your categories. Use one of: ${categories(b).join(", ")}.`);
  if (category) { const p = b.payments.find((p) => p.paid_on <= at.date && paysTo(b, at, p.supplier_id) && sortLines(b, at.date.slice(0, 7)).uncleared.some((u) => u.pay_id === p.pay_id)); if (p) no(`That line is a payment to a supplier, and ${p.pay_id} is still waiting for the bank. Say which payments it settled, with --payments.`); }
  const kind = payee ? "payee" : "category", value = payee || category, old = rules(b).find((r) => tidy(r.bank_text) === tidy(at.text));
  if (!once && !replace && old && old.value !== value) no(`${old.by} taught me that "${at.text}" is ${old.value}, on ${old.on}. Add --once for this line only, or --replace to change the rule.`);
  return say({ ref: line, kind, value, why: why || "", makes_rule: once ? "no" : "yes", bank_text: at.text });
}

/** Write down a payment a person has already made at the bank. This can't make one. */
export function paid(b, { item, amount, name, on }) {
  const bill = b.bills.find((x) => x.item === item), stop = (why) => no(`Not written down. ${why}`);
  if (!bill) stop(`${item || "That bill"} isn't approved. The money desk only sees bills with a yes.`);
  if (!b.start.payers.includes(name)) stop(`${name || "Nobody"} doesn't pay bills here. In start.json, these people do: ${b.start.payers.join(", ")}.`);
  // A firm of one can't have a second person, so it gets a second day. start.json has to say so.
  const alone = b.start.works_alone === name;
  if (bill.approved_by === name && !alone) stop(`${name} approved this one, so somebody else has to pay it.`);
  const before = b.payments.find((p) => p.item === item);
  if (before) return { again: true, ...before };
  if (cents(amount) !== cents(bill.total)) stop(`You typed ${amount}. ${bill.approved_by} approved ${bill.total}.`);
  if (!isDay(on) || on > b.today) stop(`"${on}" isn't a day that has happened yet. Write it like 2026-12-11.`);
  if (b.closes.some((c) => on.startsWith(c.month))) stop(`${monthName(on.slice(0, 7))} is closed, so a payment can't be added to it. Use a day in the open month, and tell whoever closes.`);
  if (alone && bill.approved_by === name && daysBetween(bill.approved_on, on) < 1) stop(`${name} works alone, so the payment has to be on a later day than the yes. Read the bill again first.`);
  // A bill from the mail desk is paid only from a list that desk checked today. Bills you typed in yourself have no message to check.
  if (!bill.earlier) {
    const row = b.payList.find((x) => x.item === item);
    if (row?.checked_on !== b.today) stop(`The mail desk hasn't checked this yes today. Run node intake.mjs paylist first.`);
    if (row.state !== "good" || row.total !== bill.total || row.supplier_id !== bill.supplier_id) stop(`The yes for ${item} no longer counts, because the bill, the supplier's record or the date has moved on. If money has already gone out, tell ${bill.approved_by} now.`);
  }
  const row = { pay_id: `P-${item}`, item, supplier_id: bill.supplier_id, invoice_no: bill.invoice_no, amount: bill.total, paid_on: on, paid_by: name };
  save(b, "payments.csv", [...b.payments, row]);
  return row;
}

/** What's coming, at 21, 7 and 1 days. Each reminder is given once. Late ones come back every time. */
export function due(b, { quiet = false } = {}) {
  const tiers = [...b.start.remind_at_days].sort((x, y) => x - y), list = [], unknown = [];
  for (const bill of b.bills.filter((x) => !b.payments.some((p) => p.item === x.item))) {
    const who = b.payees.find((p) => p.supplier_id === bill.supplier_id);
    // The date the supplier printed wins over the days you agreed.
    if (isDay(bill.due_date)) list.push({ id: bill.item, what: `Pay ${who?.name || bill.supplier_id}, ${bill.invoice_no}`, due: bill.due_date, amount: bill.total, who: b.start.payers.join(" or ") });
    // The bill named a day, and nobody could read it. Your usual days could be weeks too late, so they aren't used.
    else if (bill.due_date === "unread") unknown.push(`${bill.item}, ${who?.name || bill.supplier_id}, ${bill.total}: the bill says when to pay, and I couldn't read it. Look at the bill, and pay by the day on it.`);
    else if (!isDay(bill.invoice_date) || !/^\d+$/.test(who?.terms_days || "")) unknown.push(`${bill.item}, ${who?.name || bill.supplier_id}: ${isDay(bill.invoice_date) ? "no payment terms in payees.csv" : "no invoice date I can read"}.`);
    else list.push({ id: bill.item, what: `Pay ${who.name}, ${bill.invoice_no}`, due: addDays(bill.invoice_date, Number(who.terms_days)), amount: bill.total, who: b.start.payers.join(" or "), usual: who.terms_days });
  }
  // A bill on hold still has a date on it. Late because nobody settled the hold is still late.
  for (const w of b.waiting.filter((w) => w.state === "hold" && w.supplier_id && !w.reason.includes("duplicate"))) {
    const who = b.payees.find((p) => p.supplier_id === w.supplier_id), on = isDay(w.due_date) ? w.due_date : isDay(w.invoice_date) && /^\d+$/.test(who?.terms_days || "") ? addDays(w.invoice_date, Number(who.terms_days)) : "";
    if (w.due_date === "unread") { unknown.push(`${w.item}, ${who?.name || w.supplier_id}: on hold, and I couldn't read when it's due. Look at the bill.`); continue; }
    if (on) list.push({ id: `hold-${w.item}`, what: `Settle the hold on ${w.item}, ${who?.name || w.supplier_id}`, due: on, amount: w.total, who: b.start.closers.join(" or ") });
  }
  for (const o of b.obligations) {
    if (o.done_on && !o.proof) unknown.push(`${o.id}, ${o.what}: marked done with no proof beside it.`);
    if (o.done_on && o.proof) continue;
    if (!isDay(o.due)) unknown.push(`${o.id}, ${o.what}: "${o.due}" isn't a date.`); else list.push(o);
  }
  const rows = list.map((o) => { const days = daysBetween(b.today, o.due); return { ...o, days, tier: days < 0 ? "late" : tiers.find((t) => days <= t) ?? "" }; }).sort((x, y) => x.days - y.days);
  const fresh = rows.filter((r) => r.tier !== "" && (r.tier === "late" || !b.alerts.some((a) => a.id === r.id && a.tier === String(r.tier))));
  if (!quiet && fresh.length) save(b, "alerts.csv", [...b.alerts, ...fresh.filter((r) => !b.alerts.some((a) => a.id === r.id && a.tier === String(r.tier))).map((r) => ({ id: r.id, tier: r.tier, on: b.today }))]);
  return { rows: rows.map((r) => ({ ...r, fresh: fresh.includes(r) })), unknown };
}
export function done(b, { id, proof, name }) {
  const o = b.obligations.find((x) => x.id === id);
  if (!o) no(`${id || "That"} isn't in obligations.csv.`);
  if (!name || !proof) no("Say who did it with --name, and give the receipt or confirmation number with --proof. Without proof it stays on the list.");
  save(b, "obligations.csv", b.obligations.map((x) => (x === o ? { ...o, who: name, done_on: b.today, proof } : x)));
  return o;
}

/** One line for each source: read today, or unread. An old number is never carried forward. */
export function snapshot(b) {
  const rows = b.start.sources.map(({ name, max_age_days }) => {
    const last = b.balances.filter((x) => x.source === name && x.date <= b.today).sort((x, y) => (x.date < y.date ? -1 : 1)).at(-1), row = { date: b.today, source: name, state: "unread", amount: "", as_of: last?.date || "", why: "" };
    if (!last) return { ...row, why: "Nobody has ever read this one." };
    const age = daysBetween(last.date, b.today);
    if (age > max_age_days) return { ...row, why: `The last reading is ${age} days old.` };
    try { return { ...row, state: "read", amount: dollars(signed(last.amount)) }; } catch (e) { return { ...row, why: e.message }; }
  });
  save(b, "snapshots.csv", [...b.snapshots.filter((s) => s.date !== b.today), ...rows]);
  return rows;
}

/** Twenty lines in a row that nobody had to correct, in months that tied, before it needs less checking. */
export function ladder(b) {
  let l = lane("sorting bank lines");
  for (const c of b.closes) for (const x of sortLines(b, c.month).lines.filter((x) => x.month === c.month)) {
    l = record(l, { item: x.id, verdict: x.how === "answered" ? "edited" : "same", at: c.closed_on });
    l = outcome(l, { item: x.id, good: true });
  }
  return l;
}
