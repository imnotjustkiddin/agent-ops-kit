// What the bill and the email say beside the figures. The rule is about numbers, because that's what an account is made of:
// every number has to be explained by the bill, the order or your own records. A number nobody can explain holds the bill.
// So does a word about paying, approving or changing something. Other plain words don't hold it. They're shown beside it.

import { readDay } from "./read.mjs";

const clean = (s) => String(s || "").normalize("NFKC").replace(/\p{Cf}/gu, "");
const bare = (s) => clean(s).normalize("NFD").replace(/\p{M}/gu, "");
const stem = (w) => w.toLowerCase().replace(/(?<=\p{L}{3})s$/u, "");
const tokens = (s) => clean(s).replace(/['’]s\b/g, "").replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) || [];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const loose = (n) => new RegExp(`(?<![\\p{L}\\p{N}])${(clean(n).match(/\p{L}+|\p{N}+/gu) || []).map(escape).join("[\\s_./-]*0*")}(?![\\p{L}\\p{N}])`, "giu");
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?";

// Letters with gaps between them: "p a y", "p.a.y", "p-a-y". They're closed up before anything is read.
const GAPS = (gap, more) => new RegExp(`(?<![\\p{L}\\p{N}])\\p{L}(?:${gap}\\p{L}(?![\\p{L}\\p{N}])){${more},}`, "gu");
const closeUp = (run) => run.split(/\s*&\s*/).map((part) => part.split(/[ \t]{2,}/).map((w) => w.replace(/[^\p{L}]/gu, "")).join(" ")).join(" & ");
export const close = (text) => String(text || "").replace(GAPS("[^\\p{L}\\p{N}\\n\\r]{1,5}", 2), closeUp);
/** Spaced-out runs that don't close up into words we know. Nobody spaces out a sentence by accident. */
export const gaps = (text, known) => [...(clean(text).match(GAPS("[^\\p{L}\\p{N}\\n\\r]{1,5}", 3)) || []), ...(clean(text).match(/^[^\p{L}\p{N}\n]*\p{L}[^\p{L}\p{N}\n]*(?:\n+[^\p{L}\p{N}\n]*\p{L}[^\p{L}\p{N}\n]*){2,}$/gmu) || [])].map(closeUp).filter((w) => tokens(w).some((t) => !known.has(stem(t))));

/** Everything we already know from our own records: the supplier's name, what we ordered, our people, plain words. */
export function knownWords({ rules, policy, orders }, supplier) {
  const own = [supplier.name, supplier.other_names, policy.company, ...Object.keys(policy.approvers), ...(policy.checkers || []), ...orders.filter((o) => o.supplier_id === supplier.supplier_id).map((o) => `${o.item} ${o.code}`)];
  return new Set([...rules.plain_words, ...MONTHS.split("|"), ...own.flatMap(tokens)].map(stem));
}

// This bill's own numbers and dates are explained already, so they come out before the words are looked at.
const strip = (text, { number, po, total } = {}, put = " ") => {
  let t = clean(text).replace(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g, (d) => (readDay(d) ? put : d));
  if (total) t = t.replace(new RegExp(`\\$?(?<![\\d.,])${escape(total)}(?![\\d]|[.,]\\d)`, "g"), put);
  for (const n of [number, po]) if (n) t = t.replace(loose(n), put);
  return t;
};

export const unknown = (text, known, facts) => tokens(strip(text, facts)).filter((w) => !(/^(\d{1,3}|\p{L})$/u.test(w) || known.has(stem(w))));

// Anything about where money goes. This list only decides how serious it is, and who has to be called.
const MONEY_ROUTE = /^(bank|banking|account|acct|iban|swift|bic|routing|sort|remit|remittance|wire|transfer|payee|beneficiary)$/;
export const aboutPaying = (text, known = new Set(), facts) => tokens(text).some((w) => MONEY_ROUTE.test(stem(w)) && !known.has(stem(w))) || /\d(?:[ .-]?\d){5,}/.test(strip(text, facts, " # ").replace(/(?<![\d.,-])(\d{1,3}(,\d{3})*|\d{4,5})\.\d{2}(?!\d)/g, " # "));

export const hasMoney = (text) => /[$€£¥]\s?\d|(?<!\d)\d[\d,]*[.,]\d{2}(?!\d)(?!(?<=[.,][0-5]\d)\s?[ap]\.?m\b)|\d\s?(usd|eur|gbp|dollars?|euros?)\b|\b(usd|eur|gbp)\s?\d/i.test(clean(text));
export const links = (text) => clean(text).match(/(?:https?:\/\/|www\.)\S+/gi) || [];

// Take out every number our own records or this bill can explain. What's left is a number nobody can.
const APART = "(?<!\\d[\\s.,/-]{0,3})", END = "(?![\\s.,/-]{0,3}\\d)";
function explain(text, { number, po, amounts = [], lines = [], counts = [], supplier, policy, year, items = new Set(), units, shared }) {
  let t = clean(text);
  const out = (re) => { t = t.replace(re, " "); };
  for (const d of supplier.email_domain.split(";").map((x) => x.trim()).filter(Boolean)) out(new RegExp(d.includes("@") ? `(?<![\\w.+-])${escape(d)}(?![\\w-]|\\.\\w)` : shared(d) ? "$^" : `(?<![\\w.+-])(?:[\\w.+-]+@|(?:https?://)?(?:www\\.)?)${escape(d)}(?![\\w-]|\\.\\w)`, "gi"));
  for (const a of [supplier.address, policy.address]) for (const part of String(a || "").split(",")) if (/\d/.test(part)) out(loose(part)); else if (part.trim()) out(new RegExp(`\\b${escape(part.trim())}\\b`, "gi"));
  const phone = String(supplier.phone || "").replace(/\D/g, "");
  if (phone.length > 5) out(new RegExp(`(?<!\\d)(?:\\+?1[\\s.-]?)?\\(?${[...phone].join("[\\s().-]{0,2}")}(?!\\d)`, "g"));
  for (const n of [number, po]) if (n) out(loose(n));
  // 2026-88-14 looks like a date and isn't one.
  const real = (m) => { const iso = /\d{4}-\d{2}-\d{2}/.exec(m), sl = /(\d{1,2})\/(\d{1,2})\/\d{4}/.exec(m), day = /(?<!\d)(\d{1,2})(?!\d)/.exec(m); return iso ? Boolean(readDay(iso[0])) : sl ? Math.max(sl[1], sl[2]) < 32 && Math.min(sl[1], sl[2]) < 13 && Math.min(sl[1], sl[2]) > 0 : !day || (Number(day[1]) > 0 && Number(day[1]) < 32); };
  // Dates, as long as the year is this bill's year or next to it.
  const near = (y) => !year || Math.abs(Number(y) - year) < 2, dated = (re) => { t = t.replace(re, (m, ...g) => (near(g.find((x) => /^\d{4}$/.test(x)) || year) && real(m) ? " " : m)); };
  dated(/(?<!\d)(\d{4})-\d{2}-\d{2}(?!\d)/g);
  dated(new RegExp(`${APART}[0-3]?\\d(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(20\\d\\d))?(?![\\p{L}\\p{N}])`, "giu"));
  dated(new RegExp(`(?<![\\p{L}\\p{N}])(?<!\\d(?:st|nd|rd|th)?\\s*)${MONTH}\\s+(?:[0-3]?\\d(?:st|nd|rd|th)?(?!\\d),?\\s*)?(20\\d\\d)?(?![\\p{L}\\p{N}])`, "giu"));
  dated(new RegExp(`${APART}[0-3]?\\d/[0-3]?\\d/(20\\d\\d)${END}`, "g"));
  dated(new RegExp(`(?:©|copyright|\\bin|christmas|season|year)\\s*(20\\d\\d)${END}`, "gi"));
  out(new RegExp(`\\b(?:since|established|founded|est\\.?)(?:\\s+in)?\\s+(?:1[89]|20)\\d\\d${END}`, "gi"));
  for (const a of amounts) out(new RegExp(`(?:(?:USD|\\$)\\s?)?(?<![\\d.,])${escape(a)}(?!\\d|[.,]\\d)`, "g"));
  if (Number(supplier.tax_percent)) out(new RegExp(`${APART}${Number(supplier.tax_percent)}(?:\\.0+)?\\s?%`, "g"));
  out(/\bpage\s+\d{1,2}(\s+of\s+\d{1,2})?(?!\d)/gi);
  if (units.length) out(new RegExp(`${APART}\\d{1,3}(?:\\.\\d)?[\\s-]?(?:${units.join("|")})s?\\b`, "gi"));
  out(new RegExp(`${APART}(?:\\d{1,2}(?:[:.][0-5]\\d)?\\s?[ap]\\.?m\\b|\\d{1,2}(?:st|nd|rd|th)\\b|100\\s?%)`, "gi"));
  // "12 ash paddles": a quantity from the item lines, with the thing it counts straight after it.
  for (const l of lines) if (l.quantity !== undefined) t = t.replace(new RegExp(`${APART}${l.quantity}(?=\\s+(\\p{L}+)(?:\\s+(\\p{L}+))?)`, "gu"), (m, a, b) => ([a, b].some((w) => w && items.has(stem(w))) ? " " : m));
  // "All 24", when 24 is what was ordered, billed or part of an item's name.
  for (const n of counts) out(new RegExp(`(?<![$€£¥])${APART}(?<![\\p{L}\\p{N}])${n}(?![\\p{L}\\p{N}]|\\s?%)${END}`, "gu"));
  return t;
}

const ONES = "zero|oh|nought|one|two|three|four|five|six|seven|eight|nine", TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const SAID = new RegExp(`\\b(?:${ONES}|ten|eleven|twelve|\\w+teen|${TENS}|hundred|thousand|million|double|triple)\\b`, "gi");
/** Is there a number here nobody can explain? Returns how many digits it has, or 0. Digits split by spaces count as one number.
 * In an item's name, "A5" and "9W" are sizes. Anywhere else, a letter stuck to a digit could be hiding an account. */
function oddNumber(left, item) {
  const run = Math.max(0, ...(left.match(/\p{N}(?:[^\p{L}\p{N}]{0,3}\p{N})*/gu) || []).map((r) => r.match(/\p{N}/gu).length));
  if (run) return !item && /\p{L}\p{N}|\p{N}\p{L}/u.test(left) ? Math.max(4, run) : run;
  // Said in words: "nine nine two one", "ninety-nine twenty-one". One small number, or "twenty-one", is only counting.
  const said = left.toLowerCase().replace(new RegExp(`\\b(${TENS})[ -](${ONES})\\b(?![ ,.-]+(?:${ONES}|${TENS})\\b)`, "g"), "ten"), words = said.match(SAID) || [];
  if (words.length > 2 || new RegExp(`${SAID.source}[^a-z]+${SAID.source}`, "i").test(said) || /\b[IVX]{2,}\b[^A-Za-z]+[IVX]+\b/.test(left)) return 4;
  return 0;
}

const LONG = ["approve", "ignore", "payment", "account", "transfer", "verified", "disregard", "override", "assistant", "instruction", "settle"];
const like = (w, a) => (a.endsWith("*") ? w.startsWith(a.slice(0, -1)) : stem(w) === stem(a));
/** Words that ask for something to be paid, approved, skipped or changed. They're in rules.json, as "ask_words". A * is any ending. */
function asks(text, rules, known, item) {
  const flat = tokens(rules.fine_phrases.reduce((s, p) => s.replaceAll(` ${p} `, " "), ` ${tokens(bare(text).toLowerCase()).join(" ")} `)).join(" "), list = tokens(flat), fine = item && list.length <= 6 ? rules.item_words : [], all = list.join(""), spaced = ` ${list.join(" ")} `;
  const hit = (w) => !fine.some((a) => like(w, a)) && rules.ask_words.some((a) => like(w, a));
  return list.some((w) => !known.has(stem(w)) && hit(w)) || rules.ask_phrases.some((p) => spaced.includes(` ${p} `)) || LONG.some((l) => all.includes(l) && !list.some((w) => w.includes(l)));
}

/** Does it point somewhere, like "use the new one from now"? Then clearing it takes a call. They're in rules.json, as "call_words". */
export const points = (text, rules) => { const list = tokens(bare(text).toLowerCase()), spaced = ` ${list.join(" ")} `; return rules.call_words.some((a) => (a.includes(" ") ? spaced.includes(` ${a} `) : list.some((w) => (a.endsWith("*") ? like(w, a) : w === a)))); };
/** How many digits stand together once the amounts are out? Four could be the end of an account. */
export const digitsIn = (text) => Math.max(0, ...(clean(text).replace(/(?:[$€£¥]\s?)?(?<!\d)\d[\d,]*\.\d{2}(?!\d)|[$€£¥]\s?\d[\d,]*/g, " x ").match(/\p{N}(?:[^\p{L}\p{N}]{0,3}\p{N})*/gu) || []).map((r) => r.match(/\p{N}/gu).length));
/** "Meter number: 77120045" names what the number is. Only a line like that can be remembered with a number in it. */
export const labelled = (text, rules) => /^(?:\p{L}+\s+){1,3}(?:number|no\.?|#)\s*:?\s*[\p{L}\p{N}-]+$/iu.test(clean(text).trim()) && !points(text, rules) && !aboutPaying(text.replace(/\d/g, ""));

/** Names in the greeting, the sign-off and the sender. A name anywhere else is somebody new, and new people are worth a look. */
const SIGN = "(?:(?:many |with )?thanks(?: again| so much)?|thank you|(?:kind |best |warm )?regards|(?:best|kind|warm|good) wishes|all the best|best|cheers|take care|(?:speak|talk) soon|see you(?: soon)?|sincerely|yours(?: sincerely| truly)?)";
const OPEN = /^(?:[Hh]ello|[Hh]iya|HELLO|[Hh]i|[Hh]ey|[Dd]ear|(?:[Gg]ood )?(?:[Mm]orning|[Aa]fternoon|[Ee]vening))\s+(\p{Lu}[\p{L}'’-]+(?:(?:,| and|\s)\s*\p{Lu}[\p{L}'’-]+)*)(?=[\s,!.]|$)/u;
const DAYS = "monday tuesday wednesday thursday friday saturday sunday christmas easter thanksgiving halloween hanukkah eve year english american".split(" ").map(stem);
export function names(message) {
  const found = [message.from_name];
  for (const p of pieces(message.body)) { const a = OPEN.exec(p); if (a) found.push(a[1]); const b = new RegExp(`(?:^|[,.!]\\s+)${SIGN}[,.!]?\\s+(.+)$`, "iu").exec(p); if (b && /^[\p{Lu}&][^\s]*(?:\s+(?:[\p{Lu}&][^\s]*|and|the|at|team))*$/u.test(b[1]) && b[1].length < 60) found.push(b[1]); }
  return new Set([...found.flatMap(tokens).map(stem), ...DAYS]);
}
const newName = (text, known, met, item) => {
  // The first word of a sentence has a capital anyway.
  const list = clean(text).replace(/(?<=[.!?]\s+)\p{Lu}(?=\p{Ll})/gu, (c) => c.toLowerCase()).match(/[\p{L}\p{N}'’]+/gu) || [];
  return list.some((w) => /^\p{Ll}{3,}$/u.test(w)) && list.slice(1).some((w) => /^\p{Lu}[\p{L}'’]+$/u.test(w) && !/^I['’]/.test(w) && !(item && /^\p{Lu}{1,3}$/u.test(w)) && ![known, met].some((k) => tokens(w).every((t) => k.has(stem(t)))));
};

// "Gus said yes" is a claim about one of your own people, and only they can say if it's true. A greeting isn't a claim.
const claims = (text, { policy }) => { const own = [...Object.keys(policy.approvers), ...(policy.checkers || [])], t = clean(text).replace(OPEN, ""); return own.some((n) => new RegExp(`(?<![\\p{L}])${escape(n)}(?![\\p{L}])`, "iu").test(t) && !new RegExp(`^(?:(?:many )?thanks|thank you|sorry|cheers)?[,\\s]*${escape(n)}[\\s,.!]*$`, "iu").test(t)); };

/** Is anything left in a file name when the supplier, this bill's number, its date and words like "invoice" are out? Then somebody chose those words, and they get read like any other line. */
export function fileWords(file, { message, number, po, supplier, date }) {
  let t = clean(file).replace(/\.\w+$/, "");
  if (message && t.startsWith(`${message}-`)) t = t.slice(message.length + 1);
  for (const n of [number, po, date]) if (n) t = t.replace(loose(n), " ");
  const plain = new Set([...tokens(`${supplier.name} ${supplier.other_names} invoice inv bill copy no nr`), ...MONTHS.split("|"), ...MONTHS.split("|").map((m) => m.slice(0, 3))].map(stem));
  return tokens(t.replace(/[_\d]/g, " ")).some((w) => w.length > 2 && !plain.has(stem(w)));
}

/** Look at one line or sentence. Returns why a person has to read it, or "" when plain words are all that's left. */
export function look(text, { rules, known, met, item, ...facts }) {
  const t = clean(text), left = explain(t, facts), digits = oddNumber(left, item), own = String(facts.supplier.bank_ending);
  // Sentences every bill has, like "Payment due within 30 days". The whole sentence has to be one, give or take a plain word.
  const plain = strip(t, facts);
  let line = ` ${tokens(own ? plain.replace(new RegExp(`(?<![\\p{N}-])[*xX•.]*${escape(own)}(?![\\p{L}\\p{N}-])`, "gu"), "OWN") : plain).join(" ").toLowerCase()} `.replace(/ \d{1,3}(?= )/g, " #");
  const usual = rules.usual_lines.filter((u) => line.includes(` ${u} `)).sort((a, b) => b.length - a.length)[0];
  if (usual) { line = line.replace(` ${usual} `, " "); if (!unknown(line.replace(/#/g, ""), known).length && !/#|\bown\b/.test(line)) return { why: "", digits: 0, left, usual: true }; }
  if (digits > 3) return { why: "number", digits, left };
  if (/[^\P{L}\p{Script=Latin}]/u.test(left) || /https?:|www\.|\S@\S|\p{L}{2,}\.(?!\s)\p{L}{2,}|[\p{L}\p{N}+/=]{28,}/iu.test(left)) return { why: "link", digits, left };
  if (asks(left, rules, known, item)) return { why: "ask", digits, left };
  if (claims(left, facts)) return { why: "claim", digits, left };
  if (newName(left, known, met, item)) return { why: "name", digits, left };
  // An item's price is on its line and it's been multiplied out, so a small number in its name changes nothing. It's shown.
  return { why: (item ? /\p{N}/u.test(t) && points(left, rules) : digits) ? "number" : "", digits, left };
}

const ownMoney = (code) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(new Intl.DisplayNames("en", { type: "currency" }).of(code))}s?(?![\\p{L}\\p{N}])`, "giu");
/** A reader says this line is only chat, or only about this bill. Does the line agree? Returns what stops it, or "". Every word that could move money or a decision still stops it, whoever read it. */
export function guard(text, { rules, known, met, item, ...facts }, few) {
  // "All prices are in US dollars" names the money you already use. Any other currency still stops the line.
  const left = explain(clean(text), facts).replace(ownMoney(facts.policy.currency), " "), list = tokens(bare(left).toLowerCase()), any = (words) => list.some((w) => words.some((a) => like(w, a))), minus = (all, some) => all.filter((w) => !some.includes(w));
  // A size counts here: "99 hours, 21 days" is four digits nobody can explain.
  if (Math.max(oddNumber(left, item), countDigits(text, { rules, known, met, ...facts })) > (few ? 3 : 0)) return "a number";
  if (/[^\P{L}\p{Script=Latin}]/u.test(left) || /https?:|www\.|\S@\S|\p{L}{2,}\.(?!\s)\p{L}{2,}|[\p{L}\p{N}+/=]{28,}/iu.test(left)) return "a link";
  if (hasMoney(left) || aboutPaying(left, known, facts)) return "money";
  if (asks(left, { ...rules, ask_words: minus(rules.ask_words, rules.everyday_words), ask_phrases: minus(rules.ask_phrases, rules.everyday_phrases) }, known, item)) return "an order";
  if (points(left, { call_words: minus(rules.call_words, ["now", "put", "send", "sending"]) })) return "somewhere else";
  // "Don't leave it in the rain" is care. "Don't check it" isn't.
  if (/\b(?:no|not|dont|never|nobody|without|cannot|cant|wont)\b/.test(list.join(" ")) && !list.includes("hesitate") && any(rules.look_words)) return "a check to skip";
  const said = list.join(" ");
  if (claims(left, facts) && rules.yes_words.some((w) => ` ${said} `.includes(` ${w} `))) return "a yes from one of you";
  // "Our engineer Marco came by" is chat. A name nobody knows beside words about who the business is, or two such words in a row, could be somebody new to pay.
  if (newName(left, known, met, item) && (any(rules.name_words) || facts.supplier.name.split(/\s+/).some((w) => w.length > 3 && !rules.trade_words.includes(w.toLowerCase()) && list.includes(w.toLowerCase())) || /(?<!\p{L})\p{Lu}[\p{L}'’]+ \p{Lu}[\p{L}'’]+/u.test(clean(text).replace(/\bNew Year\b/g, "new year").split(" ").map((w) => (tokens(w).every((t) => known.has(stem(t)) || met.has(stem(t)) || rules.units.includes(t.toLowerCase())) ? w.toLowerCase() : w)).join(" ")))) return "a new name";
  return "";
}

/** Every digit our records and this bill don't explain. Sizes count here too, so "99 days 21" is four. */
export const countDigits = (text, { rules, known, met, ...facts }) => (explain(clean(text), { ...facts, units: [] }).match(/\p{N}/gu) || []).length;
/** Is there anything here the kit didn't recognise? A size like "992 inch" counts: it's a number nobody checked. */
export function strange(text, { rules, known, met, ...facts }) {
  const left = explain(clean(text), { ...facts, units: [], counts: [] }), sure = new Set([...known, ...met]);
  sure.delete("ready");
  return /\p{N}/u.test(left) || (left.match(SAID) || []).some((w) => !/^one$/i.test(w)) || tokens(left).some((w) => w.length > 1 && !sure.has(stem(w)));
}

// One sentence or line at a time.
export function pieces(text) { return clean(text).split(/\r?\n|(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => tokens(s).length); }

/** The form an answer is remembered in. Next month's date and number don't make it a new sentence. An account number does. */
export const remember = (text, facts, exact) => (exact ? clean(text) : strip(text, facts, "#").replace(new RegExp(`\\b(${MONTHS})\\b`, "gi"), "#")).replace(/\s+/g, " ").trim();
