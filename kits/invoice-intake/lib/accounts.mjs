// Whose account is it, and who checked? suppliers.csv is only what somebody typed. An account in it counts when this
// record says a person called about it, or the owner signed for it once, at the start. A change in the list changes nothing here.
import fs from "node:fs";
import path from "node:path";
import { readCsv, toCsv } from "./csv.mjs";
import { writeSafely } from "./register.mjs";
import { distance, skeleton, shared } from "./filter.mjs";

export const ACCOUNTS = ["checked_on", "supplier_id", "name", "bank_ending", "phone", "called", "how", "by", "second", "why", "email_domain", "address", "found", "about", "answer"];
export const readAccounts = (folder) => { const f = path.join(folder, "accounts.csv"); return fs.existsSync(f) ? readCsv(f, ACCOUNTS.slice(0, 10)) : []; };
export const writeAccounts = (folder, rows) => writeSafely(path.join(folder, "accounts.csv"), toCsv(rows, ACCOUNTS));
const plain = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
export const digits = (s) => String(s || "").replace(/\D/g, "");
const names = (s) => [s.name, ...String(s.other_names || "").split(";")].map(plain).filter(Boolean);
const place = (s) => String(s.email_domain || "").toLowerCase().split(";").map((d) => d.trim()).filter(Boolean);
// The first list counts only for suppliers that had no row before it, and there's one first list, on one day.
export const checked = (accounts, id) => {
  const day = accounts.find((a) => a.how === "first list")?.checked_on;
  return accounts.filter((a, i) => a.supplier_id === id && a.by && ((a.how === "call" && digits(a.called)) || (a.how === "first list" && a.checked_on === day && !accounts.slice(0, i).some((b) => b.supplier_id === id && b.how === "call")))).at(-1);
};

/** Every account your older papers show for this supplier: the register, the ledger, and the list the first time the kit saw it. */
export const oldEndings = ({ accounts, ledger = [] }, register, id) => [...ledger.map((b) => ({ ...b, from: `bill ${b.invoice_no} in your ledger` })), ...register.map((b) => ({ ...b, from: `the bill approved as ${b.item}` })), ...accounts.filter((a) => a.how === "seen").map((a) => ({ ...a, from: `your list on ${a.checked_on}` }))].filter((b) => b.supplier_id === id && b.bank_ending);

const ownersOf = (policy) => { const most = Math.max(...Object.values(policy.approvers)); return Object.keys(policy.approvers).filter((n) => policy.approvers[n] === most); };
export const signed = (accounts) => accounts.some((a) => a.how === "first list");

// ---------- is this row somebody you already have? ----------
// The disguises: a one for an l, a zero for an o, rn for m, an accent, or one letter from another alphabet.
const fold = (s) => String(s || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/(?<=\p{L})[01]+|[01]+(?=\p{L})/gu, (d) => d.replace(/0/g, "o").replace(/1/g, "l")).replace(/rn/g, "m");
const close = (a, b) => a === b || (Math.min(a.length, b.length) > 4 && distance(a, b) <= (Math.min(a.length, b.length) > 7 ? 2 : 1));
const holds = (a, b) => close(a, b) || (Math.min(a.length, b.length) > 4 && (a.includes(b) || b.includes(a)));
/** The words that make a name its own. "Electric" and "Supply" don't: they're in rules.json, as "trade_words". Leaving one out only means one more question. */
function own(name, rules) { const all = fold(name).match(/[\p{L}\p{N}]+/gu) || [], kept = all.filter((w) => w.length > 2 && !rules.trade_words.includes(w)); return kept.length ? kept : all.length ? [all.join("")] : []; }
const mailOf = (s) => place(s).map((d) => (shared(d.split("@").pop()) ? skeleton(`${d.split("@")[0].replace(/\./g, "")}.x`) : skeleton(d.split("@").pop()))).filter(Boolean);
/** What two rows have in common, in words, or "". */
export function alike(a, b, rules) {
  const all = (s) => [s.name, ...String(s.other_names || "").split(";")], [na, nb] = [a, b].map((s) => all(s).map((n) => own(n, rules)).filter((n) => n.length));
  // "Mill Pond Power" with the gaps closed has "millpond" in it.
  const shut = (s, list) => all(s).some((n) => list.flat().some((w) => w.length > 4 && fold(n).replace(/[^\p{L}\p{N}]/gu, "").includes(w)));
  if (shut(a, nb) || shut(b, na)) return "name";
  if (na.some((x) => nb.some((y) => holds(x.join(""), y.join("")) || x.some((w) => y.some((v) => close(w, v)))))) return "name";
  const ma = mailOf(a), mb = mailOf(b), inMail = (mails, list) => mails.some((m) => list.flat().some((w) => w.length > 4 && m.includes(w)));
  if (ma.some((x) => mb.some((y) => holds(x, y))) || inMail(ma, nb) || inMail(mb, na)) return "email address";
  if (digits(a.phone).length > 6 && digits(a.phone).slice(-7) === digits(b.phone).slice(-7)) return "phone number";
  // One of them may leave out the postal code, or the town.
  const code = /[\s,]+\d{5}(?:-\d{4})?\s*$/, [p, q] = [a, b].map((s) => String(s.address || "")), [x, y] = (code.test(p) === code.test(q) ? [p, q] : [p, q].map((s) => s.replace(code, ""))).map(plain), letters = (t) => t.replace(/\d/g, "");
  const starts = Math.min(x.length, y.length) > 5 && /\d/.test(x) && /\d/.test(y) && (x.startsWith(y) || y.startsWith(x));
  return x && y && (starts || (digits(x) === digits(y) && distance(letters(x), letters(y)) < 5)) ? "address" : "";
}

