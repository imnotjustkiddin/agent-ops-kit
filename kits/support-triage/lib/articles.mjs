// Reads the help articles and finds the part that answers a question. It matches words. It never writes.
import fs from "node:fs";
import path from "node:path";

const STOP = new Set("a an and are as at be been but by can could did do does for from get got had has have hi how i if in into is it its just me my no not of on or our out please should so some that the their them there they this to too up us was we were what when where which who why will with would you your am any about need tell much many t s d ll re ve im thanks thank hello also one".split(" "));
const stem = (w) => {
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3).replace(/(.)\1$/, "$1");
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2).replace(/(.)\1$/, "$1");
  else if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w.length > 4 ? w.replace(/e$/, "") : w;
};
export const words = (text) => (String(text).toLowerCase().replace(/[’']s\b/g, "").replace(/[’']/g, "").match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w)).map(stem);

/** Every section of every article that is live on this day. today is written 2026-12-10. */
export function readArticles(dir, today) {
  if (dir === null) return [];   // somebody else's desk with no articles yet: nothing is answered, and the rest still runs
  if (!fs.existsSync(dir)) throw new Error(`I can't find the help folder ${dir}. The desk only answers from articles, so it needs one.`);
  const out = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n/g, "\n");
    const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) throw new Error(`help/${file} needs a block between two --- lines at the top, with title, owner and review_by.`);
    const meta = Object.fromEntries(m[1].split("\n").map((l) => l.match(/^([a-z_]+):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
    for (const k of ["title", "owner", "review_by"]) if (!meta[k]) throw new Error(`help/${file} has no ${k}.`);
    for (const k of ["review_by", "live_from"]) if (meta[k] && !/^\d{4}-\d{2}-\d{2}$/.test(meta[k])) throw new Error(`help/${file}: write ${k} like 2026-12-24.`);
    if (meta.live_from && meta.live_from > today) continue;
    for (const part of m[2].split(/^## /m).slice(1)) {
      const [heading, ...body] = part.split("\n");
      out.push({ ref: `${file} > ${heading.trim()}`, file, heading: heading.trim(), text: body.join("\n").trim(), ...meta, overdue: meta.review_by < today });
    }
  }
  return out;
}

// Words that say nothing about which article is needed. "Kettle" is on every page here. Put your own product's name in.
const FILLER = new Set(words("kettle classic travel use using get want need like know wonder question ask one thing new still really actually quick best way possible able ok fine another aunt uncle sister brother mother father friend off here there live"));
const partWords = (s) => new Set(words(`${s.title} ${s.heading} ${s.also || ""} ${s.text}`));
/** What they asked about that the article never mentions. "Do you sell spare filters?" isn't answered by a page about spare lids. */
export const missing = (question, s) => { const have = partWords(s), last = question.split(/(?<=[.!?])\s+/).at(-1); return [...new Set(words(last))].filter((w) => !have.has(w) && !FILLER.has(w) && !/^\d+$/.test(w)); };

/** The best section for one question, or null. It would rather find nothing than guess. */
export function find(question, sections, { need = 0.5 } = {}) {
  const asked = [...new Set(words(question))].filter((w) => !FILLER.has(w) && !/^\d+$/.test(w));
  if (!asked.length || !sections.length) return null;
  const docs = sections.map((s) => { const head = words(`${s.title} ${s.heading} ${s.also || ""}`); return { s, t: [...head, ...head, ...words(s.text)] }; });
  const weight = asked.map((w) => { const n = docs.filter((d) => d.t.includes(w)).length; return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)); });
  const total = weight.reduce((a, b) => a + b, 0), average = docs.reduce((n, d) => n + d.t.length, 0) / docs.length;
  let best = null, next = 0;
  for (const { s, t } of docs) {
    let score = 0, covered = 0;
    asked.forEach((w, i) => { const c = t.filter((x) => x === w).length; if (c) { covered += weight[i]; score += weight[i] * c * 2.2 / (c + 1.2 * (0.25 + 0.75 * t.length / average)); } });
    covered /= total;
    const points = score * covered;
    if (covered >= need && (!best || points > best.score)) { next = best?.score || 0; best = { ...s, score: points, covered }; }
    else if (covered >= need) next = Math.max(next, points);
  }
  return best && next > best.score * 0.9 ? null : best;   // two pages fit equally well, so it's a guess
}

