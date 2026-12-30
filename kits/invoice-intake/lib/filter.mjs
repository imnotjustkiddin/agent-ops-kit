import { aboutPaying, hasMoney, links, unknown, knownWords } from "./words.mjs";
// Step 1. Who sent it, and is it a bill? Decided before any attachment is opened.

const tidy = (s) => String(s || "").normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
export function has(text, phrases) {
  const t = tidy(text);
  return phrases.filter((p) => new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![\\p{L}\\p{N}])`, "u").test(t));
}

// How many single-letter changes turn one word into another.
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const domainOf = (address) => /^[^@\s<>]+@([^@\s<>]+)$/.exec(String(address || "").trim().toLowerCase())?.[1] || "";
const words = (s) => tidy(s).replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
// Undo the usual disguises: a zero for an o, a one for an l, rn for m, and extra dashes.
export const skeleton = (domain) => domain.split(".").slice(0, -1).join("").replace(/0/g, "o").replace(/1/g, "l").replace(/rn/g, "m").replace(/[^a-z]/g, "");

// Anybody can open an address at one of these, so the part after the @ proves nothing. The whole address has to match.
const SHARED = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|rocketmail|aol|icloud|me|mac|proton|protonmail|pm|gmx|mail|zoho|zohomail|fastmail|hey|tutanota|tuta|yandex|web|qq|163|126|comcast|verizon|att|sbcglobal|bellsouth|cox|charter|earthlink|btinternet|sky|virginmedia|talktalk|orange|wanadoo|free|laposte|t-online|bigpond|shaw|rogers|sympatico|telus)\.(example|com|net|org|co|me|de|fr|ca|ch|at|it|es|nl|be|ru|cn|com\.au|co\.\w\w|com\.\w\w|\w\w)$/;
export const shared = (domain) => SHARED.test(domain);
export const addressesOf = (supplier) => supplier.email_domain.toLowerCase().split(";").map((s) => s.trim()).filter(Boolean);

export function checkSender(message, suppliers) {
  const domain = domainOf(message.from), from = String(message.from).trim().toLowerCase();
  const on = suppliers.map((s) => ({ s, list: addressesOf(s) })), known = on.find(({ list }) => list.includes(from) || (!shared(domain) && list.includes(domain) && on.filter((o) => o.list.includes(domain)).length === 1))?.s;
  if (known) return { status: "listed", supplier: known };
  const loose = on.find(({ list }) => list.includes(domain))?.s;
  if (loose) return { status: "shared", supplier: loose };
  const mine = skeleton(domain), name = words(message.from_name), user = (a) => skeleton(`${a.split("@")[0].replace(/\./g, "")}.x`);
  const like = suppliers.find((s) => {
    const near = addressesOf(s).some((a) => (shared(a.split("@").pop()) ? user(a).length > 3 && distance(user(from), user(a)) <= 2 : [skeleton(a.split("@").pop())].some((theirs) => theirs && (mine.includes(theirs) || distance(mine, theirs) <= 2))));
    return near || [s.name, ...s.other_names.split(";")].some((n) => words(n) && (words(n) === name || (words(n).length > 7 && name.includes(words(n)))));
  });
  return like ? { status: "lookalike", supplier: like } : { status: "stranger", supplier: null };
}

// Returns bill, not_a_bill or hold. When it can't tell, it holds. It never throws a message away.
export function filterMessage(message, { suppliers, rules, policy, orders = [] }) {
  const sender = checkSender(message, suppliers);
  const files = String(message.attachments || "").split(";").map((f) => f.trim()).filter(Boolean);
  const words_ = `${message.subject}\n${message.body}\n${files.join(" ").replace(/[-_.]/g, " ")}`;
  const say = (kind, code, why) => ({ kind, code, why, sender, files });
  const bill = has(words_, rules.bill).length > 0;

  if (sender.status === "lookalike") return say("hold", "lookalike", `${message.from} isn't on your list, but it looks like ${sender.supplier.name} (${sender.supplier.email_domain}). Attachments not opened.`);
  if (sender.status === "shared") return say("hold", "shared_mail", `suppliers.csv lets in anybody at ${sender.supplier.email_domain} as ${sender.supplier.name}. ${message.from} could be a stranger. Attachments not opened.`);
  if (sender.status === "stranger") {
    if (files.length) return say("hold", "stranger", `${message.from} isn't on your supplier list. Attachments not opened.`);
    const link = links(words_)[0], passed = suppliers.find((s) => addressesOf(s).some((a) => words_.toLowerCase().includes(a.includes("@") ? a : `@${a}`)));
    if (passed || (bill && link) || (hasMoney(words_) && (bill || !has(words_, rules.marketing).length))) return say("hold", "stranger", `${message.from} isn't on your supplier list, and there's no file. ${passed ? `It quotes a message from ${passed.name}. Ask for the original.` : `It reads like a bill${link ? `, behind the link ${link}. Nobody should click it` : ", written in the message"}.`}`);
    return say("not_a_bill", "", "Not from a supplier, and nothing attached.");
  }
  // What makes a bill a bill is on the paper, not in the email. "open" says: hold it until the attachment has been read.
  const look = (why) => ({ ...say("hold", "unclear", why), open: files.length > 0 });
  if (has(message.subject, rules.statement).length && has(message.subject, rules.bill).length) return look("The subject says it's a statement and a bill. Read it yourself.");
  if (!files.length && (has(words_, rules.bank_change).length || (!has(words_, rules.statement).length && aboutPaying(words_)))) return say("hold", "bank_change", "It talks about where money goes, and there's no bill with it.");
  // A statement can come with a bill, or be one. Each file gets read, and intake.mjs says which it is.
  if (has(message.subject, rules.statement).length && files.length) return say("bill", "", "");
  if (has(message.subject, rules.statement).length && !hasMoney(words_) && !links(words_).length) return say("not_a_bill", "", "A statement lists bills. It isn't one. Use it to check nothing is missing.");
  if (has(message.subject, rules.credit).length) return say("hold", "credit_note", "A credit note takes money off. Enter it by hand.");
  if (bill && files.length) return say("bill", "", "");
  const link = !files.length && links(words_)[0];
  if (link) return say("hold", "link", `Nothing is attached, and it points to a page: ${link}. If it's a bill, somebody has to fetch it.`);
  if (bill || (!files.length && hasMoney(words_))) return say("hold", "no_attachment", "It talks about a bill or an amount, but nothing is attached. The bill may be in the message itself.");
  if (!files.length && has(words_, rules.marketing).length) return say("not_a_bill", "", "An advertisement.");
  if (files.length) return look("The email doesn't say whether this is a bill.");
  // From a supplier, with nothing attached. One word I don't know is a chat. More than that, and a person reads it.
  if (unknown(words_, knownWords({ rules, policy, orders }, sender.supplier)).length > 1) return say("hold", "unclear", "I can't tell whether this is a bill. Read it yourself.");
  return say("not_a_bill", "", "No bill words, and nothing attached.");
}
