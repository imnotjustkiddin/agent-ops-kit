// What has to be true before words go out: the numbers are in the proof, the words aren't somebody else's, and nobody is in it without saying yes.
// Code can match a number, a run of words or a signed form. It can't tell what a sentence means. So everything here either refuses, or says out loud what a person has to read.
import fs from "node:fs"; import path from "node:path"; import { ROOT, words, plain, print, day } from "./files.mjs";

// ---------- numbers
const UNIT = Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((w, i) => [w, i])), TENS = Object.fromEntries("twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, 20 + i * 10])), BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, lakh: 1e5, crore: 1e7, k: 1e3, m: 1e6, bn: 1e9 };
const VAGUE = { half: "half", halved: "half", double: "double", doubled: "double", doubles: "double", triple: "triple", tripled: "triple", triples: "triple", tripling: "triple", trebling: "triple", doubling: "double", halving: "half", halves: "half", treble: "triple", trebled: "triple", quadruple: "4x", quadrupled: "4x", quintuple: "5x", quintupled: "5x", umpteen: "umpteen", zillion: "zillions", zillions: "zillions", billions: "billions", twice: "2", dozen: "12", dozens: "dozens", hundreds: "hundreds", thousands: "thousands", millions: "millions", quarter: "quarter", quarters: "quarter" };
const FOLD = /^(?!scaf|un|blind|mani|bill|re|en)([a-z]+)fold$/, PART = /^(third|fifth|sixth|seventh|eighth|ninth|tenth|hundredth)(s?)$/;
/** Every number in some words, whether it's written 40,000, 40k or forty thousand. A lone "one" isn't counted, because it's nearly always "one of our jobs". */
const counted = new Map(); export const figures = text => { if (!counted.has(text)) counted.set(text, count(text)); return counted.get(text); };
function count(text) {
  const toks = String(text).normalize("NFKC").toLowerCase().replace(/(\d)[,](?=\d{3}\b)/g, "$1").replace(/\b(?:an|one) hour and a half\b/g, "90 minutes").replace(/\bhalf an hour\b/g, "30 minutes").replace(/per cent|percent(?!age)/g, "%").replace(/×/g, "x").replace(/[-\u2010-\u2014]/g, " ").match(/\d{1,2}:\d{2}|\d+(?:\.\d+)?x(?![a-z])|\d+(?:\.\d+)?|[a-z']+|%/g) || [], out = []; let cur = null, word = false;
  const end = pct => { if (cur !== null && !(word && cur === 1 && !pct)) out.push(cur + (pct ? "%" : "")); cur = null; word = false; };
  for (const [i, t] of toks.entries()) {
    if (t === "%") { if (cur === null) out.push("a percentage"); end(true); continue; } if (/^\d.*x$/.test(t)) { end(); out.push(t); continue; } if (/^\d+:\d/.test(t)) { end(); out.push(t); continue; }
    if (/^\d/.test(t)) { end(); cur = +t; continue; }
    if (t in UNIT || t in TENS) { const v = UNIT[t] ?? TENS[t]; if (cur !== null && word && (cur % 100 === 0 && cur || cur % 10 === 0 && cur % 100 >= 20 && v < 10)) cur += v; else { end(); cur = v; } word = true; continue; }
    if (t in BIG && (cur !== null || t.length > 2 && /^(a|an|the)$/.test(toks[i - 1] || ""))) { cur = cur ?? 1; cur = cur >= 1000 && BIG[t] === 100 ? cur + 0 : cur * BIG[t]; word = false; continue; }
    if (t === "and" && word === false && cur !== null && cur % 100 === 0 && (toks[i + 1] in UNIT || toks[i + 1] in TENS)) { word = true; continue; }
    end(); if (VAGUE[t]) out.push(VAGUE[t]); else if (t in BIG && t.length > 2) out.push(t); else if (FOLD.test(t)) { const b = t.match(FOLD)[1]; out.push(b === "two" ? "double" : b === "three" ? "triple" : (UNIT[b] ?? TENS[b] ?? BIG[b] ?? b) + "x"); } // fourfold isn't the same claim as four
    else { const p = t.match(PART); if (p && (p[2] || toks[i - 1] !== "the" && /^(of|more|less|fewer|off|cheaper|faster)$/.test(toks[i + 1] || ""))) out.push(p[1]); }
  }
  end(); return [...new Set(out)];
}
const has = (set, f) => set.has(f) || !f.endsWith("%") && set.has(f + "%");
const SENTENCE = /(?<=[.?!][”"’']?)\s+|\n+/, sentences = t => String(t).split(SENTENCE).map(s => s.trim()).filter(Boolean);
/** A file as whole sentences, keeping 1.5, 30% and £4 as they are. "5 million" isn't in a file that says "1.5 million", or "It isn't true that 5 million". */
const split = new Map(), quotes = (text, json) => { const k = json + text; if (!split.has(k)) split.set(k, cutUp(text, json)); return split.get(k); };
function cutUp(text, json) {
  if (json) try { const out = [], walk = v => typeof v === "string" ? out.push(v) : v && typeof v === "object" ? Object.values(v).forEach(walk) : v != null && out.push(String(v)); walk(JSON.parse(text)); text = out.join("\n"); } catch { /* read it as it is */ }
  return sentences(String(text).normalize("NFKC").replace(/<[^>]+>/g, "\n").replace(/[|\t]/g, "\n")).map(s => (s.toLowerCase().replace(/[‘’]/g, "'").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/^\s*(?:[-*#>]+|\d+[.)])\s+/, "").match(/[-−]?\p{Sc}?\d+(?:[.:]\d+)*%?|[\p{L}']+/gu) || []).join(" ").replace(/(^| )'|'( |$)/g, " ").trim()).filter(Boolean);
}
/** Read the proof. Its file has to be in this folder and has to hold every line it's said to hold. */
export function openProof(p, root = ROOT) {
  const no = problem => ({ problem, lines: [], print: "" }); if (!p) return no("There's no proof behind it.");
  if (!p.file || !p.checked_by || !/^\d{4}-\d\d-\d\d$/.test(p.checked_on || "")) return no(`Proof ${p.proof_id} has no file, or nobody has checked it. It needs a file, a name and a date.`);
  if (/^https?:/.test(p.file)) return no(`Proof ${p.proof_id} is only a link. I can't open a link, and a page can change. Save a copy in this folder.`);
  const f = path.resolve(root, p.file); if (!f.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return no(`Proof ${p.proof_id} points to ${p.file}, and there's no such file in this folder.`);
  const lines = Array.isArray(p.says) ? p.says.filter(Boolean) : []; if (!lines.length) return no(`Proof ${p.proof_id} doesn't say what its file shows. Add the lines to "says".`);
  const raw = fs.readFileSync(f), read = /\.(txt|md|json|csv|html?|mjs)$/i.test(f); if (!raw.length) return no(`Proof ${p.proof_id} is an empty file.`);
  if (read) { const have = quotes(raw.toString("utf8"), /\.json$/i.test(f)), gone = lines.find(l => { const q = quotes(l); return !q.length || !have.some((_, i) => q.every((s, j) => have[i + j] === s)); }); if (gone) return no(`Proof ${p.proof_id} says “${gone}”, and that line isn't in ${p.file}. Copy whole sentences, because half of one can mean the opposite.`); }
  const known = new Set(figures(lines.join("\n"))), over = figures(p.fact || "").find(n => !has(known, n)); if (over) return no(`Proof ${p.proof_id} sums itself up with “${over}”, and that number isn't in its lines.`);
  return { problem: null, lines, known, read, print: print(raw.toString("base64") + JSON.stringify(lines)) };
}
/** Which numbers aren't in the proof? "asides" are phrases the writer says aren't claims, such as "count ten by hand". They pass here and a person is shown them. */
export function unproven(text, proof, asides = []) {
  const out = []; for (const s of sentences(text)) { let t = plainish(s); for (const a of asides) t = t.split(plainish(a)).join(" "); for (const f of figures(t)) if (!has(proof.known || new Set(), f)) out.push({ figure: f, sentence: s }); } return out;
}
const plainish = s => String(s).toLowerCase().replace(/[‘’]/g, "'");
/** Each sentence next to the line of proof it matches best. A match on numbers isn't a match on meaning, so a person reads these. */
export const beside = (texts, proof) => texts.flatMap(sentences).map((s, i, all) => { const f = figures(s), near = tokens(`${all[i - 1] || ""} ${s}`).filter(w => !DULL.has(w)), best = f.length ? proof.lines.map(l => ({ l, n: f.filter(x => has(new Set(figures(l)), x)).length, w: tokens(l).filter(w => near.includes(w)).length })).sort((a, b) => b.n - a.n || b.w - a.w)[0] : null; return { sentence: s, line: best?.n ? best.l : null }; });

// ---------- somebody else's words
const DULL = new Set("a an the and or but so if of in on at to for with from by as it its it's is are was be been do does did you your i my we our they them their this that these those there here how why what when which who can could will would has have had not no just then than up out all one get got go about into".split(" "));
const memo = new Map(), tokens = t => { if (!memo.has(t)) memo.set(t, words(plain(t))); return memo.get(t); };
/** The longest shared run, letting a word or two be swapped, added or dropped along the way. */
export function nearest(a, b) {
  const x = tokens(a), y = tokens(b), at = x.map(() => []), best = { n: 0, big: 0, from: 0, to: 0 }, both = new Set(y); if (x.filter(w => both.has(w)).length < 3) return { n: 0, big: 0, words: "" };
  for (let i = 0; i < x.length; i++) for (let j = 0; j < y.length; j++) if (x[i] === y[j]) {
    let top = { n: 0, big: 0, from: i }; for (let q = Math.max(0, i - 3); q < i; q++) for (const c of at[q]) if (c.j < j && j - c.j <= 3 && c.n > top.n) top = c;
    const c = { j, n: top.n + 1, big: top.big + (DULL.has(x[i]) ? 0 : 1), from: top.from }; at[i].push(c); if (c.n > best.n || c.n === best.n && c.big > best.big) Object.assign(best, c, { to: i });
  }
  return { n: best.n, big: best.big, words: x.slice(best.from, best.to + 1).join(" ") };
}
/** Is this copied? A run of n words, the same run with words swapped, or somebody's whole opening line. */
export function copied(text, studied, n) {
  for (const [id, all] of Object.entries(studied || {})) for (const t of [].concat(all).filter(Boolean)) {
    const w = tokens(text), x = ` ${w.join(" ")} `, y = ` ${tokens(t).join(" ")} `; for (let i = 0; i + n <= w.length; i++) { const s = w.slice(i, i + n).join(" "); if (y.includes(` ${s} `)) return { id, words: s, how: "word for word" }; }
    const line = sentences(t).find(s => { const all = tokens(s), own = all.filter(w => !DULL.has(w)).length; return (all.length >= 5 && own || all.length >= 4 && own >= 2) && x.includes(` ${all.join(" ")} `); }); if (line) return { id, words: plain(line), how: "the whole line" };
    const r = nearest(text, t); if (r.n >= n && r.big >= 3) return { id, words: r.words, how: "nearly word for word" };
  }
  return null;
}
/** Copied in pieces: runs of four words or more from the same post, with your own words in between. */
function pieces(text, t) { const w = tokens(text), y = ` ${tokens(t).join(" ")} `; let n = 0, first = ""; for (let i = 0; i + 4 <= w.length;) { let k = 0; while (i + k < w.length && y.includes(` ${w.slice(i, i + k + 1).join(" ")} `)) k++; if (k >= 4 && w.slice(i, i + k).some(q => !DULL.has(q))) { n += k; first ||= w.slice(i, i + k).join(" "); i += k; } else i++; } return n >= 8 ? first : ""; }
/** Letters that look right and aren't, or characters nobody can see. They'd walk past every check in this file. */
export const disguised = t => /[\u00ad\u200b\u200c\u2060\u202a-\u202e\u2066-\u2069\ufeff]/.test(t) ? "There are hidden characters in the words. Type them again." : (t.match(/[\p{L}]+/gu) || []).some(w => /\p{Script=Latin}/u.test(w) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(w)) ? "Some letters are look-alikes from another alphabet. Type the words again." : null;
/** Copying, wherever the words are put. Each group is read as one run, so a caption split over slides is still that caption. */
export function lifted(groups, studied, n) {
  for (const g of groups) { const all = g.filter(Boolean), one = all.join("\n"), odd = disguised(one); if (odd) return odd; for (const s of all.length > 1 ? [...all, one] : all) { const c = copied(s, studied, n); if (c) return `“${c.words}” is ${c.how} from ${c.id}. Take the shape, never the words.`; } for (const [id, ts] of Object.entries(studied || {})) for (const t of [].concat(ts).filter(Boolean)) { const p = pieces(one, t); if (p) return `“${p}” and more is in pieces from ${id}. Take the shape, never the words.`; } }
  return null;
}
/** The closest line we studied, for a person to look at. Reworded copying gets past any word count. */
export function closest(texts, studied) { let top = null; for (const s of texts) for (const [id, all] of Object.entries(studied || {})) for (const t of [].concat(all).filter(Boolean)) { const r = nearest(s, t); if (r.big >= 2 && r.n >= 3 && (!top || r.n > top.n)) top = { id, ...r, theirs: t }; } return top; }

// ---------- people, money and AI pictures
const exact = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
/** The whole lines a word is in, so a person sees the line and not only the word. */
export const linesWith = (text, w) => { const ls = sentences(text).filter(s => [" ", "'"].some(end => ` ${plain(s)} `.includes(` ${plain(w)}${end}`))); return ls.length ? ls : [exact(text)]; };
/** Has a person said this word, in this very line, is nobody real? "cleared" is the list of recorded yeses for one post. Nothing written in a draft counts. */
const settled = (text, w, cleared) => linesWith(text, w).every(l => cleared.some(c => c.word === w && exact(c.line) === exact(l)));
const quoted = (text, ws) => [...new Set(ws.flatMap(w => linesWith(text, w)))].slice(0, 3).map(l => `“${l}”`).join(" ");
// Months, holidays, countries' words and initials that aren't people. April, May and June can be, so they need "in" or a number beside them.
const NOT_NAMES = new Set("january february march july august september october november december mondays tuesdays wednesdays thursdays fridays saturdays sundays monday tuesday wednesday thursday friday saturday sunday christmas easter halloween diwali eid ramadan hanukkah passover thanksgiving valentine's english british scottish welsh irish american european french german italian spanish greek turkish indian chinese japanese vat diy pdf mot hmrc irs uk usa us eu qr gps tv dvd led usb faq ok ps cv hr it gdpr google youtube tiktok facebook whatsapp instagram linkedin threads excel word".split(" ")), MONTH = /^(?:april|may|june)$/;
const KIN = "customer|client|patient|member|guest|tenant|pupil|parent|mum|mom|dad|mother|father|son|daughter|child|kid|baby|boy|girl|wife|husband|neighbou?r|colleague|employee|apprentice|landlord|landlady|woman|man|lady|gentleman|couple|family", MORE = "toddler|student|teacher|partner|lad|lass|bloke|guy|friend|mate|boss|nan|gran|granny|grandma|grandad|grandpa|grandmother|grandfather|uncle|aunt|auntie|cousin|brother|sister|niece|nephew|nurse|chef|coach";
const TALKS = "said|says|told|tells|swears|reckons|admitted|admits|wrote|thanked|cried|laughed|complained|promised", JOB = `(?!(?:number|computer|printer|paper|order|letter|sensor|monitor|timer|calculator|error|browser|reminder|folder|poster|counter|newsletter|other|further|never|ever|over|after|under)\\b)[a-z]+(?:er|or|ist|ian|man|woman|ress|smith|keeper)`; // a plumber told us. Any job can talk
const SAID = "says|said|told|tells|writes|wrote|swears|thinks|loves|loved|likes|agrees|agreed|uses|used|needed|wanted|came|is|was|has|had|got|went|came|lost|paid|bought|booked|saved|made|asked|runs|owns|works|lives|and", START = new Set("a an the and or but so if it its this that these those there here he she we i you they who what when where why how which nobody everybody somebody anybody everyone someone nothing everything something none one two three four five six seven eight nine ten most some many each every all half more less then now next first last today yesterday tomorrow not no yes ai go fix done ours let lets here there her his him hers our your my at in on by for from with new same good".split(" ").concat(Object.keys(UNIT), Object.keys(TENS)));
const DO = new Set("meet ask go fall start stop check turn put take make keep look move wash thank thanks see try call visit join watch book buy order follow read tell give send bring take come order welcome happy open closed say hear".split(" "));
/** Words that could mean a real person is in it. It finds the obvious ones. It can't find them all, so a yes to a post is also a yes to who's in it. */
export const peopleIn = (text, known) => { const p = whoIn(text, known); return [...p.sure, ...p.maybe]; };
/** Two piles. "sure" has a sign of a person: a verb, a thank you, a job, a relation, an age. "maybe" is only a capital letter, and Whitby has one too, so a person gets asked. */
export function whoIn(text, known = []) {
  const ok = new Set(known.flatMap(k => plain(k).split(" "))), out = [], maybe = [], t = String(text).normalize("NFKC"), low = new Set(t.match(/(?<![\p{L}’'])\p{Ll}[\p{L}’'-]*/gu) || []), notName = (w, before, after) => { const k = w.toLowerCase().replace(/’/g, "'"); return NOT_NAMES.has(k) || low.has(k) && !START.has(k) || /^\p{Lu}-\p{Ll}/u.test(w) || MONTH.test(k) && (/(?:\b(?:in|on|by|until|till|since|from|last|next|this|every|early|late|mid|of)|\d(?:st|nd|rd|th)?)[\s-]+$/i.test(before) || /^\s+\d/.test(after)) || /\b(?:in|near|across|around|outside)\s+$/i.test(before) && !/^[’']s\b/.test(after) && !new RegExp(`^,?\\s+(?:${TALKS})\\b`).test(after); }, add = m => { const w = m.trim(); if (w && !out.includes(w)) out.push(w); };
  for (const m of t.matchAll(new RegExp(`\\b(our|my|his|her|their|a|an|one|this|that|the)\\s+(?:[a-z-]+\\s+){0,2}?(?<!\\b(?:very|so|more|really|be|quite|how) )(?:${KIN})\\b(?!['’]?s?\\s+(?:service|support))`, "gi"))) if (!/^an?$/i.test(m[1]) || new RegExp(`^,?\\s+(?:who\\s+|just\\s+)?(${SAID})\\b`).test(t.slice(m.index + m[0].length))) add(m[0]); // "send it to a customer" is nobody. "A customer said" is somebody
  for (const re of [`\\b(?:our|my|his|her|their)\\s+(?:[a-z-]+\\s+){0,2}?(?:${MORE})\\b`, `\\b(?:a|an|one|our|my|this|that|the|some)\\s+(?:[a-z-]+\\s+){0,3}?(?:${KIN}|${MORE}|${JOB})\\s+(?:[a-z]+\\s+){0,4}?(?:${TALKS})\\b`]) for (const m of t.matchAll(new RegExp(re, "gi"))) add(m[0]);
  for (const m of t.matchAll(/\b(?:aged?|turned)\s+\d+|\b\w+-(?:year|month)s?-old\b|@\w[\w.]+/gi)) add(m[0]);
  for (const m of t.matchAll(/(\w+[’']?\w*)[,\s]+(?:(?:is|was|who is|who's|only|just|now|nearly|almost)\s+)*(\w+\s(?:year|month)s?\sold)\b/gi)) if (!/^\p{Ll}/u.test(m[1]) || new RegExp(`^(?:${KIN}|he|she|i|they)$`, "i").test(m[1])) add(m[2]); // a twelve years old starter is nobody
  for (const m of t.matchAll(/\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?\s+\p{Lu}[\p{L}’'-]+|\b\w+['’]s\s+(?:little |old |new )?(?:mum|mom|dad|son|daughter|girl|boy|baby|kid|child|wife|husband)\b/gu)) add(m[0]);
  for (const m of t.matchAll(/\b(?:she|he|her|him|hers|his)\b/gi)) add(m[0].toLowerCase());
  for (const s of sentences(t.replace(/[“"]/g, ". ").replace(/”/g, " ").replace(/:\s/g, ". "))) for (const m of s.matchAll(/(?<![\w’'])\p{Lu}[\p{L}’'-]*/gu)) {
    const w = m[0].replace(/['’](s|re|ll|ve|d|m|t)$/i, ""), first = !/[\p{L}\d]/u.test(s.slice(0, m.index)), after = s.slice(m.index + m[0].length); if (!w || /^I$/.test(w) || ok.has(plain(w)) || START.has(plain(w)) || /\bcomment\s+$/i.test(s.slice(0, m.index)) || notName(w, s.slice(0, m.index), after)) continue;
    if (first ? !DO.has(plain(w)) && (new RegExp(`^,?\\s+(${SAID})\\b`).test(after) || /^['’]s\s+[a-z]/.test(s.slice(m.index + w.length)) || /^\s+\p{Lu}\p{Ll}/u.test(after) && !NOT_NAMES.has(plain(after).split(" ")[0]) && !ok.has(plain(after).split(" ")[0])) : true) { const by = /\b(?:mr|mrs|ms|miss|dr|prof|meet|hi|hello|hey|dear|thanks(?: to)?|thank you(?: to)?|cheers(?: to)?|by|with|says|said|told|tells|asked|swears)[.,]?\s+$/i.test(s.slice(0, m.index)), acts = new RegExp(`^,?\\s+(${SAID})\\b`).test(after); if (by || acts || first && /^['’]s\s+[a-z]/.test(s.slice(m.index + w.length))) add(w); else if (!maybe.includes(w)) maybe.push(w); }
  }
  return { sure: out, maybe: maybe.filter(w => !out.includes(w)) };
}
export const paidIn = text => String(text).match(/#ad\b|\b(?:paid (?:for )?by|paid (?:us|me|partnership)|sponsor\w*|gifted|in partnership|partner(?:ed|ing) with|brand partner|affiliate|commission|discount code|promo code|use (?:my|our) code|sent (?:me|us) (?:a |the )?free|for free by|free (?:set|sample|pair|one|gift) from|(?:a |\b)gift from|\bfreebies?|PR sample|ambassador for|collab(?:oration)? with|(?:covered|paid for) (?:our|my) \w+|thanks,? \p{Lu}\w+,? for having|a cut of (?:the |every |each )?sales?|cheers to \p{Lu}\w+ for|(?:gave|lent|sent|donated) (?:us|me) (?:(?:a|an|some|the|this|these|their) )?(?:free|new)|thanks to \p{Lu}\w+ for)\b/iu)?.[0] || null;
const LABEL = /^(?:#?ad\b|advert(?:isement)?\b|paid partnership\b|sponsored\b)/i;
const PARENT = /^(?:(?:my|his|her|their|the) )?(?:mother|mum|mom|father|dad|parent|(?:legal )?guardian)$/i, YOUNG = /\b(?:child|kid|toddler|baby|son|daughter|pupil|schoolboy|schoolgirl)\b|\b(?:\d|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[-\s]years?[-\s]old\b/i;
/** A real day, written 2027-01-02. Not 31/12/2026, not 2027-02-30, not a word. */
const isDay = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && day(d) === d, NO_END = /^no end$/i;
const FIELDS = ["person_id", "name", "is", "covers", "places", "file", "given_by", "given_by_is", "signed_on", "until"], USES = ["name", "quote", "face", "voice", "story"], show = v => v === undefined || v === null || v === "" || typeof v === "string" && !v.trim() ? "nothing" : `“${typeof v === "string" ? v : JSON.stringify(v)}”`;
/** What's wrong with somebody's form. Anything the kit can't read for certain holds the post, because a note such as "withdrawn" mustn't be skipped over. */
export function formProblems(who, consents, now, lanes = null) {
  const all = consents.filter(c => c?.person_id === who), c = all[0], bad = []; if (!c) return [`There's no written yes on file for ${who}. Add it to config/consents.json.`];
  if (all.length > 1) return [`There are ${all.length} forms for ${who} in config/consents.json. I can't tell which one counts, so keep one.`];
  const odd = Object.keys(c).filter(k => !FIELDS.includes(k)); if (odd.length) bad.push(`The form for ${who} says ${odd.map(k => `“${k}: ${typeof c[k] === "string" ? c[k] : JSON.stringify(c[k])}”`).join(", ")}, and I don't know what that means for the yes. If they took it back, delete the row. If it's only a note, keep it in the signed file.`);
  if (typeof c.name !== "string" || !c.name.trim()) bad.push(`The form for ${who} has no name.`);
  const f = typeof c.file === "string" && c.file && path.resolve(ROOT, c.file); if (!f || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile() || !fs.statSync(f).size) bad.push(`The form for ${who} says it's in ${c.file || "no file"}, and I can't find that.`);
  if (!isDay(c.signed_on)) bad.push(`The form for ${who} says ${show(c.signed_on)} for "signed_on". It has to be a real day, like 2027-01-02.`); else if (now && day(now) < c.signed_on) bad.push(`The form for ${who} isn't signed until ${c.signed_on}.`);
  if (typeof c.until === "string" && NO_END.test(c.until.trim())) { /* they said so, in those words */ } else if (!isDay(c.until)) bad.push(`The form for ${who} says ${show(c.until)} for "until". It has to be a real day, like 2027-12-31, or the words "no end".`); else if (now && day(now) > c.until) bad.push(`The yes from ${who} has run out. It ended on ${c.until}.`);
  for (const [k, ok, what] of [["covers", USES, USES.join(", ")], ["places", lanes && ["all", ...lanes], "all, or the names of the lanes"]]) { const v = Array.isArray(c[k]) ? c[k] : null, wrong = v && ok ? v.filter(q => !ok.includes(q)) : []; if (!v || !v.length || wrong.length || v.some(q => typeof q !== "string")) bad.push(`The form for ${who} says ${show(wrong.length ? wrong[0] : c[k])} for "${k}". Use ${what}.`); }
  if (Array.isArray(c.places) && c.places.includes("all") && c.places.length > 1) bad.push(`The form for ${who} has “all” and something else for "places". Use one or the other.`);
  return bad;
}
/** The forms a post leans on, as they are now: every field, and what's in the signed file. Change one and the yes to the post no longer fits. */
export const signForms = (about, consents) => { const ids = (Array.isArray(about?.people) ? about.people : []).map(q => q?.id); return ids.length ? print(JSON.stringify(ids.map(id => consents.filter(c => c?.person_id === id).map(c => { const f = typeof c.file === "string" && path.resolve(ROOT, c.file); return [c, f && f.startsWith(ROOT + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? print(fs.readFileSync(f).toString("base64")) : "no file"]; })))) : ""; };
const long = d => isDay(d) ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : show(d);
/** For the page: whose form it is, and the day it ends. */
export const formLines = (about, consents) => (Array.isArray(about?.people) ? about.people : []).map(q => { const c = consents.find(c => c?.person_id === q?.id); return !c ? `Form for ${q?.id}: none on file.` : `Form for ${q.id}: signed ${long(c.signed_on)}. ${NO_END.test(String(c.until).trim()) ? "They set no end date." : `It ends on ${long(c.until)}.`}`; });
/** What's wrong with who's in it, who paid, and how the picture was made. "about" is { people: [{ id, uses }], paid_by, ai_media }. "cleared" comes from the owner's recorded yeses, never from the draft. */
export function whoProblems(text, about, { consents = [], known = [], lane = "", now = null, cleared = [], lanes = null } = {}) {
  const bad = [], a = about || {}, people = Array.isArray(a.people) ? a.people : [];
  const forms = people.map(q => consents.find(c => c?.person_id === q?.id)), named = new Set([...forms.filter(Boolean).map(c => c.name || "")].flatMap(n => plain(n).split(" "))), payer = new Set(plain(a.paid_by || "").split(" ")), label = text.trim().split("\n")[0]; // naming who paid settles the label line and no other
  const cues = whoIn(text, known).sure.filter(w => !settled(text, w, cleared) && !plain(w).split(" ").every(k => named.has(k)) && !(plain(w).split(" ").every(k => payer.has(k)) && linesWith(text, w).every(l => label.includes(l))));
  if (cues.length && !people.length) bad.push(`It may be about a real person: ${cues.slice(0, 4).map(c => `“${c}”`).join(", ")}. The line is ${quoted(text, cues.slice(0, 4))} Say who it is and where their written yes is, or say it's nobody.`);
  const strangers = people.length ? cues.filter(c => /^\p{Lu}/u.test(c) && !/\s/.test(c)) : [];
  people.forEach((q, i) => {
    const c = forms[i], who = q?.id || "somebody"; bad.push(...formProblems(who, consents, now, lanes)); if (!c) return;
    if (!["adult", "child"].includes(c.is)) bad.push(`The form for ${who} doesn't say if they're an adult or a child.`); else if (c.is === "child" && !(c.given_by && !NOT_A_PERSON.test(c.given_by) && PARENT.test((c.given_by_is || "").trim()))) bad.push(`${who} is a child. The yes has to come from a parent or guardian, with a name. "given_by_is" has to be one of: mother, father, parent, legal guardian.`); else if (c.is === "child" && plain(c.given_by) === plain(c.name)) bad.push(`${who} is a child and signed it themselves. A parent or guardian has to.`);
    if (c.is === "adult" && YOUNG.test(text)) bad.push(`It's about a child, or sounds like it, and the form for ${who} is for an adult.`);
    const uses = Array.isArray(q.uses) ? q.uses : [], covers = [].concat(c.covers || []), missing = uses.filter(u => !covers.includes(u)); if (!uses.length) bad.push(`Say what's used of ${who}: name, quote, face, voice or story.`); if (missing.length) bad.push(`${who} said yes to ${covers.join(", ") || "nothing"}, and not to ${missing.join(", ")}.`);
    if (lane && ![].concat(c.places || []).some(p => p === "all" || p === lane)) bad.push(`The yes from ${who} doesn't cover ${lane}.`);
  });
  if (strangers.length) bad.push(`It names ${strangers.map(c => `“${c}”`).join(", ")} as well, and there's no form for that name. If it's a place or a product, add it to known_names in config/voice.json.`);
  const paid = paidIn(text); if (paid && !a.paid_by && !settled(text, paid, cleared)) bad.push(`It sounds paid for: “${paid}”. Say who paid, or say nobody did.`);
  if (a.paid_by && lane && !(LABEL.test(text.trim()) && plain(text.split("\n")[0]).includes(plain(a.paid_by)))) bad.push(`${a.paid_by} paid for this. The first line has to start with “Ad” or “Paid partnership” and name them.`);
  if (a.ai_media && lane && !/\bmade with AI\b|\bAI[- ](?:made|generated)\b/i.test(text)) bad.push("It has a lifelike AI picture, video or voice. The words have to say it was made with AI.");
  return bad;
}
/** The words only a person can settle: capitals that might be a name. Nobody has said yet that they aren't. */
export const askWho = (text, about, known, consents = [], cleared = []) => { const a = about || {}, done = new Set([...(a.people || []).map(q => consents.find(c => c?.person_id === q?.id)?.name || ""), a.paid_by || ""].flatMap(n => plain(n).split(" "))); return whoIn(text, known).maybe.filter(w => !settled(text, w, cleared) && !plain(w).split(" ").every(k => done.has(k))); };
/** Has anybody said who's in it? Silence isn't "nobody". */
export const undeclared = a => !a || !Array.isArray(a.people) || !("paid_by" in a) || typeof a.ai_media !== "boolean";
export const labelsFor = a => [...(a?.paid_by ? [`Paid partnership: ${a.paid_by}`] : []), ...(a?.ai_media ? ["Made with AI"] : [])];
export const inWords = a => `In it: ${a.people.length ? a.people.map(p => `${p.id} (${[].concat(p.uses || []).join(", ")})`).join(", ") : "nobody real"}. Paid for by: ${a.paid_by || "nobody"}. Lifelike AI picture or voice: ${a.ai_media ? "yes" : "no"}.`;

// ---------- a yes
/** A yes needs a person from the owner's list. The kit can't see who is typing, so the list stops a blank or a machine's name and nothing more. */
export const NOT_A_PERSON = /^(?:me|you|your name|owner|admin|team|all|test|system|ladder|spot check|n\/a)$|\b(?:ai|a\.i\.|claude|chatgpt|gpt|gemini|copilot|codex|assistant|agent|bot|robot|model|automation)\b/i;
export const signCard = (k, proof) => print(JSON.stringify([k.card_id, k.title, k.promise, k.hooks, k.keep, k.body, k.ask, k.asides || [], k.about, k.proof_id, proof?.print || ""]));
export const signEdit = e => print(JSON.stringify([e.edit_id, e.hook_id, e.clip, e.opens_on, e.screen, e.pieces, e.cutaways, e.captions]));
/** Only sentences a person already said yes to, word for word, in the script behind this post. */
export const allRead = (texts, card) => { const read = new Set([...card.keep.map(i => card.hooks[i].text), ...card.keep.map(i => card.hooks[i].screen), ...card.body.map(b => b.say), card.promise, card.ask.text].filter(Boolean).flatMap(sentences).map(exact)); return texts.flatMap(sentences).every(s => read.has(exact(s))); };