/** The supplier you already have that this row looks like, until the owner has answered. A row that's still what was checked has no question. */
export function question(supplier, { suppliers, accounts, rules, policy }) {
  const mine = checked(accounts, supplier.supplier_id), me = supplier.supplier_id;
  if (mine && names(supplier).includes(plain(mine.name)) && (!mine.email_domain || place(supplier).every((d) => place(mine).includes(d)))) return null;
  const answered = (id) => accounts.some((a) => a.how === "answer" && a.supplier_id === me && a.about === id && a.called && ownersOf(policy).includes(a.by) && plain(a.name) === plain(supplier.name) && a.email_domain === supplier.email_domain && a.bank_ending === supplier.bank_ending);
  const found = [];
  for (const id of new Set([...accounts.map((a) => a.supplier_id), ...suppliers.map((s) => s.supplier_id)])) {
    const was = checked(accounts, id), is = suppliers.find((s) => s.supplier_id === id);
    if (id === me || answered(id) || (mine && !was)) continue;
    const by = [was, is].filter(Boolean).map((s) => alike(supplier, s, rules)).find(Boolean);
    if (by) found.push({ id, name: (was || is).name, phone: was?.phone || "", by, was });
  }
  return found.find((f) => f.was) || found[0] || null;
}

/** The number to call, and why it can be trusted. It was signed for, or a person called it and it was right. A number that came with the row, the bill or the email never counts. */
export function phoneFor(supplier, setup) {
  const { accounts } = setup, same = accounts.filter((a) => a.how === "answer" && a.supplier_id === supplier.supplier_id && a.answer === "yes" && a.bank_ending === supplier.bank_ending).at(-1);
  const row = checked(accounts, supplier.supplier_id) || (same && checked(accounts, same.about));
  return row && digits(row.phone) ? { number: row.phone, from: row.how === "call" ? `${row.by} called it on ${row.checked_on}` : `${row.by} signed for it on ${row.checked_on}`, twin: Boolean(same) && row.supplier_id !== supplier.supplier_id } : null;
}
export const SOURCES = { website: "their own website, typed in by hand", contract: "a signed contract", person: "a person I know there" };
export const FIND = "Don't use a phone number from the bill, the email or the supplier list, because whoever sent the account may have sent that too. Find the number somewhere else: type their website's address in by hand, look at a signed contract, or ask a person you know there. Write down which one it was.";
/** One line about calling. It names a number only when that number can be trusted. */
export function callLine(supplier, setup) { const p = phoneFor(supplier, setup); return p ? `Call ${supplier.name} on ${p.number}, the number in your records. Don't use a number from the message.` : `Call ${supplier.name}. There's no checked phone number for them yet. ${FIND}`; }

