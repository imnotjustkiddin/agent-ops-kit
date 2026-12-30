#!/usr/bin/env node
// The money desk. It matches what a person paid to the bank, and closes the month. Start with START-HERE.md.
// It can't pay anybody, and it never opens a message or an attachment.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as bankSample from "./adapters/bank/sample.mjs";
import * as bankReal from "./adapters/bank/connect-here.mjs";
import { readConnections } from "./lib/desks.mjs";
import { openBooks, sortLines, close, closeCheck, teach, paid, due, done, snapshot, openMonth, monthName, changedSinceClose } from "./lib/books.mjs";
import { dollars } from "./lib/money.mjs";
import { toCsv } from "./lib/csv.mjs";
import { result } from "./lib/spine.mjs";
import { writeRun, readRuns } from "./lib/runs.mjs";
import { alarms } from "./lib/alarm.mjs";
import { asks } from "./lib/asks.mjs";
import { report } from "./lib/report.mjs";
import { writeSafely, withLock } from "./lib/register.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `This is the money desk. It can't pay and it can't open mail. The whole system is in run.mjs.

  node books.mjs check                                   match and sort the open month's bank lines
  node books.mjs teach --line B12-09 --category Memberships --name Nell
                                                         answer a question. The answer becomes a rule
  node books.mjs teach --line B11-05 --payee S05 --name Nell
  node books.mjs teach --line B12-04 --payments P-M01,P-M20 --name Nell
                                                         one transfer that settled several bills
  node books.mjs teach --line B12-04 --payments P-M01 --part --why "Rest comes in January" --name Nell
                                                         the bank paid part of it. The rest keeps waiting
  node books.mjs teach --line B12-04 --payments P-M01 --rest "Bank charges" --why "Bank took a fee" --name Nell
                                                         a small difference goes in a category of its own
  node books.mjs teach --line P-M16 --why "Paid on the 31st, arrives in January" --name Nell
  node books.mjs paid --item M01 --amount 592.54 --name Gus --on 2026-12-11
                                                         write down a payment somebody already made
  node books.mjs close --month 2026-12 --name Nell       close it, or say what's in the way
  node books.mjs due                                     what's coming at 21, 7 and 1 days
  node books.mjs done --id O-3 --proof "Receipt 5512" --name Nell
  node books.mjs snapshot                                each balance: read, or unread
  node books.mjs alarm                                   which jobs are late or missing
  node books.mjs report --month 2026-12                  the month's close, as a web page

