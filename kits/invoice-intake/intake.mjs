#!/usr/bin/env node
// Takes in supplier invoices, checks them and waits for a person. Start with START-HERE.md.
// It never sends anything, never pays anything and never connects to a live inbox or bank.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { readCsv, toCsv } from "./lib/csv.mjs";
import { cents, dollars } from "./lib/money.mjs";
import { filterMessage, checkSender, has, shared, addressesOf } from "./lib/filter.mjs";
import { readInvoice, addReading, unproven, readDay, termDays, whenToPay, FIELDS } from "./lib/read.mjs";
import { matchInvoice, likeAside, sameNumber, linesOf } from "./lib/match.mjs";
import { addUp, controlTotals } from "./lib/reconcile.mjs";
import { askModel } from "./lib/model.mjs";
import * as words from "./lib/words.mjs";
import { readRegister, checkApproval, addToRegister, withLock, writeSafely, readCleared, CLEARED, daysSince } from "./lib/register.mjs";
import { readLines, readingOf, paperOf, harmless, misquoted, KINDS, PAPERS } from "./lib/lines.mjs";
import { readAccounts, writeAccounts, checked, doubt, phoneFor, callLine, signed, signFirst, firstList, called, answered, unseen, SOURCES, FIND } from "./lib/accounts.mjs";
import { readConnections } from "./lib/desks.mjs";
import { wayOut, ASIDE } from "./lib/ways.mjs";
import { result } from "./lib/spine.mjs";
import { writeRun } from "./lib/runs.mjs";
import * as mailboxSample from "./adapters/mailbox/sample.mjs";
import * as mailboxReal from "./adapters/mailbox/connect-here.mjs";
import * as pdfSample from "./adapters/pdf/sample.mjs";
import * as pdfReal from "./adapters/pdf/connect-here.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const pick = (choice, sample, real) => { if (!["sample", "connect-here"].includes(choice)) throw new Error(`connections.json says "${choice}". Use sample or connect-here.`); return choice === "sample" ? sample : real; };
const HELP = `This is the mail desk. It can't see your bank. The whole system is in run.mjs, and START-HERE.md explains it.

  node intake.mjs fetch --folder my-intake
                                       bring in new messages from the mailbox in connections.json

  node intake.mjs run                  check every message in sample/ and write out/queue.csv and out/review.md
  node intake.mjs show --item M03      show one invoice and what's wrong with it
  node intake.mjs approve --item M01 --total 592.54 --name Nell
                                       record a yes in sample/register.csv. No money moves
  node intake.mjs clear --item M10 --code unread_words --why "Asked Gus" --name Tess
                                       a named person settles one question on one bill. Somebody else approves it.
                                       --every-time remembers it for this supplier. --called 555-0111 for anything
                                       about paying: the supplier's number in suppliers.csv, after you've called it
  node intake.mjs clear --item M05 --code put_aside --why "A second copy" --name Tess
                                       a named person puts a held paper aside, unpaid. This works for any hold
  node intake.mjs account --supplier S01 --ending 8814 --called 555-0111 --why "Ivo read it out" --name Tess
                                       a named person called about an account. No bill can use one without this
  node intake.mjs account --first-list --name Gus
                                       once, at the start: the owner signs for the accounts already known
  node intake.mjs account --supplier S09 --ending 6203 --called 555-0190 --found website --why "..." --name Tess
                                       a new supplier. --found says where the number came from: website, contract or person
  node intake.mjs account --supplier S11 --same-as S05 --answer no --called 555-0115 --why "..." --name Gus
                                       the owner's answer, when a new row looks like a supplier you have
  node intake.mjs paylist              on the day somebody pays: check every yes again, and write out/pay-list.csv
  node intake.mjs test                 compare the results with sample/answers.csv

Extras:
  --folder my-intake   use another folder with your own messages, suppliers and orders
  --out my-out         write the results in another folder (normally out, beside intake.mjs)
  --today 2026-12-07   use this date and not today's
  --model NAME         let a model on your computer look for missing fields (see START-HERE.md)`;

export function readSetup(folder) {
  const json = (f) => {
    const own = path.join(folder, f);
    try { return JSON.parse(fs.readFileSync(fs.existsSync(own) ? own : path.join(HERE, f), "utf8")); }
    catch (e) { throw new Error(`${f} can't be read: ${e.message}. A missing comma or quote mark is the usual cause.`); }
  };
  const table = (f, columns) => readCsv(path.join(folder, f), columns);
  const setup = {
    folder, policy: json("policy.json"), rules: json("rules.json"),
    messages: table("messages.csv", ["id", "received", "from_name", "from", "subject", "body", "attachments"]),
    suppliers: table("suppliers.csv", ["supplier_id", "name", "other_names", "email_domain", "bank_ending", "phone", "tax_percent", "no_po_up_to"]),
    orders: table("orders.csv", ["po", "supplier_id", "code", "item", "quantity", "unit_price"]),
    deliveries: table("deliveries.csv", ["po", "code", "received"]),
    ledger: table("ledger.csv", ["supplier_id", "invoice_no", "po", "total"]),
    readings: fs.existsSync(path.join(folder, "readings.csv")) ? table("readings.csv", ["item", "field", "value", "line", "read_by"]) : [],
    cleared: readCleared(folder), accounts: readAccounts(folder), lines: readLines(folder),
  };
  for (const [rows, key, file] of [[setup.messages, "id", "messages.csv"], [setup.suppliers, "supplier_id", "suppliers.csv"]]) {
    const ids = rows.map((r) => r[key]), bad = ids.find((id, i) => !/^[A-Za-z0-9-]{1,40}$/.test(id) || ids.indexOf(id) !== i);
    if (bad !== undefined) throw new Error(`Every row in ${file} needs its own ${key}, made of letters and numbers. ${bad ? `Check "${bad}".` : "One is empty."}`);
  }
  // Check your own records first, so a typing mistake there can't turn into a wrong answer about a supplier.
  const amount = (value, file, who) => { try { cents(value); } catch (e) { throw new Error(`${file}, ${who}: ${e.message}`); } };
  for (const s of setup.suppliers) {
    if (!addressesOf(s).length || addressesOf(s).some((a) => !/^([^@\s]+@)?[^@\s]+\.[^@\s]+$/.test(a))) throw new Error(`suppliers.csv, ${s.supplier_id}: email_domain should look like cedarpaddles.example, or be a whole address if they use Gmail or something like it.`);
    if (s.bank_ending && !/^[A-Za-z0-9]{4}$/.test(s.bank_ending)) throw new Error(`suppliers.csv, ${s.supplier_id}: bank_ending should be the last 4 characters. A spreadsheet may have removed a zero from the front.`);
    amount(s.tax_percent || "0", "suppliers.csv", s.supplier_id); amount(s.no_po_up_to || "0", "suppliers.csv", s.supplier_id);
  }
  for (const o of setup.orders) amount(o.unit_price, "orders.csv", o.po);
  for (const l of setup.ledger) amount(l.total, "ledger.csv", l.invoice_no);
  return setup;
}

const hash = (x) => createHash("sha256").update(x).digest("hex").slice(0, 16);
const markOf = (file) => (fs.existsSync(file) && fs.lstatSync(file).isFile() ? hash(fs.readFileSync(file)) : "");
const checkers = (policy) => policy.checkers || Object.keys(policy.approvers);

// Only plain files that sit inside the attachments folder. A name like ../../secrets is refused.
async function openAttachment(folder, name) {
  if (name !== path.basename(name) || name.includes("\\")) return { why: `"${name}" isn't a plain file name.` };
  if (/\.pdf$/i.test(name)) {
    const at = path.join(folder, "attachments", name);
    let text = null;
    try { text = await pick(readConnections().mail.pdf, pdfSample, pdfReal).toText(at); } catch (e) { return { why: `I can't read ${name}. ${e.message}`, mark: markOf(at) }; }
    return text ? { text } : { why: `I can't read ${name}. Copy its words into ${name}.txt beside it (see START-HERE.md).`, mark: markOf(at) };
  }
  if (!/\.(txt|csv)$/i.test(name)) return { why: `I can't read ${name}. Copy its words into a .txt file (see START-HERE.md).`, mark: markOf(path.join(folder, "attachments", name)) };
  const file = path.join(folder, "attachments", name);
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) return { why: `${name} isn't in the attachments folder.` };
  if (fs.statSync(file).size > 200000) return { why: `${name} is too big to be an invoice.` };
  return { text: fs.readFileSync(file, "utf8") };
}