/**
 * The section the first reader picked for this question. Their pick beats a word search, and it isn't taken on trust:
 * the page has to share a word with the question, or it isn't used. Pages are written "size.md" or "size.md > Heading".
 */
export function picked(question, sections, pages) {
  const asked = words(question).filter((w) => !FILLER.has(w)), mine = sections.filter((s) => pages.some((p) => p === s.file || p === s.ref));
  const shared = (s) => { const have = partWords(s); return asked.filter((w) => have.has(w)).length; };
  return mine.filter(shared).sort((a, b) => shared(b) - shared(a))[0] || null;
}

// An ask starts like a question ("will it", "what does", "how long is") or like a request ("I need", "please", "tell me").
const AUX = "(?:do|does|did|can|could|is|are|was|were|will|would|should|may|have|has)", IT = "(?:you|i|it|its|the|they|this|that|these|those|there|we|my|your|he|she|any\\w*|one)";
const TURNED = new RegExp(`^(?:(?:also|please|then|and|so) )*(?:${AUX}(?:n't)? ${IT}\\b|(?:what|why|how)(?:'s| (?:\\S+ ){0,2}${AUX}\\b| to\\b))`, "i");
const OPENS = new RegExp(`^(?:where|when|which|who)(?:'s| (?:\\S+ ){0,2}${AUX}\\b)`, "i");   // in the middle of a sentence, "which was nice" isn't a question
const INDIRECT = /^(?:also )?(?:whether|what|where|when|which|who|why|how)\b/i;
const REQUEST = /^(?:(?:also|and|then|by the way),? )*(?:please|plus|also|tell me|let me know|send me|any chance|(?:i|we)(?:'d| would|'ll|'m| am)?(?: also| really| just| still)*(?: need| want| like| love| wonder| wondering)(?! it\b| them\b))/i;
const JOIN = /(,?\s+(?:and|plus|or|but|so)\s+|[,;]\s+)/i;
/** Is this piece of a sentence asking for something? asked: an earlier piece of the same sentence already was. */
const isAsk = (piece, asked, mark) => TURNED.test(piece) || REQUEST.test(piece) || ((mark || asked) && INDIRECT.test(piece));
/** One message as pieces, {text, ask}. "Will it work here and what does it hold" is two. lead is what was said just before it in the sentence. */
export function pieces(body) {
  const out = [];
  for (const whole of body.replace(/[’]/g, "'").replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const mark = whole.endsWith("?"), bits = whole.split(JOIN), mine = [{ text: bits[0], ask: isAsk(bits[0], false, mark) || OPENS.test(bits[0]) || /\b(?:tell me|know|wonder\w*)\b/i.test(bits[0]) }];
    for (let i = 1; i < bits.length; i += 2) {
      const last = mine.at(-1);
      if (/^(?:also|and|so|then|plus|please|ps|hi|hello|thanks)$/i.test(last.text)) { last.text += bits[i] + bits[i + 1]; last.ask = isAsk(bits[i + 1], false, mark); }
      else if (!isAsk(bits[i + 1], mine.some((x) => x.ask), mark)) last.text += bits[i] + bits[i + 1];
      else mine.push({ text: bits[i + 1], ask: true, lead: last.ask ? "" : last.text + bits[i] });
    }
    if (mark && !mine.some((x) => x.ask)) mine.at(-1).ask = true;
    if (mark) for (const x of mine) if (!x.text.endsWith("?")) x.text += "?";
    out.push(...mine);
  }
  return out;
}
/** The separate things a customer asked. A short one like "How do I clean it?" borrows the sentence before it. */
export function questionsIn(body) {
  const all = pieces(body), out = all.flatMap((p, i) => (p.ask ? [words(p.text).length < 3 && i && !p.lead && !all[i - 1].ask ? `${all[i - 1].text} ${p.text}` : (p.lead || "") + p.text] : []));
  return out.length ? out : [body.replace(/\s+/g, " ").trim()];
}
