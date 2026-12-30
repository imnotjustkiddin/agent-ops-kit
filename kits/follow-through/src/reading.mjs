// A reading is what the owner's AI wrote down about one call: who agreed to be recorded, who spoke, and what was promised, always with the exact words.
// People say things in too many ways for a list of words. So the AI reads, this file checks what can be checked, and the word lists are a second net.
// Either one can hold a line. Neither can put a line in a draft alone.
import { InputError } from "./files.mjs";
import { seal, plain, sentences, words, about } from "./words.mjs";
import { findDate, hasDay, daysBetween } from "./time.mjs";
import { NOT, START, LEAD, AN_ORDER } from "./readers/rules.mjs";

/** A mark made from the words of the call. Change one word and the reading no longer counts. */
export const sealOf = lines => seal(lines.map(l => `${l.who}: ${l.text}`).join("\n"));

/** The empty form your AI fills in, with the words it has to read. */
export const form = call => ({
  call: call.id, title: call.title, said_on: call.start, invited: call.invited, lines: call.lines.map(l => `${l.who}: ${l.text}`),
  reading: { seal: sealOf(call.lines), by: "", recording: { asked: "", yes: {}, all_said_yes: false, why: "" }, people: Object.fromEntries([...new Set(call.lines.map(l => l.who))].map(w => [w, null])), promises: [], orders: [] }
});

const STANDS = ["yes", "asked", "unsure", "no"];
export function checkReading(r, name) {
  const bad = why => { throw new InputError(`${name}: ${why}`); }, text = x => typeof x === "string";
  if (!text(r?.seal) || !text(r.by) || !r.by.trim()) bad('a reading needs "seal", copied from the form, and "by", which says who or what read the call.');
  if (typeof r.recording?.all_said_yes !== "boolean" || typeof r.recording.yes !== "object") bad('"recording" needs "all_said_yes" as true or false, and "yes" with each person\'s own words.');
  if (!r.people || typeof r.people !== "object" || !Array.isArray(r.promises)) bad('a reading needs "people" and a list called "promises".');
  if (r.orders !== undefined && !(Array.isArray(r.orders) && r.orders.every(text))) bad('"orders" is a list of exact words, said to a machine or asking for these notes to be changed.');
  r.promises.forEach((p, i) => { if (!text(p.what) || !Array.isArray(p.words) || !p.words.every(text) || !STANDS.includes(p.stands) || typeof p.heard !== "boolean" || typeof p.safe !== "boolean" || !(p.day === null || text(p.day))) bad(`promise ${i + 1} needs "what", "words" as a list, "day" (a date or null), "stands" (${STANDS.join(", ")}), and "heard" and "safe" as true or false.`); });
  return r;
}

