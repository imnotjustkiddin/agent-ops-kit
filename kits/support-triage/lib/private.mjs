// Takes out what the desk must never keep: card numbers, security codes, bank account numbers, passwords.
// It runs on every message as it is read, so nothing after this point has seen them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readCsv, toCsv } from "./csv.mjs";
import { phraseToPattern, PERSON_FIRST } from "./sorter.mjs";

const GAP = String.raw`(?:[^\p{L}\p{N}]|\b(?:and|then|space|dash|to)\b){0,8}`;   // whatever people put between groups of digits
const SAID = "(?:zero|oh|nought|one|two|three|four|five|six|seven|eight|nine|double|triple)";
// Every short way to write "password": pw, p/w, pwd, pword, passwd. "pass" on its own only counts with a colon or "is" after it.
const SECRET = String.raw`(?:p(?:ass)?[ \/\-]?w(?:or)?d?s?|pass ?(?:codes?|phrases?|keys?)|pass(?=\s*(?:[:=]|is\b)))`;
const LOGIN = new RegExp(String.raw`\b(?:${SECRET}|log ?-?ins?|log(?:ged)? in|sign(?:ed)? in|user ?names?|credentials?)\b`, "iu");
// These find card, bank and ID numbers by their shape.
const SHAPES = [
  // Any 13 to 19 digits, whatever is between them. A long tracking number goes too, and that's the right way to be wrong.
  [new RegExp(String.raw`(?<!\p{N})(?:\p{N}${GAP}){12,18}\p{N}(?!\p{N})`, "gu"), "[card number removed]"],
  [new RegExp(String.raw`\b${SAID}(?:[\s,.\-]+${SAID}){3,}\b`, "gi"), "[number removed]"],
  [/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, "[bank number removed]"],
  [/\b[a-z]{2}\d{2}[ -]?[a-z0-9]{4}(?:[ -]?\d{4}){2,6}(?:[ -]?\d{1,3})?\b/gi, "[bank number removed]"],
  [/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, "[ID number removed]"],
];
const passes = (n) => [...n].reverse().reduce((sum, c, i) => sum + (i % 2 ? (c * 2 > 9 ? c * 2 - 9 : c * 2) : +c), 0) % 10 === 0;   // every real card number passes this sum

// The number after one of these words, with up to a few words in between. The words stay, because "the pin got hot" matters.
const CODES = [/\b(account|acct|routing|sort code|iban)\b([^.\n\d]{0,25}|[ \t]*(?:is[ \t]*)?[:=]\s*)(\d[\d -]{4,}\d)/gi, /\b(cvv2?|cvc2?|cid|security (?:code|number)|code|digits|expiry|expires?|exp|pin)\b([^.\n\d]{0,30}|[ \t]*(?:is[ \t]*)?[:=]\s*)(\d[\d\/ ]*[\d\/])(?![\p{L}\d])/giu];
// Unless one of these is in between, or a unit comes after. Then the number belongs to something else.
const NOT_ITS = /[;!?]|\b(?:and|but|so|because|or|orders?|parcels?|tracking|invoices?|ref\w*|items?|call|phone|ring|since|in|by|cost|paid|waited|after|until)\b/i, COUNTS = /^ ?(?:times|minutes|mins?|hours?|days?|weeks?|months?|years?|volts?|watts?|dollars|degrees|ml|cm|mm|miles|people)\b|^ (?:is|was) (?:my|the|our) order\b/i;

// A password is only taken out when they really give one: after "is", a colon or an equals sign, in quote marks, or as one odd-looking word.
// These words are never the password. "My password is not working" and "my password, please delete everything" give nothing away.
const PLAIN = new Set(("a an the my your our his her their its it it's i i'm i've we we're you you're he she they them me us this that these those there here what where when which who why how is are was were be been being am do does did done has have had having will would can could should may might must "
  + "and or but so because as if then than of to in on at by for from with without about into out up off over under after before since until not no never nothing none only just still also too very really now again yet already always please thanks thank hi hello "
  + "wrong right incorrect invalid unknown lost forgotten forgot gone missing broken expired reset changed blocked locked stuck old new fine ok okay good bad useless rubbish hopeless annoying impossible needed required working work works failing fails failed accepted rejected refused recognised recognized saved sent showing asking coming being different same correct strong weak safe secure hacked stolen compromised known "
  + "help think guess need want try tried use used using get got send sent tell told delete remove cancel refund").split(" "));