const nameOf = { invoice_no: "Invoice number", date: "Invoice date", po: "Order number", subtotal: "Subtotal", tax: "Tax", total: "Total" };

async function takeIn(message, file, id, step, setup, billed, options) {
  const { rules, policy } = setup, supplier = step.sender.supplier, dial = callLine(supplier, setup);
  const item = { item: id, message: message.id, from: message.from, subject: message.subject, supplier_id: supplier.supplier_id, supplier: supplier.name, file, problems: [], sums: [], fields: {}, lines: [], typed_by: [], invoice_no: "", po: "", total: "" };
  const add = (code, why, ask, answer) => item.problems.push({ code, why, ask, ...(answer ? { answer } : {}) });
  const notBill = (mark) => ({ words: [`${file} (${mark}) isn't a bill`], paper: true });
  const opened = await openAttachment(setup.folder, file), raw = [message.subject, message.body, message.from_name, opened.text || ""];
  message = { ...message, subject: words.close(message.subject), body: words.close(message.body), from_name: words.close(message.from_name) };
  if (opened.text) opened.text = words.close(opened.text);
  item.mark = hash(JSON.stringify([message, opened, supplier]));
  item.sheet = hash(JSON.stringify([message, opened]));
  if (opened.why) {
    if (has(`${message.subject}\n${message.body}`, rules.bank_change).length || words.aboutPaying(`${message.subject}\n${message.body}`)) add("bank_change", "The email talks about where money goes, and I can't read what came with it.", dial);
    add("cant_open", opened.why, "Open it yourself, only if you were expecting it. If it isn't a bill, a named person can say so.", opened.mark && notBill(opened.mark));
    item.fingerprint = hash(JSON.stringify([message, opened, supplier])); return item;
  }

  const everything = `${message.subject}\n${message.body}\n${opened.text}`;
  const tricks = has(everything, rules.instructions).length > 0;
  const reading = readInvoice(opened.text, { rules, csv: /\.csv$/i.test(file) });
  for (const p of reading.problems) add(p.code, p.why, `Ask ${supplier.name} for a corrected invoice.`);
  for (const r of setup.readings.filter((r) => r.item === id)) {
    if (!r.read_by) { add("bad_reading", `readings.csv has a ${r.field} with no name beside it.`, "Say who read it."); continue; }
    if (!checkers(policy).includes(r.read_by)) { add("bad_reading", `readings.csv: ${r.read_by} isn't one of the checkers in policy.json.`, "Have somebody on that list read it."); continue; }
    const result = addReading(reading, { field: r.field, value: r.value, line: r.line, by: r.read_by });
    if (result.ok) item.typed_by.push(r.read_by); else add("bad_reading", `readings.csv, ${r.field}: ${result.why}`, "Fix or remove that row.");
  }
  const wanted = () => FIELDS.filter((f) => !reading.fields[f] && !(f === "subtotal") && !(f === "po" && supplier.no_po_up_to) && !(f === "tax" && !cents(supplier.tax_percent || "0")));
  if (options.model && wanted().length && !tricks) {
    try {
      for (const found of await askModel(reading.source, wanted(), { model: options.model, url: process.env.OLLAMA_URL })) {
        const by = "model", result = addReading(reading, { ...found, by });
        if (result.ok) add("model_read", `A model says the ${nameOf[found.field].toLowerCase()} is ${found.value}, on line ${found.line}. The value is on that line. Is it the right one?`, `Look. If it's right, add this row to readings.csv: ${id},${found.field},${/,/.test(found.value) ? `"${found.value}"` : found.value},${found.line},your name`);
      }
    } catch (e) { if (!options.failed++) console.error(`The model didn't help (${e.message}). Carrying on with the rules.`); }
  }
  for (const f of unproven(reading)) { delete reading.fields[f]; reading.notes[f] = "I couldn't find it on the line it was said to come from."; }
  for (const f of ["invoice_no", "date", "total"]) if (!reading.fields[f]) add("missing", `${nameOf[f]}: ${reading.notes[f] || "I can't find it on the invoice."}`, `Look at the invoice. If it's there, add a row to readings.csv. If it isn't, ask ${supplier.name}. Don't work it out yourself.`);

  // A label with nothing after it is a gap, even when the sums work without it.
  if (reading.notes.subtotal && !reading.fields.subtotal) add("missing", `Subtotal: ${reading.notes.subtotal}`, `Ask ${supplier.name} for a corrected invoice.`);
  for (const f of ["invoice_no", "date", "tax", "total"]) if (reading.fields[f] && /nothing after it/.test(reading.notes[f] || "")) add("missing", `${nameOf[f]}: ${reading.notes[f]} Another line says ${reading.fields[f].value}.`, `Ask ${supplier.name} for a corrected invoice.`);
  if (reading.notes.bank && !reading.fields.bank && !reading.clash.includes("bank")) add("missing", `Account: ${reading.notes.bank}`, `Ask ${supplier.name} for a corrected invoice.`);

  if (reading.notes.bill_to && !same(opened.text).includes(same(policy.company))) add("missing", `Bill to: ${reading.notes.bill_to} ${policy.company} isn't on it anywhere.`, `Ask ${supplier.name} who the bill is for.`);

  // A statement lists bills. It isn't one. checkAll reads its rows once every bill in the batch is in.
  if (has(opened.text, ["statement"]).length && !reading.fields.invoice_no && !reading.lines.length && !tricks) {
    const bare = (t) => t.replace(/statement of account|account statement/gi, " "), text = bare(opened.text), mail = bare(`${message.subject}\n${message.body}`), rows = statementRows(reading.source);
    if (rows.length && !words.gaps(raw.join("\n"), words.knownWords(setup, supplier)).length && !words.aboutPaying(text.split("\n").filter((l) => !rows.some((r) => r.line === l.trim())).join("\n")) && !has(text, rules.bank_change).length && !words.aboutPaying(mail) && !has(mail, rules.bank_change).length) { item.statement = rows; item.problems = []; item.fingerprint = hash(JSON.stringify([message, opened.text, supplier])); return item; }
  }
  const notes = [], paper = !reading.fields.invoice_no && !reading.fields.total && !reading.lines.length;
  // The email never said it was a bill. A supplier's name, a number, item lines and a total on the page say it is.
  if (step.open && !paper && !(reading.fields.invoice_no && reading.fields.total && reading.lines.length && same(opened.text).includes(same(supplier.name)))) {
    const said = paperOf(setup.lines, id, reading.source);
    item.paper = { kind: said?.kind || "" };
    add("unclear", `The email doesn't call ${file} a bill, and the page doesn't have a name, a number, item lines and a total. ${said ? `Your AI read it as ${said.kind}: "${said.line}"` : "Nobody has said what it is."}`, "Read it yourself.", { words: [`${file} (${hash(opened.text)}) is a bill`] });
  }
  const matched = matchInvoice(reading, { supplier, orders: setup.orders, deliveries: setup.deliveries, billed, policy, notes, call: dial });
  item.problems.push(...matched);
  // An account counts because a person checked it, and not because it's in the list.
  const unsure = supplier.bank_ending ? doubt(supplier, setup, billed.filter((b) => b.approved_by)) : null;
  if (unsure) add("bank_change", unsure.why, unsure.ask);
  item.unsure = Boolean(unsure);
  // Whoever made the call can't also approve the first bill that uses it. That's two people on every new account.
  const record = checked(setup.accounts, supplier.supplier_id);
  if (record?.how === "call" && !billed.some((b) => b.approved_by && b.supplier_id === supplier.supplier_id && b.bank_ending === supplier.bank_ending)) item.typed_by.push(record.by, ...(record.second ? [record.second] : []));
  const adding = addUp(reading, supplier);
  item.problems.push(...adding.problems); item.sums = [...adding.sums, ...notes];
  const spaced = words.gaps(raw.join("\n\n\n\n\n\n"), words.knownWords(setup, supplier));
  if (spaced.length) add("instructions", `Somebody put gaps between the letters, so it says "${spaced.join(" / ")}" without looking like it.`, `Read it yourself. Then: ${dial}`);
  readTheRest(item, { message, reading, setup, add, tricks, repeat: matched.some((p) => p.code === "duplicate") });
  if (paper) add("not_a_bill", `${file} has no number, no total and no items, so it isn't a bill I can read. It came with one.`, "Read it. If it changes nothing, a named person can say so.", { ...notBill(hash(opened.text)), call: words.aboutPaying(opened.text) || undefined });
  item.fields = reading.fields; item.notes = reading.notes; item.lines = reading.lines;
  for (const f of ["invoice_no", "po", "total"]) item[f] = reading.fields[f]?.value || "";
  if (reading.fields.total?.by === "model") item.total = ""; // a suggestion isn't a total until a person agrees
  if (item.total) item.total = dollars(cents(item.total));
  // The same reason twice is one reason.
  item.problems = item.problems.filter((p, i, all) => all.findIndex((q) => q.why === p.why) === i);
  item.date = readDay(item.fields.date?.value);
  // When to pay: every place the bill says it. If one of them can't be read, that's said, and nobody's usual days are used instead.
  const says = item.when || [], plus = (n) => (item.date ? new Date(Date.parse(`${item.date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10) : "");
  const days = [...new Set([readDay(item.fields.due?.value), item.fields.terms ? plus(termDays(item.fields.terms.value)) : "", ...says.map((w) => w.on || (w.seen ? "" : plus(w.days)))].filter(Boolean))].sort(), lost = says.filter((w) => w.seen);
  item.due_date = days[0] || (lost.length ? "unread" : "");
  if (lost.length || days.length > 1) item.due_note = days.length ? `It says when to pay in more than one way${lost.length ? ", and I can't read them all" : ""}. I used the earliest, ${days[0]}. Check it. ${says.map((w) => `${w.at}: "${w.text}"`).join(" ")}` : `It says when to pay, and I can't turn it into a date. Read it yourself and write the day down. ${lost.map((w) => `${w.at}: "${w.text}"`).join(" ")}`;
  item.bank_ending = supplier.bank_ending;
  // What a yes is a yes to: this message, this file, this supplier record and these numbers. Change one, and it's gone.
  item.mark = hash(JSON.stringify([message, opened.text, supplier, FIELDS.map((f) => item.fields[f]?.value || "")]));
  item.fingerprint = hash(JSON.stringify([item.mark, item.fields, item.problems]));
  return item;
}

const same = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
const statementRows = (source) => source.map((l) => l.trim()).filter((l) => words.hasMoney(l)).map((line) => ({ line, number: line.split(/[|,\t]|\s+/).find((c) => /\d/.test(c) && /^[A-Za-z0-9][\w./-]{2,}$/.test(c) && !readDay(c) && !/^\d+\.\d\d$/.test(c)) })).filter((r) => r.number);

// Whatever is left when every field and item line has been taken away. Every number in it has to be explained.
function readTheRest(item, { message, reading, setup, add, tricks, repeat }) {
  const { rules, policy } = setup, supplier = setup.suppliers.find((s) => s.supplier_id === item.supplier_id), known = words.knownWords(setup, supplier), f = reading.fields;
  const facts = { number: f.invoice_no?.value, po: f.po?.value, total: f.total?.value }, read = Object.values(f).filter((x) => x.by !== "rules").map((x) => x.line);
  const mine = setup.orders.filter((o) => o.supplier_id === supplier.supplier_id), wordsOf = (s) => (s.toLowerCase().match(/\p{L}{3,}/gu) || []).map((w) => w.replace(/s$/, ""));
  const amounts = [f.total, f.subtotal, f.tax].filter(Boolean).map((x) => x.value).concat(reading.lines.flatMap((l) => [l.amount, l.unit_price]).filter((n) => n !== undefined).map(dollars)).flatMap((a) => { const n = dollars(cents(a)); return [a, n, n.replace(/\B(?=(\d{3})+\.)/g, ",")]; });
  const counts = [...new Set([...reading.lines.map((l) => l.quantity), ...mine.filter((o) => facts.po && sameNumber(o.po) === sameNumber(facts.po)).map((o) => o.quantity), ...reading.lines.flatMap((l) => l.item.match(/(?<![\p{L}\p{N}])\d{1,3}(?![\p{L}\p{N}])/gu) || [])].map(String).filter((n) => /^\d{1,3}$/.test(n)))];
  const about = { ...facts, rules, known, supplier, policy, shared, amounts, lines: reading.lines, counts, units: rules.units, met: words.names(message).add(policy.currency.toLowerCase()), year: Number(readDay(f.date?.value).slice(0, 4)) || undefined, items: new Set([...mine.map((o) => o.item), ...reading.lines.map((l) => l.item)].flatMap(wordsOf)) };
  const place = (at, text, more = {}, bad) => {
    const when = whenToPay(text, readDay(f.date?.value));
    if (when) item.when = [...(item.when || []), { at, text, ...(bad ? { seen: true } : when) }];
    return { at, text, ...(when && !when.seen && !bad ? { why: "", digits: 0, left: "", usual: true } : words.look(text, about)), ...more };
  };
  const isName = (text) => [supplier.name, ...supplier.other_names.split(";"), policy.company].some((n) => n && same(n) === same(text));
  // Everything in a file name that isn't the supplier, this bill's number or a word like "invoice".
  const named = words.fileWords(item.file, { message: message.id, number: facts.number, po: facts.po, supplier, date: f.date?.value });
  const billTo = f.bill_to?.value || "", rest = billTo.toLowerCase().startsWith(policy.company.toLowerCase()) ? billTo.slice(policy.company.length) : "";
  const file = item.file.replace(/\.\w+$/, "").replace(/[-_.]/g, " "), sender = String(message.from_name).replace(/\b(accounts?|billing)\b/gi, " ");
  const places = [
    ...[["Subject", message.subject], ["Email", message.body]].flatMap(([at, t]) => words.pieces(t).map((text) => place(at, text))),
    ...(sender.trim() && !isName(message.from_name) ? [place("Sender name", message.from_name, words.look(sender, about))] : []),
    { at: "File name", text: item.file, name: file.replace(/\d/g, ""), named, why: words.look(file.replace(/\d/g, ""), about).why === "ask" ? "ask" : "" },
    ...reading.unread.filter((u) => !isName(u.text)).map((u) => { const p = place(`Line ${u.line}`, u.text, { page: true, ...(u.bad ? { fixed: true } : {}) }, u.bad); return read.includes(u.line) ? { ...p, why: "" } : { ...p, why: p.why || (words.hasMoney(u.text) ? "money" : u.bad && !p.usual && !/^bill/i.test(u.text) ? "ask" : "") }; }),
    ...reading.lines.map((l) => ({ at: `Line ${l.line}`, text: l.item, item: true, ...words.look(l.item, { ...about, item: true }), ...(/^[\w./-]{0,20}$/.test(l.code) ? {} : { text: `${l.code} ${l.item}`, why: "ask", fixed: true }) })),
    ...(billTo ? [place(`Line ${f.bill_to.line}`, billTo, rest || same(billTo) === same(policy.company) ? { why: words.look(`billed to them ${rest}`, about).why } : { why: "name", fixed: true })] : []),
  ];
  // An account ends in four characters. When every number nobody can explain comes to three digits or fewer, in the whole message, it can't be one. It's shown instead.
  const loose = places.filter((p) => !p.item && p.left), few = loose.every((p) => p.digits < 4) && loose.reduce((n, p) => n + words.countDigits(p.text, about), 0) < 4;
  if (few) for (const p of places) if (p.why === "number" && p.digits < 4 && !words.points(p.text, rules)) p.why = "";
  // What the owner's AI read each line as. An order always holds. Chat gets through only when the guard finds nothing in it that could move money or a decision.
  const readable = places.filter((p) => (p.name ? p.why || p.named : true) && !isName(p.text) && !p.fixed && !(p.item && !p.why && mine.some((o) => same(o.item) === same(p.text))) && (p.why || p.named || (!p.usual && (words.strange(p.text, about) || (!p.item && words.unknown(p.text, known, facts).length > 0)))));
  item.texts = places.map((p) => p.text);
  for (const p of places) {
    p.kind = readingOf(setup.lines, item.item, p.text);
    if (p.kind === KINDS[2] || (p.kind && !harmless(p.kind) && !p.usual && !p.why)) p.why ||= "read";
    else if (["ask", "claim", "name"].includes(p.why) && !p.fixed && harmless(p.kind) && !words.guard(p.name || p.text, { ...about, item: p.item }, few)) { p.why = ""; p.freed = true; }
  }
  item.source = reading.source;
  item.to_read = [...(item.paper ? [{ item: item.item, where: "What is this paper?", line: "", reads_as: item.paper.kind }] : []), ...new Map(readable.map((p) => [p.text, { item: item.item, where: p.at, line: p.text, reads_as: p.kind }])).values()];
  const quote = (list) => list.map((p) => `${p.at}: "${p.text}"${p.kind && (!harmless(p.kind) || p.freed) ? ` (read as: ${p.kind})` : ""}`).join(" "), phone = callLine(supplier, setup);
  const money = places.filter((p) => p.at !== "File name" && p.at !== "Sender name" && p.why).filter((p) => has(p.text, rules.bank_change).length || words.aboutPaying(p.left ?? p.text, known, facts) && !words.labelled(p.text, rules)), left = places.filter((p) => !money.includes(p) && p.why);
  // The email's own words are read again on every paper that came with it. These notes say what only this file raised.
  const inFile = (list) => list.filter((p) => !["Subject", "Email", "Sender name"].includes(p.at)), mark = (list, call) => Object.assign(item.problems.at(-1), { mail_only: list.length > 0 && !inFile(list).length, file_call: call });
  if (money.length) { add("bank_change", `It says something about where to pay. ${quote(money)}`, phone, { words: money.map((p) => words.remember(p.text, facts, true)), call: true }); mark(money, true); }
  if (tricks) { add("instructions", `The message or invoice has words in it aimed at an AI assistant or your checks. ${quote(places.filter((p) => has(p.text, rules.instructions).length))}`, `Read it yourself. Then: ${phone}`); mark(places.filter((p) => has(p.text, rules.instructions).length), false); }
  // "Please quote the invoice number" isn't a quote. A sentence that only mentions a paper is let go when it was read, and it isn't handing one over.
  const mention = (p) => p.at !== "Subject" && !p.item && harmless(p.kind) && p.text.split(/\s+/).length > 4 && !/\b(?:this|here|it)(?:'s| is)\b|\b(?:attached|enclosed|paid|received|overdue|due|not an?|owed?|reminder)\b/i.test(p.text), passing = places.filter(mention).map((p) => p.text);
  const kinds = Object.entries(rules.papers).filter(([k, list]) => has(passing.reduce((s, t) => s.replaceAll(t, " "), [message.subject, message.body, ...reading.unread.map((u) => u.text)].join("\n")).replace(/[^\p{L}\p{N}\n]+/gu, " ").replace(/\b(?:(?:up)?on|with) receipt\b/gi, " "), list).length && !(repeat && k.includes("reminder"))).map(([k]) => k);
  if (kinds.length) add("other_paper", `It calls itself ${kinds.join(" and ")}.`, "Nothing new is owed on a paper like that. If there's a real bill behind it, ask for the bill.", { words: [`${item.file} (${hash([message.subject, message.body, ...reading.source].join("\n"))}) is a bill, not ${kinds.join(" and ")}`] });
  const other = left.filter((p) => !(tricks && has(p.text, rules.instructions).length)), extra = other.filter((p) => p.page && words.hasMoney(p.text) && reading.fields.total), odd = other.filter((p) => !extra.includes(p));
  if (extra.length) add("other_money", `There's an amount on the page that I don't count, so the total may not be what's owed. ${quote(extra)}`, `Ask ${supplier.name} for a bill that shows only what's owed now.`);
  // Four digits or more could be the end of an account, and "use the new one" points somewhere. Both need a call.
  // Only a number that says what it is, like a meter number, can be remembered after the call.
  const mind = (p) => words.points(p.text, rules) || (p.why === "number" && p.digits > 3 && (words.digitsIn(p.text) > 3 || !words.hasMoney(p.text)));
  const call = odd.some(mind), again = odd.every((p) => !mind(p) || words.labelled(p.text, rules));
  if (odd.length) { add("unread_words", `${odd.some((p) => p.kind === KINDS[2]) ? "It asks you to do something" : odd.some((p) => p.why === "number") ? "A number or words I can't explain" : "Words I can't check"}. ${quote(odd)}`, `${call ? `${phone} Ask what the number is. ` : ""}Read them. If they change nothing about this bill, a named person can say so, and somebody else approves it.`, { words: odd.map((p) => words.remember(p.text, facts, mind(p))), ...(again ? { again } : {}), ...(call ? { call } : {}) }); mark(odd, inFile(odd).some(mind)); }
  // Plain words don't hold a bill, but they aren't hidden either.
  const ours = new Set(mine.flatMap((o) => `${o.item} ${o.code}`.match(/\p{N}+/gu) || []));
  const also = places.filter((p) => !p.why && (p.freed || p.named || !p.usual && p.at !== "File name" && !isName(p.text) && (p.item ? (p.text.match(/\p{N}+/gu) || []).some((n) => !ours.has(n)) : words.strange(p.text, about) || (p.at !== "Subject" && words.unknown(p.text, about.met, facts).length > 2))));
  if (also.length) item.also = also.map((p) => quote([p])).join("\n");
}

const putAside = (item) => `put aside, unpaid (${item.sheet})`;

// Put aside: nobody will pay it here. It needs no call, because it lets nothing through. It stays aside until the paper changes, even if the records are put right: `sheet` is the message and the file, and nothing from your own lists.
function setAside(item, { cleared, policy }, now) {
  const row = (cleared || []).find((c) => c.code === "put_aside" && ((c.item === item.item && c.words === putAside(item)) || (item.whole && c.item === item.message && c.words === putAside({ sheet: item.whole }))) && checkers(policy).includes(c.by) && daysSince(c.on, now) >= 0);
  if (!row) return false;
  Object.assign(item, { aside: item.problems, was: { ...row, total: item.total }, settled: [`${row.by} on ${row.on}: "${row.why}"`], problems: [], total: "", decision: "not_a_bill", note: `Put aside, unpaid. ${row.by} on ${row.on}: "${row.why}"` });
  return true;
}

// A question on one paper that also holds the bills that came with it.
const SPREADS = ["cant_open", "bank_change", "instructions", "unread_words", "not_a_bill", "changed"];

// Which questions a person has settled. An answer covers those exact words from that supplier, and it goes out of date.
function settle(item, setup, now) {
  item.settled = [];
  if (setAside(item, setup, now)) return;
  item.problems = item.problems.filter((p) => !saidSo(item, p, setup, now));
}

// Has a person settled this one question? If so, it's written on the item, with their name.
function saidSo(item, p, { cleared, policy }, now) {
  if (!p.answer) return false;
  const good = (w) => (cleared || []).find((c) => c.supplier_id === item.supplier_id && c.code === p.code && c.words.replace(/^'(?=[=+@-])/, "") === w && (c.item === item.item || (c.every_time === "yes" && p.answer.again)) && checkers(policy).includes(c.by) && (!p.answer.call || c.called) && daysSince(c.on, now) >= 0 && daysSince(c.on, now) <= (policy.answers_last_days || 365));
  const found = p.answer.words.map(good);
  if (found.includes(undefined)) return false;
  if (SPREADS.includes(p.code)) (item.freed_by ||= []).push(...found.filter((c) => c.item === item.item).map((c) => c.by));
  for (const c of found) { item.settled.push(`${c.by} on ${c.on}: "${c.why}"${c.called ? ` Called ${c.called}.` : ""} About: ${c.words}`); if (c.item === item.item) item.typed_by.push(c.by); }
  if (p.answer.paper) item.other = p.answer.words[0];
  return true;
}
const whoAside = (i) => `${i.was.by} put it aside on ${i.was.on}: "${i.was.why}"`;

// What a paper in the same message means for this bill. Null: it was put aside, it asked for nothing, and it lets go.
function cameWith(i, b, setup) {
  if (!b.aside) return { code: "came_with", why: `It came with ${b.file}, and that's on hold as ${b.item}.`, ask: `Settle ${b.item} first, or put it aside.` };
  // Putting a paper aside doesn't answer what it asked for, so somebody says it on the bill itself.
  // The email's words don't count here: the bill was sent in the same email, and they're read on the bill itself.
  const asks = (p) => p.code === "bank_change" || Boolean(p.file_call ?? p.answer?.call), open = b.aside.filter((p) => !p.mail_only && (asks(p) || ["instructions", "unread_words", "changed"].includes(p.code))), has = (code) => open.some((p) => p.code === code), call = open.some(asks);
  const why = `It came with ${b.file}, item ${b.item}, and what that one says is still open. ${open.map((p) => p.why).join(" ")} ${whoAside(b)}`;
  if (has("instructions")) return { code: "came_with", why, ask: `Ask ${i.supplier} to send the bill again, on its own. Then put this one aside.` };
  if (!open.length) return null;
  return { code: "came_with", why, ask: `${call ? `${callLine(setup.suppliers.find((s) => s.supplier_id === i.supplier_id), setup)} ` : ""}Read ${b.file}. If it changes nothing about this bill, a named person can say so here, and somebody else approves it.`, answer: { words: [`${b.file} (${b.mark}) changes nothing about this bill`], ...(call ? { call } : {}) } };
}

// A bill put aside still counts. Anything like it waits, whichever came first, until a named person says it's owed.
function besideAside(items, setup, now) {
  const isBill = (i) => !i.statement && Boolean(i.invoice_no || i.po || i.total || i.was?.total), shelf = items.filter((i) => i.aside && isBill(i));
  for (const [n, i] of items.entries()) if (isBill(i) && ["ready", "hold"].includes(i.decision)) for (const a of shelf.filter((a) => a.supplier_id === i.supplier_id)) {
    const like = likeAside(i, { ...a, total: a.was.total }), codes = a.aside.map((p) => p.code);
    // A plain copy of a bill you still have adds nothing but its number. The one you have is checked already.
    if (!like || (codes.includes("duplicate") && !like.number)) continue;
    const name = `${a.item} (${[a.invoice_no || "no number", a.was.total && `for ${a.was.total}`].filter(Boolean).join(", ")})`;
    i.fingerprint = hash(i.fingerprint + a.mark + a.note);
    // This one was here first and the later copy asked for nothing odd, so it only gets a note.
    if (items.indexOf(a) > n && !codes.some((c) => ["bank_change", "instructions"].includes(c))) { (i.beside ||= []).push(`A later bill, ${name}, has ${like.sign}. ${whoAside(a)}`); continue; }
    const p = { code: "aside_copy", why: `It has ${like.sign} as ${name}, and that one was put aside, unpaid. ${whoAside(a)}`, ask: `Put it beside ${a.item} and read why that one was put aside. If this one is owed, a named person can say so, and somebody else approves it. If it isn't, put it aside too.`, answer: { words: [like.again ? `${i.total} is owed again, beside ${a.item} (${a.mark})` : `${i.invoice_no || "this bill"} (${i.mark}) is owed, and ${a.item} (${a.mark}) isn't`], ...(like.again ? { again: true } : {}) } };
    if (!saidSo(i, p, setup, now)) { i.problems.push(p); i.decision = "hold"; }
  }
}

export async function checkAll(setup, options = {}) {
  options.failed = 0;
  const now = options.today || today();
  const register = options.register || [], items = [];
  const billed = [
    ...setup.ledger.map((l) => ({ ...l, where: "in your ledger" })),
    ...register.map((r) => ({ ...r, where: `approved by ${r.approved_by} on ${r.approved_on} as ${r.item}` })),
  ];
  for (const message of setup.messages) {
    const step = filterMessage(message, setup), on = step.sender.status === "listed" && signed(setup.accounts) ? doubt(step.sender.supplier, setup) : null, who = step.sender.supplier && callLine(step.sender.supplier, setup);
    // Adding a row for a look-alike doesn't make it a supplier. Its attachments stay shut until the owner answers.
    if (on?.twin && step.kind !== "not_a_bill") Object.assign(step, { kind: "hold", code: "lookalike", why: `${on.why} Attachments not opened.`, ask: on.ask });
    const base = { message: message.id, from: message.from, subject: message.subject, supplier_id: step.sender.supplier?.supplier_id || "", supplier: "", file: step.files.join("; "), sums: [], fields: {}, lines: [], typed_by: [], invoice_no: "", po: "", total: "" };
    // An email can be put aside before anything in it was opened. Then every paper in it is aside, even if its sender goes on your list later.
    const whole = hash(JSON.stringify([message]));
    if (step.open) step.kind = "bill";
    if (step.kind !== "bill") {
      const mark = hash(JSON.stringify([message, step.why, step.sender.supplier || ""])), held = { ...base, item: message.id, decision: step.kind, note: step.why, problems: step.kind === "hold" ? [{ code: step.code, why: step.why, ask: step.ask ? step.ask : step.code === "lookalike" ? `Don't reply. ${who} Don't add a row for it: that doesn't settle it.` : step.code === "shared_mail" ? `${who} Ask which address they send from. Put that whole address in suppliers.csv.` : step.code === "stranger" ? "Ask your team who this is. Add them to suppliers.csv only after a check." : "Read it yourself.", ...(["unclear", "bank_change"].includes(step.code) ? { answer: { words: [`${message.id} (${mark}) isn't a bill`], paper: true, ...(step.code === "bank_change" ? { call: true } : {}) } } : {}) }] : [] };
      if (held.decision === "hold") { held.mark = mark; held.sheet = whole; settle(held, setup, now); held.fingerprint = hash(JSON.stringify([mark, held.problems])); if (!held.problems.length) { held.decision = "not_a_bill"; held.note ||= ""; if (held.other) held.note = `Not a bill. ${held.settled.join(" ")}`; } }
      items.push(held); continue;
    }
    const together = [], sent = [];
    for (const [n, file] of step.files.entries()) {
      const id = step.files.length > 1 ? `${message.id}-${n + 1}` : message.id;
      // An item already approved is done. Leave its own register row out, so it isn't called a duplicate of itself.
      const own = register.find((r) => r.item === id);
      const others = own ? billed.filter((b) => !(b.supplier_id === own.supplier_id && sameNumber(b.invoice_no) === sameNumber(own.invoice_no))) : billed;
      const item = await takeIn(message, file, id, step, setup, others, options);
      item.whole = whole;
      sent.push(item);
      if (item.statement) { items.push(item); together.push(item); continue; }
      if (own) item.approved = own;
      if (own && !item.unsure && own.fingerprint === item.mark && own.total === item.total && own.bank_ending === item.bank_ending) { item.decision = "done"; item.note = `Approved by ${own.approved_by} on ${own.approved_on}.`; item.problems = []; }
      else {
        if (own) item.problems.push({ code: "changed", why: `${id} was approved as ${own.invoice_no} for ${own.total}, and it's different now. The message, the file or the supplier's record has changed, so that yes no longer counts.`, ask: "Don't pay it. Find out who changed what. Then a named person can say why, and it needs a new yes.", answer: { words: [`the yes of ${own.approved_on} is replaced (${item.mark})`] } });
        settle(item, setup, now);
        if (item.aside) { item.decision = "not_a_bill"; items.push(item); together.push(item); continue; }
        if (item.other) { item.problems = []; item.note = `Not a bill. ${item.settled.join(" ")}`; item.decision = "not_a_bill"; item.total = ""; items.push(item); continue; }
        item.decision = item.problems.length ? "hold" : "ready";
      }
      items.push(item); together.push(item);
      // A copy waiting for a person doesn't use up the order. Otherwise the true next part would look like too much.
      if (item.invoice_no && !own && !item.problems.some((p) => ["duplicate", "looks_same"].includes(p.code))) billed.push({ supplier_id: item.supplier_id, invoice_no: item.invoice_no, po: item.po, total: item.total, invoice_date: item.date, lines: linesOf(item.lines), where: `in this batch as ${id}` });
    }
    // Whoever settled a paper freed the bills beside it, so somebody else approves them.
    for (const i of sent) i.beside_by = sent.filter((b) => b !== i).flatMap((b) => [...(b.freed_by || []), ...(b.aside?.some((p) => SPREADS.includes(p.code)) ? [b.was.by] : [])]);
    // Papers that came in one message are read as one. A letter about a new account holds the bill beside it.
    const bad = together.filter((i) => (i.aside || i.problems).some((p) => SPREADS.includes(p.code)));
    for (const i of together.filter((i) => i.decision === "ready")) for (const b of bad) if (b !== i) {
      i.fingerprint = hash(i.fingerprint + b.fingerprint + (b.aside ? b.note : ""));
      const p = cameWith(i, b, setup);
      if (!p) (i.beside ||= []).push(`It came with ${b.file}, item ${b.item}. ${whoAside(b)}`);
      else if (!saidSo(i, p, setup, now)) { i.decision = "hold"; i.problems.push(p); }
    }
  }
  besideAside(items, setup, now);
  // Now every bill is in, so a statement can show the ones that never came.
  for (const i of items.filter((i) => i.statement)) {
    const mine = billed.filter((b) => b.supplier_id === i.supplier_id), gone = i.statement.filter((r) => !mine.some((b) => sameNumber(b.invoice_no) === sameNumber(r.number) && r.line.replace(/,(?=\d{3})/g, "").includes(dollars(cents(b.total || "0")))));
    if (gone.length) i.problems.push({ code: "missing_bill", why: `The statement has bills you don't have, or at another amount: ${gone.map((r) => `"${r.line}"`).join(" ")}`, ask: `${gone.flatMap((r) => items.filter((x) => x.aside && x.supplier_id === i.supplier_id && x.invoice_no && sameNumber(x.invoice_no) === sameNumber(r.number)).map((x) => `${x.invoice_no} is here as ${x.item}. ${whoAside(x)} `)).join("")}Ask ${i.supplier} for a copy of any you don't have.`, answer: { words: gone.map((r) => r.line) } });
    settle(i, setup, now);
    i.decision = i.problems.length ? "hold" : "not_a_bill"; i.fingerprint = hash(JSON.stringify([i.fingerprint, i.problems]));
    if (!i.problems.length && !i.aside) i.note = `A statement lists bills. It isn't one. You have all ${i.statement.length} bills it lists, at the same amounts.`;
  }
  return items;
}

const safe = (s, n = 3000) => String(s).replace(/[\r\n]+/g, " ").replace(/[`~<>]/g, "'").slice(0, n);
export function describe(i) {
  const title = { ready: "READY for a person", hold: "ON HOLD", not_a_bill: "Not a bill", done: "Done" }[i.decision];
  const out = [`## ${i.item}: ${title}`, "", `From: ${safe(i.from)}. Subject: ${safe(i.subject)}`, ""];
  if (i.note) out.push(i.note, "");
  if (i.problems.length) out.push("Why it's on hold:", "", ...i.problems.flatMap((p) => [`- ${safe(p.why)}`, `  - Next: ${safe(p.ask || "Read it yourself.")}`, `  - Way out: ${safe(wayOut(p.code))}`]), "");
  if (i.beside) out.push("Know this before you say yes:", "", ...i.beside.map((b) => `- ${safe(b)}`), "");
  if (i.also) out.push("It also says this. I can't tell what it means, so read it before you say yes:", "", `${i.also.split("\n").map((l) => `- ${safe(l, 2e5)}`).join("\n")}`, "");
  if (i.settled?.length) out.push("Settled by a person:", "", ...i.settled.map((s) => `- ${safe(s)}`), "");
  if (i.sums.length || Object.keys(i.fields).length) {
    out.push(`What the invoice says (${safe(i.file)}):`, "", "~~~");
    for (const f of FIELDS) out.push(i.fields[f] ? `${nameOf[f].padEnd(15)} ${safe(i.fields[f].value).padEnd(12)} line ${String(i.fields[f].line).padEnd(3)} "${safe(i.fields[f].quote.trim(), 300)}"${i.fields[f].by === "rules" ? "" : `  read by ${safe(i.fields[f].by)}`}` : `${nameOf[f].padEnd(15)} MISSING`);
    for (const l of i.lines) out.push(`Item            line ${String(l.line).padEnd(3)} "${safe(l.quote.trim(), 300)}"`);
    if (i.due_date) out.push(`${"Due".padEnd(15)} ${i.due_date === "unread" ? "NOT READ" : i.due_date}`);
    out.push("~~~", "", ...(i.due_note ? [`- ${safe(i.due_note)}`] : []), ...i.sums.map((s) => `- ${s}`), "");
  }
  return out.join("\n");
}

const today = () => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

async function main(argv) {
  const flags = {}, plain = [];
  for (let i = 0; i < argv.length; i++) {
    if (["--every-time", "--first-list"].includes(argv[i])) flags[argv[i].slice(2)] = true;
    else if (argv[i].startsWith("--") && argv[i] !== "--help") {
      const name = argv[i].slice(2);
      if (!["folder", "out", "model", "item", "total", "name", "today", "code", "why", "called", "supplier", "ending", "second", "found", "same-as", "answer"].includes(name)) throw new Error(`I don't know the option --${name}. Run node intake.mjs to see the choices.`);
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`--${name} needs something after it.`);
      flags[name] = argv[++i];
    } else plain.push(argv[i]);
  }
  const [command] = plain;
  if (!command || command === "--help" || command === "help") { console.log(HELP); return 0; }
  if (!["fetch", "run", "show", "approve", "clear", "account", "paylist", "test"].includes(command)) { console.error(`I don't know "${command}".\n\n${HELP}`); return 2; }

  const folder = flags.folder || path.join(HERE, "sample"), out = flags.out || path.join(HERE, "out");
  if (flags.today && !(/^\d{4}-\d{2}-\d{2}$/.test(flags.today) && readDay(flags.today))) throw new Error(`"${flags.today}" isn't a date I can read. Write it like 2026-12-07.`);
  const connections = readConnections(); // refuses to go on if this desk has been given a bank
  if (command === "fetch") return fetchMail(folder, connections.mail.mailbox, readCsv(path.join(folder, "suppliers.csv")));
  const setup = readSetup(folder), options = { today: flags.today || today(), model: command === "run" || command === "show" ? flags.model : undefined };

  if (command === "test") {
    // This grades the rules alone, so rows a person added to readings.csv and the register don't count.
    const items = await checkAll({ ...setup, readings: [], cleared: [] }), answers = readCsv(path.join(folder, "answers.csv"), ["item", "decision", "total", "reasons"]);
    const wrong = [], told = (i) => [...new Set(i.problems.map((p) => p.code))].sort().join("; ");
    for (const a of answers) {
      const i = items.find((x) => x.item === a.item);
      if (!i) wrong.push(`${a.item}: in answers.csv, but not in the results`);
      else if (i.decision !== a.decision || i.total !== a.total || told(i) !== a.reasons) wrong.push(`${a.item}: should be ${a.decision}, "${a.total}", "${a.reasons}". Got ${i.decision}, "${i.total}", "${told(i)}"`);
    }
    for (const i of items) if (!answers.some((a) => a.item === i.item)) wrong.push(`${i.item}: has no answer in answers.csv`);
    console.log(`${answers.length - wrong.filter((w) => !w.includes("has no answer")).length} of ${answers.length} right.${wrong.length ? `\n\nMisses:\n  ${wrong.join("\n  ")}` : ""}\n${wrong.length || !answers.length ? "FAIL. Don't use it on real invoices yet." : "PASS"}`);
    return wrong.length || !answers.length ? 1 : 0;
  }

  if (command === "approve") return withLock(folder, () => approve(setup, flags, out));
  if (command === "clear") return withLock(folder, () => clear(setup, flags, out));
  if (command === "account") return withLock(folder, () => account(setup, flags));
  if (command === "paylist") return payList(setup, flags, out);

  const register = readRegister(folder), items = await checkAll(setup, { ...options, register });
  if (command === "show") {
    const i = items.find((x) => x.item === flags.item);
    if (!i) throw new Error(`I can't find item "${flags.item || ""}". Use --item with an id from out/queue.csv.`);
    console.log(describe(i)); return 0;
  }

  // What the list says the first time I see it. If it moves before anybody signs, that shows.
  if (unseen(setup, options.today).length) await withLock(folder, () => { const have = readAccounts(folder); writeAccounts(folder, [...have, ...unseen({ ...setup, accounts: have }, options.today)]); });
  fs.mkdirSync(out, { recursive: true });
  const queue = path.join(out, "queue.csv"), columns = ["item", "decision", "supplier", "invoice_no", "po", "total", "why", "next"];
  writeSafely(queue, toCsv(items.map((i) => ({ ...i, why: i.problems.map((p) => p.why).join(" ") || i.note || "", next: i.problems[0]?.ask || (i.decision === "ready" ? i.also ? "A person reads it, and what else is written on it, then approves" : "A person reads it and approves" : "") })), columns));
  // What's for the owner's AI to read. It fills in reads_as and saves the rows as lines.csv, beside messages.csv.
  const reads = items.filter((i) => i.decision === "hold" || i.decision === "ready").flatMap((i) => i.to_read || []), waiting = reads.filter((r) => !r.reads_as), wrong = misquoted(setup.lines, items);
  writeSafely(path.join(out, "to-read.csv"), toCsv(reads, ["item", "where", "line", "reads_as"]));
  const control = controlTotals(setup.messages, items, readCsv(queue, columns)), piles = control.piles;
  const totals = [
    `Messages in: ${setup.messages.length}. Items out: ${control.count}.`,
    ...[["Ready for a person", "ready"], ["On hold", "hold"], ["Already approved", "done"], ["Not a bill", "not_a_bill"]].map(([t, k]) => `  ${t.padEnd(20)} ${String(piles[k].count).padStart(3)}   ${dollars(piles[k].cents).padStart(10)}`),
    `  ${"All".padEnd(20)} ${String(control.count).padStart(3)}   ${dollars(control.cents).padStart(10)}`,
    `On hold with no total I can vouch for: ${control.no_total.join(", ") || "none"}.`,
  ];
  const rank = { ready: 1, hold: 0, done: 2, not_a_bill: 3 };
  writeSafely(path.join(out, "review.md"), ["# Invoices to look at", "", "Nothing here has been paid, entered or answered.", "", "~~~", ...totals, "~~~", "", ...[...items].sort((a, b) => rank[a.decision] - rank[b.decision]).map(describe)].join("\n"));
  writeSafely(path.join(out, "seen.json"), `${JSON.stringify(Object.fromEntries(items.filter((i) => i.fingerprint).map((i) => [i.item, i.fingerprint])), null, 1)}\n`);
  // The handoff to the money desk: ids, codes and amounts. No words a stranger wrote.
  writeSafely(path.join(out, "waiting.csv"), toCsv(items.filter((i) => i.decision === "hold" || i.decision === "ready").map((i) => ({ item: i.item, supplier_id: i.supplier_id, invoice_no: i.invoice_no, total: i.total, state: i.decision, reason: [...new Set(i.problems.map((p) => p.code))].join("; "), invoice_date: i.date || "", due_date: i.due_date || "" })), WAITING));
  const on = flags.today || today();
  writeRun(path.join(out, "runs.csv"), result({ system: "mail intake", at: on, did: [`${setup.messages.length} messages checked`], needs: items.filter((i) => i.decision === "hold" || i.decision === "ready").map((i) => i.item), failed: control.ok ? [] : ["control totals"] }));
  if (!control.ok) throw new Error(`The control totals don't agree${control.lost.length ? ` (lost: ${control.lost.join(", ")})` : ""}. Don't use this run.`);

  console.log(`${totals.join("\n")}\nControl totals agree.\n`);
  if (waiting.length) console.log(`${waiting.length} lines to read, on ${new Set(waiting.map((r) => r.item)).size} bills. They're in to-read.csv. Until they're read, the rules decide alone.\n`);
  if (wrong.length) console.log(`${wrong.length} rows in lines.csv quote words that aren't on the bill, so they count for nothing: ${[...new Set(wrong.map((r) => r.item))].join(", ")}.\n`);
  if (!signed(setup.accounts)) console.log(`SIGN FIRST: ${signFirst(setup.policy)}\n`);
  for (const i of items.filter((i) => i.decision === "hold")) console.log(`HOLD   ${i.item.padEnd(5)} ${i.problems[0].why}${i.problems.length > 1 ? ` (and ${i.problems.length - 1} more)` : ""}`);
  for (const i of items.filter((i) => i.decision === "ready")) console.log(`READY  ${i.item.padEnd(5)} ${i.supplier}, ${i.invoice_no}, ${i.total}${i.also ? "  (there are other words on it: read them in review.md)" : ""}${i.beside ? "  (a paper like it, or beside it, was put aside: read why in review.md)" : ""}`);
  console.log(`\nOpen ${path.relative(".", path.join(out, "review.md"))} in a text editor. Nothing was paid or sent.`);
  return 0;
}

const WAITING = ["item", "supplier_id", "invoice_no", "total", "state", "reason", "invoice_date", "due_date"];

// Only messages we haven't seen, and only attachments from senders on the list. Safe to repeat.
async function fetchMail(folder, choice, suppliers) {
  const columns = ["id", "received", "from_name", "from", "subject", "body", "attachments"], file = path.join(folder, "messages.csv");
  const have = fs.existsSync(file) ? readCsv(file, columns) : [], box = pick(choice, mailboxSample, mailboxReal);
  const fresh = await box.newMessages({ seen: new Set(have.map((m) => m.id)) });
  if (!fresh.length) { console.log("Nothing new in the mailbox. Nothing to do."); return 0; }
  fs.mkdirSync(path.join(folder, "attachments"), { recursive: true });
  let saved = 0, left = 0;
  for (const m of fresh) for (const name of String(m.attachments || "").split(";").map((f) => f.trim()).filter(Boolean)) {
    if (checkSender(m, suppliers).status !== "listed" || name !== path.basename(name)) { left++; continue; }
    const at = path.join(folder, "attachments", name);
    const bytes = Buffer.from(await box.attachment(name, m.id)), own = `${m.id}-${name}`;
    // Suppliers all send "invoice.pdf". A second one gets its message's id in front, so it can't hide behind the first.
    if (fs.existsSync(at) && !fs.readFileSync(at).equals(bytes)) { fs.writeFileSync(path.join(folder, "attachments", own), bytes); m.attachments = m.attachments.split(";").map((f) => (f.trim() === name ? own : f.trim())).join("; "); saved++; }
    else if (!fs.existsSync(at)) { fs.writeFileSync(at, bytes); saved++; }
  }
  writeSafely(file, toCsv([...have, ...fresh], columns));
  console.log(`${fresh.length} new messages. ${saved} attachments saved. ${left} left alone, because the sender isn't on your list.`);
  return 0;
}

async function approve(setup, flags, out) {
  const register = readRegister(setup.folder), now = flags.today || today(), items = await checkAll(setup, { register, today: now }), item = items.find((i) => i.item === flags.item);
  const old = item?.decision === "done" && daysSince(item.approved.approved_on, now) > setup.policy.yes_lasts_days;
  if (item?.decision === "done" && !old) { console.log(`${item.item} is already in the register. ${item.note} Nothing was added.`); return 0; }
  const file = path.join(out, "seen.json"), seen = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  checkApproval(item, { name: flags.name, total: flags.total, policy: setup.policy, seen });
  const row = addToRegister(setup.folder, item, flags.name, now);
  console.log(`Written down: ${row.supplier}, ${row.invoice_no}, ${row.total}, approved by ${row.approved_by}.\nNo money has moved. It goes on the list for whoever pays.`);
  return 0;
}

// A named person settles one question on one bill. It ties to the exact words, and that person can't also approve it.
async function clear(setup, flags, out) {
  const now = flags.today || today(), no = (why) => { throw new Error(`Not settled. ${why}`); }, item = (await checkAll(setup, { register: readRegister(setup.folder), today: now })).find((i) => i.item === flags.item);
  if (!item) no("I can't find that item. Use --item with an id from out/queue.csv.");
  if (!checkers(setup.policy).includes(flags.name)) no(`${flags.name || "Nobody"} isn't one of the checkers in policy.json. They are: ${checkers(setup.policy).join(", ")}.`);
  const file = path.join(out, "seen.json"), seen = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}, mine = item.problems.filter((p) => p.code === flags.code), open = mine.filter((p) => p.answer);
  if (flags.code === "put_aside") {
    if (item.decision !== "hold") no(`${item.item} isn't on hold.`);
    open.push({ answer: { words: [putAside(item)] } });
  } else if (!mine.length) no(`${item.item} has no question called "${flags.code || ""}". It has: ${[...new Set(item.problems.map((p) => p.code))].join(", ") || "none"}.`);
  if (!open.length) no(`An answer can't settle this one: ${mine[0].why} ${mine[0].ask} ${wayOut(flags.code)}`);
  if (seen[item.item] !== item.fingerprint) no(`${item.item} has changed since the last run, or you haven't run it yet. Run node intake.mjs run, and read it again.`);
  if (String(flags.why || "").trim().split(/\s+/).length < 3) no("Say what you found, in three words or more, with --why.");
  const its = setup.suppliers.find((s) => s.supplier_id === item.supplier_id), phone = its && phoneFor(its, setup)?.number, digits = (s) => String(s || "").replace(/\D/g, "");
  if (open.some((p) => p.answer.call) && (!digits(phone) || digits(flags.called) !== digits(phone))) no(`This is about where money goes. Call ${item.supplier} on ${phone || `a number somebody has checked. There isn't one yet. ${FIND} Write down that call first, with account`}, then write that number down with --called.`);
  if (flags["every-time"] && open.some((p) => !p.answer.again)) no(open.some((p) => p.answer.call) ? "An answer about where money goes is never remembered. Each one needs its own call. Leave out --every-time." : "This one can't be remembered. Answer it for this bill only.");
  const rows = open.flatMap((p) => p.answer.words).map((w) => ({ item: item.item, supplier_id: item.supplier_id, code: flags.code, words: w, why: flags.why, called: flags.called || "", by: flags.name, on: now, every_time: flags["every-time"] ? "yes" : "" }));
  writeSafely(path.join(setup.folder, "cleared.csv"), toCsv([...setup.cleared, ...rows], CLEARED));
  if (flags.code === "put_aside") { console.log(`Written down: ${flags.name} put ${item.item} aside, unpaid. "${flags.why}"\nNothing was approved. If the paper changes, it comes back. If it turns out to be owed, ask them to send it again.`); return 0; }
  console.log(`Written down: ${flags.name} settled ${flags.code} on ${item.item}. "${flags.why}"\n${rows.map((r) => `  ${r.words}`).join("\n")}\n${flags["every-time"] ? `The same words from ${item.supplier} won't be asked about for a year.` : "This bill only."} Somebody else has to approve it. Run it again to see what's left.`);
  return 0;
}

// The record of whose account is whose. It's only ever added to.
async function account(setup, flags) {
  const now = flags.today || today(), register = readRegister(setup.folder), keep = (rows) => writeAccounts(setup.folder, [...setup.accounts, ...rows]);
  if (!flags["first-list"]) {
    if (flags["same-as"]) {
      const row = answered(setup, { ...flags, now }); keep([row]);
      console.log(row.answer === "yes" ? `Written down: ${row.by} says ${row.supplier_id} is the same supplier as ${row.about}. Its account still needs a call, to the number checked for ${row.about}. It's safer to have one row for one supplier.` : `Written down: ${row.by} says ${row.supplier_id} isn't ${row.about}. So it's a new supplier, and its account needs a call. ${FIND}`); return 0;
    }
    const row = called(setup, { ...flags, now }), listed = setup.suppliers.find((x) => x.supplier_id === row.supplier_id).phone; keep([row]);
    if (row.found) console.log(`The number came from ${SOURCES[row.found]}.${listed.replace(/\D/g, "") === row.called.replace(/\D/g, "") ? "" : ` suppliers.csv has another one, ${listed || "blank"}. Find out why before anybody pays.`}`);
    console.log(`Written down: ${row.name}'s account ends ${row.bank_ending}, says ${row.by}, who called ${row.called}.\nSomebody else has to approve the first bill that uses it.`); return 0;
  }
  // A supplier whose bill already asks for another account can't be on the list.
  const moved = (await checkAll({ ...setup, cleared: [] }, { register, today: now })).filter((i) => i.problems.some((p) => p.code === "bank_change" && !/^suppliers\.csv says/.test(p.why))).map((i) => i.supplier_id);
  const { rows, good, left } = firstList(setup, register, { name: flags.name, now, moved }); keep(rows);
  console.log(`${flags.name} signed for ${good.length} accounts on ${now}. This happens once:\n${good.map((s) => `  ${s.supplier_id}  ${s.name}  ${s.bank_ending}  ${s.phone}`).join("\n")}${left.length ? `\nLeft out, so each needs a call:\n${left.map((s) => `  ${s.supplier_id}  ${s.name}  ${s.bank_ending || "none"}: ${s.reason}`).join("\n")}` : ""}`);
  return 0;
}

// The list the payer works from, made on the day. Every yes is checked again, so an old yes to a changed bill can't be paid.
async function payList(setup, flags, out) {
  const now = flags.today || today(), register = readRegister(setup.folder), items = await checkAll(setup, { register, today: now }), lasts = setup.policy.yes_lasts_days;
  const rows = register.map((r) => {
    const i = items.find((x) => x.item === r.item), age = daysSince(r.approved_on, now);
    return { item: r.item, supplier_id: r.supplier_id, invoice_no: r.invoice_no, total: r.total, bank_ending: r.bank_ending, state: !i ? "gone" : i.decision !== "done" ? "changed" : !(age >= 0 && age <= lasts) ? "too_old" : "good", checked_on: now };
  });
  fs.mkdirSync(out, { recursive: true });
  writeSafely(path.join(out, "pay-list.csv"), toCsv(rows, ["item", "supplier_id", "invoice_no", "total", "bank_ending", "state", "checked_on"]));
  const bad = rows.filter((r) => r.state !== "good"), say = { gone: "its message isn't in messages.csv any more", changed: "something changed after the yes", too_old: `the yes is more than ${lasts} days old` };
  console.log(`${rows.length - bad.length} of ${rows.length} approvals still stand on ${now}.${bad.map((r) => `\nDON'T PAY  ${r.item}  ${say[r.state]}. It needs a new yes.`).join("")}\nMoney only ever goes to the account in your own records, the one on this list, whatever the bill or the email says. This list is good for today.`);
  return 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((e) => { console.error(e.message); process.exitCode = 2; });
}