// Nothing but a yes. Any other word in the answer sends it to a person, because "yes, once..." and "sure, though..." aren't a yes.
const PURE = new Set("yes yep yeah yup sure of course fine go ahead ok okay absolutely certainly definitely happy to please do that's that is it's all right alright by with me us be great perfect for it go".split(" "));
// Whole ways of saying yes that those words alone would miss. What's left over still has to be a yes.
const SAYS_YES = /\b(?:go right ahead|by all means|go on then|sounds good|i am,? yes|very happy|thanks for asking|(?:happy|fine|okay|ok|good) (?:for|with) you to(?: record(?: it| this| me)?)?|you (?:can|may)(?: record(?: it| this| me)?| do that| go ahead|(?=[.,! ]*$))|(?:record|carry|crack) (?:away|on)|no (?:problem|worries|bother|trouble)(?: at all)?|all good|that's (?:absolutely |perfectly |totally )?(?:fine|grand|lovely|good|great|no (?:bother|trouble)(?: at all)?))\b/gi;
// To "Do you mind?", a bare yes means the opposite. These mean the same thing whichever way it was asked.
// "Is it a problem if I record?" and "Did you mind it last time?" A yes to these doesn't say that you may.
const TWO_WAYS = /\b(?:did(?:n't)? you|last time|object|(?:a|any) problem|not record)\b/i;
export const DONT_MIND = /^(?:no,? )?(?:not at all|go (?:right )?ahead|by all means|i don't mind(?: at all)?|(?:no|not a) problem(?: at all)?|of course not)[.!]?$/i;
export const pureYes = (s, ask = "") => { if (s.includes("?")) return false; const w = s.toLowerCase().replace(/\u2019/g, "'").replace(SAYS_YES, "yes").replace(/\b(?:do|have) i (?:have|got)\b/i.test(ask) ? /^you (?:do|have)\b/ : "\u0000", "yes").replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean); return w.length > 0 && w.every(x => PURE.has(x)) && w.some(x => /^(yes|yep|yeah|yup|sure|course|fine|ahead|ok|okay|problem|absolutely|certainly|definitely|do|happy)$/.test(x)); };
/** Why the answers about recording aren't good enough yet, or "". The reading points at the words, and each one has to be there, in the right mouth, and be nothing but a yes. */
export function answersDoubt({ lines, reading, ours }) {
  const r = reading.recording; if (!r.all_said_yes) return r.why || "The reading says that not everyone agreed.";
  const at = lines.findIndex(l => r.asked && plain(l.text).includes(plain(r.asked))); if (at < 0) return "Nobody is heard asking. If they said yes before it started, tell me.";
  if (!ours.includes(lines[at].who)) return `${lines[at].who} asked, and that has to come from your side.`;
  if (TWO_WAYS.test(lines[at].text.replace(/\u2019/g, "'"))) return `A yes to "${lines[at].text}" can mean two things, so I can't use it.`;
  for (const who of new Set(lines.map(l => l.who))) {
    if (who === lines[at].who) continue; const l = lines.slice(at + 1).find(l => l.who === who), [one = "", two = ""] = l ? sentences(l.text.replace(/\u2019/g, "'")) : [];
    if (!l || !r.yes[who] || !plain(l.text).includes(plain(r.yes[who]))) return `Nobody hears ${who} say yes.`;
    const mind = /\bmind\b/i.test(lines[at].text), rest = mind ? one.replace(/^(?:no|not at all)\b[,. ]*/i, "") : one;
    if (mind ? !DONT_MIND.test(one) && (rest === one || (rest && !pureYes(rest))) : !pureYes(one, lines[at].text)) return `${who} was asked, and I can't tell that this is a yes: "${l.text}"`;
    if (/\b(?:off|stop|actually|well|rather|not|wait|hang on|maybe)\b|n't\b/i.test(two)) return `${who} said yes and then something else: "${l.text}"`;
  }
  return "";
}

const EASY = /\bno (?:problem|worries|rush|hurry|trouble)\b|\bnot a problem\b|\b(?:isn't|not) urgent\b|\b(?:check|ask|see|find out|confirm)\b[^,]{0,25}? if\b/gi, BACK = /\b(?:scratch|scrap|ignore|skip|cancel|forget|hold off|leave them|leave it|instead|already|hang on|changed|kidding|joking|spoke out of turn|sort of|fingers crossed|good luck|as if|yeah right|dream on)\b|\bgot \w+ (?:now|already)\b/i, HM = /^(?:well|hmm?|actually|wait|sorry|oh|no|although|unless|or)\b/i;
const no = s => NOT.test(s.replace(EASY, "")) || BACK.test(s);
/** What the words around a promise say against it, or "". It never looks at the quote alone, because "Do you think" may stand just before it. */
export function takenBack({ lines, words: quotes, what, saidOn, others = [] }) {
  const has = q => lines.findIndex(l => plain(l.text).includes(plain(q))), used = s => [...quotes, ...others].some(q => plain(q).includes(plain(s)) || plain(s).includes(plain(q))), i = has(quotes[0]), j = Math.max(...quotes.map(has)); if (i < 0) return "";
  const said = sentences(lines[i].text.replace(/\u2019/g, "'")), n = Math.max(0, said.findIndex(s => plain(s).includes(plain(quotes[0])) || plain(quotes[0]).includes(plain(s)))), s = said[n], day = findDate(s, saidOn);
  if (no(s)) return "There's a no, an if or a doubt in the same sentence.";
  if (LEAD.test(s) && !START.test(s)) return "Something comes before \"I'll\" that may change what it means.";
  if (/\?$/.test(s) && quotes.length < 2) return "It's a question.";
  if (words(s.replace(day?.said || "\u0000", "").replace(/\blet me\b|\b(?:you'll|you will) (?:have|get)\b/i, "")).filter(w => !words(what).includes(w) && !/^(i'?ll|ll|we|going|expect|right|ok|okay|so|great|sure|m|re|promise|just|also|now|today|then|there)$/.test(w)).length > 2) return "The sentence says more than the promise does.";
  if (quotes.length > 1 && lines[j].who !== lines[i].who) { const yes = sentences(lines[j].text.replace(/\u2019/g, "'"))[0]; if (no(lines[j].text) || !(START.test(yes) || pureYes(yes.replace(/\b(?:will|can|we|I|sending that|on it|thing)\b/gi, "")))) return "They said something, and I can't tell that it's a plain yes."; }
  if (sentences(lines[j].text.replace(/\u2019/g, "'")).slice(j === i ? n + 1 : 1).some(x => !used(x) && (no(x) || HM.test(x)) && !START.test(x))) return "What was said straight after it may take it back.";
  // The other side's next line counts when it answers the promise. If it brings in new things, they've moved on.
  const next = lines[j + 1], own = next?.who === lines[i].who, answers = x => about(what, x) || words(x).filter(w => !words(what).includes(w)).length <= 2, after = next && sentences(next.text.replace(/\u2019/g, "'")).slice(0, own ? 9 : 1);
  if (after?.some(x => !used(x) && !START.test(x) && (BACK.test(x) || (own ? no(x) || HM.test(x.replace(EASY, "")) : no(x) && answers(x))))) return `The next thing said may take it back: "${next.text}"`;
  const two = lines[j + 2], one = two && sentences(two.text.replace(/\u2019/g, "'"))[0]; if (two && two.who === lines[i].who && !used(one) && !START.test(one) && (HM.test(one.replace(EASY, "")) || BACK.test(one))) return `Something said soon after may take it back: "${two.text}"`;
  const later = lines.slice(j + 1).find(l => !used(l.text) && sentences(l.text.replace(/\u2019/g, "'")).some(x => about(what, x) && no(x))); return later ? `This was said later: "${later.text}"` : "";
}

/** Turns a reading into the list the ledger takes. Whatever only the rules heard is added as a question, so a line can't be dropped without a word. */
export function toFound({ reading, lines, saidOn, rules }) {
  const mine = q => rules.filter(r => r.quotes.some(x => plain(x).includes(plain(q)) || plain(q).includes(plain(x)))), covered = new Set();
  const found = reading.promises.map(p => {
    const heard = p.words.flatMap(mine); heard.forEach(r => covered.add(r)); const speaker = q => lines.find(l => plain(l.text).includes(plain(q)))?.who, by = speaker(p.words[0] || "\u0000"), asked = p.stands === "asked";
    const base = { who: asked ? null : p.who, asked_by: asked || (by && by !== p.who) ? by : undefined, what: p.what.trim().replace(/^./, c => c.toLowerCase()), quotes: p.words, t: "", to: p.to, heard: p.heard, safe: p.safe, note: p.why || "" };
    if (!asked && p.words.length && !p.words.some(q => lines.some(l => l.who === p.who && plain(l.text).includes(plain(q))))) return { ...base, quotes: [], sure: "unsure" };
    const day = [...p.words].reverse().map(q => findDate(q, saidOn)).find(Boolean) || null, odd = !day && p.words.some(hasDay), clash = (day?.loose ? p.day && ![0, 1].includes(daysBetween(day.date, p.day)) : (p.day || null) !== (day?.date || null)) || odd; if (day?.clock && !clash) day.unsure = false; // "By five", and both of us make it today.
    const second = heard.find(r => ["maybe", "unsure"].includes(r.sure) && !r.dunno), why = p.stands !== "yes" ? p.why || "The reading isn't sure that it stands." : clash ? `The day isn't plain. ${day ? `I'd make it ${day.date}` : "I can't work it out"}, and the reading says ${p.day || "there's none"}.` : second?.why || (second && "There's an if in it.") || takenBack({ lines, words: p.words, what: p.what, saidOn, others: reading.promises.filter(o => o !== p && o.stands === "yes").flatMap(o => o.words) });
    return { ...base, due: clash ? null : day, sure: asked ? "asked" : why ? "unsure" : "yes", why };
  });
  // Words said to a machine are never followed. The reading lists them, the rules look too, and you see them all.
  for (const q of reading.orders || []) { const l = lines.find(l => plain(l.text).includes(plain(q))); if (l && !rules.some(r => r.quotes.some(x => plain(x).includes(plain(q)) || plain(q).includes(plain(x)))) && !found.some(f => f.quotes.some(x => plain(x).includes(plain(q))))) found.push({ who: l.who, what: q.replace(/[\s.?!]+$/, ""), quotes: [q], t: "", due: null, sure: "unsure", why: AN_ORDER }); }
  return [...found, ...rules.filter(r => !covered.has(r) && !(reading.recording?.asked && r.why === AN_ORDER && plain(reading.recording.asked).includes(plain(r.quotes[0])))).map(r => ({ ...r, sure: r.sure === "asked" ? "asked" : "unsure", why: r.why || "The word rules heard a promise here, and the reading didn't." }))];
}