const BETWEEN = "(?:i|you|we|he|she|want|wanted|set|use|used|need|gave|chose|picked|have|had|for|it|that|this|my|the|account|login|email|site|shop|on|to|with|now)";
const GIVEN = new RegExp(String.raw`^(?:\s+${BETWEEN}){0,5}(?:['’]s\s+|\s+(?:is|was)\s*[:=]?\s+|\s*(?:[:=]+|-+>)\s*)(?:(?:now|still|just|currently|actually)\s+)?`, "iu");
const UNIT = /^\W*[\d.,:]+(?:v|w|kw|hz|ml|l|cm|mm|m|kg|g|oz|lbs?|in|ft|mins?|hrs?|h|s|am|pm|st|nd|rd|th|x|a|b|c|f)(?:\/[\d.,:]*\p{L}+)?\W*$/iu;
const bare = (w) => w.replace(/^[("'“‘]+|[.!?:)"'”’]+$/gu, ""), ordinary = (w) => !w || PLAIN.has(bare(w).toLowerCase().replace(/’/g, "'")) || /n['’]t$/i.test(bare(w)) || /[\uE000[\]]/.test(w);
/** One word that looks made up: letters mixed with digits or odd signs. Not a size, a voltage or an order number. */
const madeUp = (w) => { const b = bare(w); return b.length > 3 && !UNIT.test(b) && !/^#?[A-Z]{1,4}-\d+$/.test(b) && !/[\uE000@[\]]/.test(b) && /\p{L}/u.test(b) && (/\d/.test(b) || /\p{L}[!#$%^*_=+]+[\p{L}\p{N}]/u.test(b)); };
// "The Beatles" and "my dog Rex" start with an ordinary word. A few words with a capital in them, or after a colon, are taken as the secret.
const NAMED = /^(?:the|an?|my|our|your|i|we|you|this|old|new|good)(?:[ \t]+[^\s,;.!?:]+){1,3}(?=[.!?]*(?:[,;\n]|\s|$))/iu;
const ENDS = /^[.!?]*\s*(?:[,;\n]|$|and\b|but\b)|^[.!?]\s/iu;
/** How many letters of what follows are the secret. It stops at the end of the sentence, at a comma and at the first ordinary word. */
const BELOW = /^[ \t]*(?:is[ \t]*)?[:=]?[ \t]*(?:\r?\n[ \t]*)+(?=\S)/i;
function secretIn(rest, colon) {
  const quoted = /^(?:"[^"\n]{2,60}"|“[^”\n]{2,60}”|'[^'\n]{2,60}'(?!\p{L})|‘[^’\n]{2,60}’)/u.exec(rest); if (quoted) return quoted[0].length;
  const name = NAMED.exec(rest)?.[0]; if (name && ENDS.test(rest.slice(name.length)) && !/n['’]t\b|\bnever\b/i.test(name) && (colon || /\s(?!I\b)\p{Lu}/u.test(name))) return name.length;
  let end = 0, first = true, odd = false;
  for (const m of rest.matchAll(/([^\s,;]+)([\s,;]*)/gu)) {
    if (ordinary(m[1]) || (!first && /^(?:orders?|kettles?|parcels?)$/i.test(bare(m[1]))) || (!first && odd && !(madeUp(m[1]) || /^\d+\W*$/.test(m[1])))) break;
    if (first) odd = madeUp(m[1]) || /\d/.test(m[1]);
    end = m.index + (bare(m[1]).length ? m[1].replace(/[.!?)"'”’]+$/u, "").length : m[1].length); first = false;
    if (/[.!?]$/.test(m[1]) || /[,;\n]/.test(m[2])) break;
  }
  return end;
}
function passwords(text, seen) {
  // A cut that took everyday words with it can't be checked by anyone, so it's written down that some went.
  const cutting = (s) => { if (s.split(/\s+/).some((w) => /^[\p{L}'’]{3,}$/u.test(bare(w)) && !/\p{Ll}\p{Lu}/u.test(bare(w)))) seen.push(s); };
  // "Sunflower22 as my passcode", "blue horse is my password": the secret comes first.
  let t = text.replace(new RegExp(String.raw`([^\s,;]+(?:[ \t]+[^\s,;]+){0,3})(\s+(as|is|was|for|being)\s+(?:my|the|our)\s+(?:\p{L}+\s+)?${SECRET}(?!\p{L}))(?!\s+(?:reset|problems?|issues?|pages?|links?|emails?|box|field|screen))`, "giu"), (all, before, after, how) => {
    const w = before.split(/([ \t]+)/); let k = w.length;
    const used = w.length > 2 && /^(?:use|used|using|have|had|set|with|put|chose|picked|it['’]s)$/i.test(w[w.length - 3]);
    if (/^(?:is|was)$/i.test(how)) { while (k > 0 && !ordinary(w[k - 1]) && !(k < w.length && /[.!?:]$/.test(w[k - 1]))) k -= 2; }
    else if (!ordinary(w.at(-1)) && (used || madeUp(w.at(-1)))) k -= 2;
    if (k >= w.length) return all;
    cutting(w.slice(k + 1).join("")); return `${w.slice(0, k + 1).join("")}[removed]${after}`;
  });
  const head = new RegExp(String.raw`\b${SECRET}(?!\p{L})`, "giu"); let out = "", from = 0;
  for (let m; (m = head.exec(t));) {
    const at = m.index + m[0].length, below = BELOW.exec(t.slice(at))?.[0] || "", line = t.slice(at + below.length).split("\n")[0];
    // "Password:" with the secret on the line under it. With no colon, that line has to look like a secret.
    if (below) { const n = /[:=]/.test(below) || /\bis\b/.test(below) ? secretIn(line, line.trim().split(/\s+/).length < 4) : madeUp(line.trim()) ? line.length : 0; if (n) { cutting(line.slice(0, n)); out += `${t.slice(from, at)}${below}[removed]`; from = at + below.length + n; head.lastIndex = from; } continue; }
    const rest = t.slice(at).split("\n")[0], given = GIVEN.exec(rest), gap = given?.[0] ?? /^[\s\-,("']*/.exec(rest)[0];
    const word = /^[^\s,;]*/.exec(rest.slice(gap.length))[0], cut = given ? secretIn(rest.slice(gap.length), /[:=>]\s*$/.test(gap)) : madeUp(word) || /^\d{4,12}[.!?)]*$/.test(word) ? word.replace(/[.!?)"'”’]+$/u, "").length : 0;
    if (!cut) continue;
    if (given) cutting(rest.slice(gap.length, gap.length + cut));
    out += `${t.slice(from, at)}${given && /^\s+\w/.test(gap) ? gap : " "}[removed]`; from = at + gap.length + cut; head.lastIndex = from;
  }
  return out + t.slice(from);
}
// Near any word about logging in, one made-up word is taken for the secret, unless it's called an order or a model.
const mixed = (line, about = LOGIN.test(line)) => (about ? line.replace(/(?<=^|[\s:="'(])[^\s,;@[\]]{5,}/gu, (w, i) => (madeUp(w) && !/^[A-Z]{1,3}\d+\W*$/.test(w) && !/\b(?:orders?|models?|numbers?|versions?|items?|parcels?|tracking|says?|on)\s+$/i.test(line.slice(0, i)) ? w.replace(bare(w), "[removed]") : w)) : line);
const swap = (t, words, how) => words.reduce((x, w) => x.replace(new RegExp(String.raw`(?<![\p{L}\p{N}-])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\p{L}\p{N}])`, "giu"), (seen) => { how.push(seen); return `\uE000${String.fromCharCode(0xE100 + how.length - 1)}\uE001`; }), t);
/** known is the order and product numbers that are really ours. They are lifted out before anything is removed, and put back after. */
export const strip = (text, known = []) => take(text, known, []);
function take(text, known, seen) {
  const kept = [], mine = (Array.isArray(known) ? [...known] : []).sort((a, b) => b.length - a.length);
  let t = String(text ?? "").normalize("NFKC").replace(/[\uE000-\uF8FF]/g, "");
  // Dates are lifted out too. A number that is only digits could also be four digits of a card, so the card rules see it. The rest don't.
  t = swap(t, [...mine.filter((w) => /\p{L}/u.test(w)), ...new Set(t.match(/(?<!\d)(?:19|20)\d\d-\d\d-\d\d(?!\d)/g) || [])], kept);
  for (const [find, put] of SHAPES) t = t.replace(find, (n, ...more) => {
    const digits = n.replace(/\D/g, ""), groups = n.match(/\d+/g) || [], before = t.slice(Math.max(0, more.at(-2) - 20), more.at(-2));
    return put.startsWith("[card") && groups.length > 1 && !passes(digits) && (groups.every((g) => mine.includes(g)) || (/\b(?:orders?|parcels?|invoices?)\b[^.\d]*$/i.test(before) && new Set(groups.map((g) => g.length)).size === 1 && groups[0].length > 4)) ? n : put;
  });
  t = swap(t, mine, kept);
  for (const find of CODES) t = t.replace(find, (all, word, between, n, i, whole) => (n.replace(/\D/g, "").length < 3 || NOT_ITS.test(between) || COUNTS.test(whole.slice(i + all.length)) ? all : `${word}${between}[removed]`));
  // "Login details:" makes the two lines under it count as lines about logging in.
  t = passwords(t, seen).split("\n").map((l, i, all) => ([i - 1, i - 2].some((j) => j >= 0 && LOGIN.test(all[j]) && /:\s*$/.test(all[j])) ? mixed(l, true) : mixed(l))).join("\n");
  return t.replace(/\uE000(.)\uE001/gu, (_, c) => kept[c.charCodeAt(0) - 0xE100]);
}
/** Every order number in orders.csv, and every product number in it or in order-lines.csv: a word with both letters and digits. */
export function knownNumbers(dir) {
  const rows = (f) => { const p = path.join(dir, f); return fs.existsSync(p) ? readCsv(p) : []; }, orders = [...rows("orders.csv"), ...rows("order-lines.csv")];
  const products = orders.flatMap((o) => `${o.items || ""} ${o.item || ""}`.match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || []).filter((w) => /\d/.test(w) && /\p{L}/u.test(w));
  return [...new Set([...orders.map((o) => (o.order_id || "").trim()), ...products].filter((w) => w.length > 2))];
}

const TEXT = ["name", "subject", "body", "text", "reason"];
// What the message is about is read before anything is taken out. If a cut would hide danger, law or a delete request, a note goes in its
// place. It names the topic and never the words, because the words could be the secret. lib/sorter.mjs reads the note.
const WORDS_WENT = "[Taken out with a secret: some ordinary words]", ABOUT = "[Taken out with a secret: something about ";
const topics = (text, rules) => { const low = text.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " "), has = (list) => (list || []).some((p) => phraseToPattern(p).test(low)); return [...rules.order.filter((r) => PERSON_FIRST.includes(r.kind) && has(r.phrases)).map((r) => r.kind), ...(has(rules.the_bank) ? ["the bank"] : []), ...(has(rules.hold_anyway) ? ["how it felt or behaved"] : [])]; };
export const rulesFor = (dir) => { const own = path.join(dir, "rules.json"); return JSON.parse(fs.readFileSync(fs.existsSync(own) ? own : path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "rules.json"), "utf8")); };
/** The same row, without the numbers. */
export function safeRow(row, known = [], rules = null) {
  const seen = [], out = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, TEXT.includes(k) ? take(v, known, seen) : v]));
  if (!rules?.order || !("body" in row)) return out;
  const all = (r) => `${r.subject || ""}\n${r.body || ""}`, left = topics(all(out), rules), lost = topics(all(row), rules).filter((x) => !left.includes(x) && !out.body.includes(`${ABOUT}${x}]`));
  if (lost.length) out.body = `${out.body} ${lost.map((x) => `${ABOUT}${x}]`).join(" ")}`;
  if (seen.length && !out.body.includes(WORDS_WENT)) out.body = `${out.body} ${WORDS_WENT}`;
  return out;
}

const KEEP = {
  "messages.csv": ["id", "received", "thread", "name", "from", "order_id", "subject", "body"],
  "orders.csv": ["order_id", "email", "items", "paid", "shipped_on", "delivered_on", "refunded"],
  "people.csv": ["at", "who", "item", "what", "text", "reason"],
};
/**
 * Clean the owner's own working copy on disk. columns: true also drops every column the desk doesn't use,
 * such as addresses and phone numbers. Returns what it did, in words.
 */
export function cleanFolder(dir, { columns = false } = {}) {
  const did = [], known = knownNumbers(dir), rules = rulesFor(dir);
  for (const [file, keep] of Object.entries(KEEP)) {
    const p = path.join(dir, file); if (!fs.existsSync(p)) continue;
    const rows = readCsv(p); if (!rows.length) continue;
    const had = Object.keys(rows[0]), left = columns ? had.filter((c) => keep.includes(c)) : had, clean = rows.map((r) => safeRow(r, known, rules));
    const changed = rows.filter((r, i) => TEXT.some((c) => c in r && r[c].normalize("NFKC") !== clean[i][c])).length, dropped = had.filter((c) => !left.includes(c));
    if (!changed && !dropped.length) continue;
    fs.writeFileSync(`${p}.new`, toCsv(clean, left)); fs.renameSync(`${p}.new`, p);
    did.push(`${file}: ${[changed && `private numbers taken out of ${changed} row${changed === 1 ? "" : "s"}`, dropped.length && `columns dropped: ${dropped.join(", ")}`].filter(Boolean).join("; ")}.`);
  }
  return did;
}