const askTwin = (q, s, policy) => `${q.phone ? `Call ${q.id}, ${q.name}, on ${q.phone}, the number checked for them. Use no other number.` : `Call ${q.id}, ${q.name}. ${FIND}`} Ask if ${s.name} is them, and if they've changed anything. Then the owner, ${ownersOf(policy).join(" or ")}, answers yes or no, with account --supplier ${s.supplier_id} --same-as ${q.id}. If they've never heard of it, leave it on hold.`;
export const twinWhy = (q, s) => `Is this the same supplier as ${q.id}? ${s.supplier_id}, ${s.name}, is on your list with nearly the same ${q.by} as ${q.id}, ${q.name}. A new row doesn't settle that.`;

/** Why this supplier's account can't be used yet, and what to do. Or null when it can. */
export function doubt(supplier, setup, register = []) {
  const { accounts, policy } = setup, id = supplier.supplier_id, q = question(supplier, setup), row = checked(accounts, id), p = phoneFor(supplier, setup);
  const says = `suppliers.csv says ${supplier.name}'s account ends ${supplier.bank_ending || "in nothing"}.`, old = oldEndings(setup, register, id).filter((b) => b.bank_ending !== supplier.bank_ending).at(-1);
  if (signed(accounts) && q) return { twin: q, why: twinWhy(q, supplier), ask: askTwin(q, supplier, policy) };
  const ask = p ? `Call ${supplier.name} on ${p.number}, a number you had before this: ${p.from}. Ask them to read out the last 4 characters. Then a checker writes the call down, with account --supplier ${id}.` : `${callLine(supplier, setup)} Ask them to read out the last 4 characters. Then a checker writes the call down, with account --supplier ${id} --found website, contract or person.`;
  if (row && row.bank_ending === supplier.bank_ending) return names(supplier).includes(plain(row.name)) ? null : { why: `${says} That account was checked for ${row.name}, and ${id} has a different name now.`, ask };
  const last = register.filter((b) => b.bank_ending && b.supplier_id === id).at(-1);
  if (last && last.bank_ending !== supplier.bank_ending) return { why: `${says} The last bill you approved used ${last.bank_ending}, and no call is written down.`, ask };
  if (row) return { why: `${says} The one that was checked, by ${row.by} on ${row.checked_on}, ends ${row.bank_ending}. No call is written down for the new one.`, ask };
  const was = old ? ` It was ${old.bank_ending} on ${old.from}.` : "";
  if (!signed(accounts)) return { why: `${says} Nobody has written down a check of it, because the first list hasn't been signed.${was}`, ask: signFirst(policy) + (old ? ` This one moved, so it needs a call as well.` : "") };
  return { why: `${says} Nobody has written down a check of it.${was}`, ask };
}
export const signFirst = (policy) => `Sign the first list. The owner, ${ownersOf(policy).join(" or ")}, checks every account and phone number in suppliers.csv against old, paid bills, then signs once, with account --first-list. That settles every supplier on it, and no calls are needed for them.`;

const recorded = (s) => ({ supplier_id: s.supplier_id, name: s.name, bank_ending: s.bank_ending, email_domain: s.email_domain, address: s.address || "" });
/** The owner's one list, at the start. An account that has already moved is left out and needs a call. So is one of two rows that look alike, unless an old bill was paid to it. */
export function firstList(setup, register, { name, now, moved = [] }) {
  const no = (why) => { throw new Error(`Not signed. ${why}`); }, { policy, accounts, suppliers } = setup, owner = ownersOf(policy);
  if (!owner.includes(name)) no(`Only the owner can sign the first list. In policy.json, that's whoever may approve the most: ${owner.join(" or ")}.`);
  if (accounts.some((a) => a.how !== "seen")) no("There's one first list, and it's been signed. Every account after that needs a call: node intake.mjs account --supplier ... --ending ... --called ...");
  const why = (s) => {
    if (!s.bank_ending) return "no account";
    if (moved.includes(s.supplier_id)) return "a bill waiting now asks for another account";
    const past = [...setup.ledger, ...register].filter((b) => b.supplier_id === s.supplier_id && b.bank_ending), old = oldEndings(setup, register, s.supplier_id).find((b) => b.bank_ending !== s.bank_ending), q = question(s, setup);
    return old ? `it was ${old.bank_ending} on ${old.from}` : q && !past.length ? `it looks like ${q.id}, ${q.name}, and no old bill shows this account` : "";
  };
  const good = suppliers.filter((s) => !why(s));
  if (!good.length) no("There's no account on the list that I can take without a call.");
  return { good, left: suppliers.filter(why).map((s) => ({ ...s, reason: why(s) })), rows: good.map((s) => ({ ...recorded(s), checked_on: now, phone: s.phone, how: "first list", by: name, why: "Known before the kit was used" })) };
}