Extras:
  --folder my-money    your own money folder (normally sample-money)
  --mail my-intake     where the mail desk keeps register.csv (normally sample)
  --mail-out out       where the mail desk writes waiting.csv and runs.csv (normally out)
  --out out            where the report goes
  --today 2027-01-04   use this date and not today's
  --once               with teach: this line only, no rule
  --replace            with teach: change an older rule`;
const FLAGS = ["folder", "mail", "mail-out", "out", "today", "month", "name", "line", "payee", "payments", "category", "why", "item", "amount", "on", "id", "proof", "rest"], SWITCHES = ["once", "replace", "part"];
const now = () => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export async function books(argv, say = console.log) {
  const f = {}, plain = [];
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i].slice(2);
    if (!argv[i].startsWith("--") || argv[i] === "--help") plain.push(argv[i]);
    else if (SWITCHES.includes(name)) f[name] = true;
    else if (!FLAGS.includes(name)) throw new Error(`I don't know the option --${name}. Run node books.mjs to see the choices.`);
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`--${name} needs something after it.`);
    else f[name] = argv[++i];
  }
  const [command] = plain;
  if (!command || command === "--help" || command === "help") { say(HELP); return 0; }
  const folder = f.folder || path.join(HERE, "sample-money"), out = f.out || path.join(HERE, "out"), mail = f.mail || path.join(HERE, "sample"), mailOut = f["mail-out"] || path.join(HERE, "out");
  const choice = readConnections().money.bank;
  if (!["sample", "connect-here"].includes(choice)) throw new Error(`connections.json says "${choice}" for the bank. Use sample or connect-here.`);
  const b = openBooks({ folder, handoff: { register: mail, waiting: mailOut }, bank: choice === "sample" ? bankSample : bankReal, today: f.today || now() });
  const log = (job, r) => writeRun(path.join(folder, "runs.csv"), result({ system: job, at: b.today, ...r }));
  const listen = () => alarms({ jobs: b.start.jobs, runs: [...readRuns(path.join(mailOut, "runs.csv")), ...readRuns(path.join(folder, "runs.csv"))], today: b.today, closeBy: b.start.close_by_day, openMonth: openMonth(b) });

  const work = {
    check() {
      const month = f.month || openMonth(b), lines = b.bankLines(month);
      if (lines === null) { log("bank check", { failed: [`bank unread for ${month}`] }); say(`${monthName(month)}: the bank is UNREAD. There's no file for it, so I have nothing to say about that month.`); return 1; }
      const { lines: all, uncleared } = sortLines(b, month), mine = all.filter((l) => l.month === month), n = (h) => mine.filter((l) => l.how === h).length;
      say(`${monthName(month)}: ${mine.length} bank lines. ${n("matched")} matched to a payment, ${n("sorted")} sorted by the map, ${n("answered")} answered by a person, ${n("question")} to ask about.`);
      const taught = mine.filter((l) => l.taught);
      if (taught.length) say(`  ${taught.length} of those ${taught.length === 1 ? "was" : "were"} settled by something a person taught me: ${taught.map((l) => `${l.id} from ${l.taught}`).join(", ")}.`);
      for (const q of mine.filter((l) => l.how === "question")) say(`ASK   ${q.id}  ${q.why}\n      ${q.idea}`);
      for (const p of uncleared) say(`WAIT  ${p.pay_id}  ${p.amount}, paid on ${p.paid_on}, isn't at the bank yet.`);
      const bare = mine.filter((l) => l.amount < 0 && !l.pay && l.how !== "question" && !(b.start.no_bill_needed || []).includes(l.category));
      if (bare.length) say(`BILL?  No bill on file for ${bare.map((l) => `${l.id} (${l.text}, ${dollars(-l.amount)})`).join(", ")}. Ask each one: "Please send us a copy of the bill for this payment."`);
      for (const m of changedSinceClose(b)) say(`WARN   ${monthName(m)} was closed, and its numbers have changed since.`);
      log("bank check", { did: [`${mine.length} lines`], needs: mine.filter((l) => l.how === "question").map((l) => l.id) });
      return 0;
    },
    teach() {
      const a = teach(b, { ...f }), rule = a.makes_rule === "yes";
      say(a.kind === "why" ? `Written down: ${a.ref}, "${a.why}", says ${f.name}.` : a.kind === "part" ? `Written down: ${a.ref} is ${a.value.split(" + ")[1]} of ${a.value.split(" + ")[0]}, says ${f.name}. The rest of it is still waiting for the bank.` : a.kind === "rest" ? `Written down: ${a.ref} settles ${a.value.split(" + ")[0]}, and the difference of ${a.value.split(" + ")[1].replace("-", "")} is ${a.value.split(" + ")[2]}, says ${f.name}. This line only.` : `Written down: ${a.ref} is ${a.value}, says ${f.name}.${rule ? ` From now on, "${a.bank_text}" always is.` : " This line only."}`);
      return 0;
    },
    paid() {
      const r = paid(b, f);
      say(r.again ? `${f.item} was already written down as ${r.pay_id}, paid by ${r.paid_by} on ${r.paid_on}. Nothing was added.` : `Written down: ${r.pay_id}, ${r.amount}, paid by ${r.paid_by} on ${r.paid_on}. This is a note. It moved no money.`);
      return 0;
    },
    close() {
      const c = close(b, f);
      if (c.again) { say(`${monthName(f.month)} is already closed. Nothing changed.`); return 0; }
      say(`${monthName(f.month)} is closed by ${f.name}.\n  Bank statement ends at    ${dollars(c.closing).padStart(10)}\n  Paid, not at the bank yet ${dollars(-c.waiting).padStart(10)}\n  Our books end at          ${dollars(c.booksEnd).padStart(10)}\n  Left unexplained          ${dollars(c.left).padStart(10)}`);
      return 0;
    },
    due() {
      const d = due(b);
      for (const r of d.rows) say(`${r.tier === "late" ? "LATE " : r.tier === "" ? "later" : `${String(r.tier).padStart(2)}d  `} ${r.due}  ${r.what}${r.amount ? `, ${r.amount}` : ""} (${r.who})${r.usual ? `, by your usual ${r.usual} days` : ""}${r.tier !== "" && !r.fresh ? " already told" : ""}`);
      for (const u of d.unknown) say(`ASK    ${u}`);
      if (!d.rows.length && !d.unknown.length) say("Nothing is due.");
      return 0;
    },
    done() { const o = done(b, f); say(`Done: ${o.what}, with proof "${f.proof}".`); return 0; },
    snapshot() {
      const rows = snapshot(b), blind = rows.filter((r) => r.state === "unread");
      for (const r of rows) say(`  ${r.source.padEnd(26)} ${r.state === "read" ? `${r.amount.padStart(10)}   read ${r.as_of}` : `    UNREAD   ${r.why}`}`);
      say(blind.length ? `  Total: can't say. ${blind.length} of ${rows.length} unread, and I won't use an old number.` : "  Every source was read.");
      log("snapshot", { did: rows.filter((r) => r.state === "read").map((r) => r.source), skipped: blind.map((r) => r.source) });
      return 0;
    },
    alarm() { const late = listen(); say(late.length ? late.map((a) => `LATE  ${a.why}`).join("\n") : "Every job ran on time."); return late.length ? 1 : 0; },
    report() {
      const month = f.month || b.closes.at(-1)?.month || openMonth(b), check = closeCheck(b, month), late = listen(), soon = due(b, { quiet: true });
      fs.mkdirSync(out, { recursive: true });
      const file = path.join(out, `close-${month}.html`);
      writeSafely(file, report({ b, month, check, late, soon, asks: asks(b, { late, soon, check }) }));
      // One table for the accountant: a row for each bank line, or for each bill when one payment covered several.
      const table = path.join(out, `accountant-${month}.csv`), rows = check.lines.filter((l) => l.month === month).flatMap((l) => [...(l.pays || [l.pay]), ...(l.rest ? [null] : [])].map((p) => {
        const bill = p && b.bills.find((x) => x.item === p.item);
        if (!p && l.rest) return { bank_date: l.date, bank_line: l.id, bank_text: `${l.text} (${l.said})`, money_in: l.rest.cents > 0 ? dollars(l.rest.cents) : "", money_out: l.rest.cents < 0 ? dollars(-l.rest.cents) : "", category: l.rest.category };
        return { bank_date: l.date, bank_line: l.id, bank_text: l.text, money_in: l.amount > 0 ? dollars(l.amount) : "", money_out: p ? p.amount : l.amount < 0 ? dollars(-l.amount) : "", category: l.category || "UNKNOWN", supplier: p ? b.payees.find((x) => x.supplier_id === p.supplier_id)?.name || p.supplier_id : "", invoice_no: p?.invoice_no || "", invoice_date: bill?.invoice_date || "", tax: bill?.tax || (p ? "not recorded" : ""), paid_on: p?.paid_on || "", paid_by: p?.paid_by || "", approved_by: bill?.approved_by || "", item: p?.item || "", file: bill?.file || (p ? "not recorded" : "") };
      }));
      writeSafely(table, toCsv(rows, ["bank_date", "bank_line", "bank_text", "money_in", "money_out", "category", "supplier", "invoice_no", "invoice_date", "tax", "paid_on", "paid_by", "approved_by", "item", "file"]));
      say(`Open ${path.relative(".", file)} in your browser. ${path.basename(table)}, beside it, is the same month as one table for your accountant.`);
      return 0;
    },
  };
  if (!Object.hasOwn(work, command)) { console.error(`I don't know "${command}".\n\n${HELP}`); return 2; }
  return ["teach", "paid", "close", "done", "due", "snapshot"].includes(command) ? withLock(folder, () => work[command]()) : work[command]();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  books(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((e) => { console.error(e.message); process.exitCode = 2; });
}
