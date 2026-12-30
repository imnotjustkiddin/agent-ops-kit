// Step 5. A named person says yes, and it's written down once.
// The register is a list of approvals. Writing in it moves no money and tells nobody.
import fs from "node:fs";
import path from "node:path";
import { readCsv, toCsv } from "./csv.mjs";
import { cents, dollars } from "./money.mjs";
import { linesOf } from "./match.mjs";

export const COLUMNS = ["approved_on", "item", "supplier_id", "supplier", "invoice_no", "po", "total", "approved_by", "fingerprint", "invoice_date", "due_date", "bank_ending", "lines", "tax", "file"];
export const CLEARED = ["item", "supplier_id", "code", "words", "why", "called", "by", "on", "every_time"];
const day = (s) => Date.parse(`${s}T00:00:00Z`) / 864e5;
export const daysSince = (then, now) => day(now) - day(then);
export const readRegister = (folder) => { const f = path.join(folder, "register.csv"); return fs.existsSync(f) ? readCsv(f, COLUMNS.slice(0, 9)) : []; };

// Write to a spare file, then swap it in. If the computer stops half way, the old file is still whole.
export function writeSafely(file, text) {
  const spare = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(spare, text);
  fs.renameSync(spare, file);
}

// What people have settled: the exact words, who read them and when. It's only ever added to.
export const readCleared = (folder) => { const f = path.join(folder, "cleared.csv"); return fs.existsSync(f) ? readCsv(f, CLEARED) : []; };

// Every rule for a yes is here. It throws unless all of them hold.
export function checkApproval(item, { name, total, policy, seen }) {
  const no = (why) => { throw new Error(`Not approved. ${why}`); };
  if (!item) no("I can't find that item. Use --item with an id from out/queue.csv.");
  if (!name) no("Say who is approving, with --name.");
  if (!Object.hasOwn(policy.approvers, name)) no(`${name} isn't an approver in policy.json. Approvers: ${Object.keys(policy.approvers).join(", ")}.`);
  if (item.decision === "not_a_bill") no("That message isn't a bill.");
  if (item.decision === "hold") no(`${item.item} is on hold:\n${item.problems.map((p) => `  - ${p.why}`).join("\n")}\nFix the record behind it, then run again. There's no way round.`);
  if (seen[item.item] !== item.fingerprint) no(`${item.item} has changed since the last run, or you haven't run it yet. Run node intake.mjs run, read it again, then approve.`);
  if (cents(total) !== cents(item.total)) no(`You typed ${total}. The invoice says ${item.total}. Look again.`);
  if (cents(item.total) > policy.approvers[name] * 100) no(`${item.total} is over ${name}'s limit of ${dollars(policy.approvers[name] * 100)}.`);
  if (item.typed_by.includes(name)) no(`${name} typed in part of this invoice or settled a question about it, so somebody else has to approve it.`);
  if (item.beside_by?.includes(name)) no(`${name} settled a paper that came with it, so somebody else has to approve it.`);
}

// Only one approval at a time. The lock stops two windows from writing over each other.
export async function withLock(folder, work) {
  const lock = path.join(folder, "register.lock");
  try { fs.closeSync(fs.openSync(lock, "wx")); }
  catch (e) { throw e.code === "EEXIST" ? new Error(`Another approval is running. If you're sure none is, delete ${lock} and try again.`) : e; }
  try { return await work(); } finally { fs.rmSync(lock, { force: true }); }
}

export function addToRegister(folder, item, name, today) {
  const row = { approved_on: today, item: item.item, supplier_id: item.supplier_id, supplier: item.supplier, invoice_no: item.invoice_no, po: item.po, total: item.total, approved_by: name, fingerprint: item.mark, invoice_date: item.date, due_date: item.due_date, bank_ending: item.bank_ending, lines: linesOf(item.lines), tax: item.fields.tax ? dollars(cents(item.fields.tax.value)) : "0.00", file: item.file };
  // A fresh yes takes the place of an old one that no longer counts. The old one is kept beside it, never thrown away.
  const all = readRegister(folder), old = all.filter((r) => r.item === item.item), kept = path.join(folder, "replaced.csv");
  if (old.length) writeSafely(kept, toCsv([...(fs.existsSync(kept) ? readCsv(kept) : []), ...old], COLUMNS));
  writeSafely(path.join(folder, "register.csv"), toCsv([...all.filter((r) => r.item !== item.item), row], COLUMNS));
  return row;
}