const talked = (why, no) => { if (String(why || "").trim().split(/\s+/).length < 3) no("Say who you spoke to and what they said, in three words or more, with --why."); };
const source = (found, no) => { if (!Object.hasOwn(SOURCES, found || "")) no(`Say where the number came from, with --found: ${Object.entries(SOURCES).map(([k, v]) => `${k} (${v})`).join(", ")}. ${FIND}`); };
/** The owner says whether a row that looks like an old supplier is that supplier, after a call to the old number. */
export function answered(setup, { supplier: id, "same-as": about, answer, called: number, why, name, found, now }) {
  const no = (reason) => { throw new Error(`Not written down. ${reason}`); }, s = setup.suppliers.find((x) => x.supplier_id === id), owner = ownersOf(setup.policy), q = s && question(s, setup);
  if (!s) no(`${id || "That"} isn't in suppliers.csv. Use --supplier with an id from it.`);
  if (!q || q.id !== about) no(q ? `The question about ${id} is whether it's the same supplier as ${q.id}.` : `There's no question about ${id}.`);
  if (!owner.includes(name)) no(`Only the owner can answer this: ${owner.join(" or ")}.`);
  if (!["yes", "no"].includes(answer)) no("The answer is yes or no, with --answer.");
  talked(why, no);
  if (q.phone ? digits(number) !== digits(q.phone) : digits(number).length < 7) no(q.phone ? `Call ${q.id}, ${q.name}, on ${q.phone}, the number checked for them.` : "Write down the number you called, with --called.");
  if (!q.phone) source(found, no);
  return { ...recorded(s), checked_on: now, phone: "", called: number, how: "answer", by: name, why, found: q.phone ? "" : found, about, answer };
}

/** A person called, and the supplier read out the ending. */
export function called(setup, { supplier: id, ending, called: number, why, name, second, found, now }) {
  const no = (reason) => { throw new Error(`Not written down. ${reason}`); }, people = setup.policy.checkers || Object.keys(setup.policy.approvers), s = setup.suppliers.find((x) => x.supplier_id === id);
  if (!s) no(`${id || "That"} isn't in suppliers.csv. Use --supplier with an id from it.`);
  if (!people.includes(name)) no(`${name || "Nobody"} isn't one of the checkers in policy.json. They are: ${people.join(", ")}.`);
  if (!ending || ending.toUpperCase() !== s.bank_ending.toUpperCase()) no(`You heard "${ending || "nothing"}" on the phone, and suppliers.csv doesn't say that for ${s.name}. Find out which is right.`);
  talked(why, no);
  const q = question(s, setup), p = phoneFor(s, setup), said = digits(number);
  if (q) no(`${twinWhy(q, s)} ${askTwin(q, s, setup.policy)}`);
  if (said.length < 7) no("Write down the whole number you called, with --called.");
  if (p && said !== digits(p.number)) {
    if (p.twin) no(`Call ${p.number}, the number checked for the supplier you already had.`);
    if (!people.includes(second) || second === name) no(`${number} is a newer number than ${p.number}. Call ${p.number}. If that line is dead, two checkers have to reach them another way. The second one goes in --second, and where the number came from in --found.`);
  }
  if (!p || said !== digits(p.number)) source(found, no);
  return { ...recorded(s), checked_on: now, phone: number, called: number, how: "call", by: name, second: second || "", why, found: p && said === digits(p.number) ? "" : found };
}

/** What the list said the first time the kit saw it. It proves nothing. It only shows later that something moved. */
export const unseen = ({ suppliers, accounts }, now) => suppliers.filter((s) => s.bank_ending && !accounts.some((a) => a.supplier_id === s.supplier_id)).map((s) => ({ ...recorded(s), checked_on: now, phone: s.phone, how: "seen" }));
