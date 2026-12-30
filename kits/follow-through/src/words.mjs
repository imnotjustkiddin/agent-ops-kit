// Small text tools. Finding what a line is about is by shared words, so it can be wrong. Joining and closing need the whole name of the thing.
const STOP = new Set("a an the and or of to for in on at by with your you our us we i me my it its is are be that this those these them they as so if up out over from into also both all any will can could would send get give check whether confirm bring share email call ask find put together deliver drop write order book draft one two new please thanks as well".split(" "));
export const words = s => [...new Set(String(s).toLowerCase().replace(/[\u2019']s\b/g, "").match(/[a-z0-9]+/g) || [])].filter(w => !STOP.has(w)).map(w => w.length > 3 ? w.replace(/s$/, "") : w);
export function overlap(want, text) { const a = words(want), b = new Set(words(text)); return a.length ? a.filter(w => b.has(w)).length / a.length : 0; }
export const about = (want, text) => overlap(want, text) >= 0.5;
export const sentences = s => String(s).split(/(?<=[.?!])(?<!\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.(?=\s+(?:the )?\d))\s+|\n+/i).map(x => x.trim()).filter(Boolean);
/** What this person wrote, without the older message their mail program copied underneath. */
export const fresh = s => String(s).split(/^(?:On .{5,120} wrote:|-{2,} ?(?:Original|Forwarded) message.*|From: .+\n(?:Sent|Date|To): .+)$/im)[0].split("\n").filter(l => !/^\s*>/.test(l)).join("\n");
export const plain = s => String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
/** A short mark made from the words. If one word changes, so does the mark, and a yes given to the old words stops counting. */
export const seal = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };

// What a thing is called. To join two promises, close one or move its day, two names are compared word by word, and nothing is dropped but these.
// So a word I've never met counts as a difference, and the worst that can happen is one row too many or a question. Don't add to this list to save a question. Whose it is counts too, so "our", "your" and "Tom's" stay in.
const SMALL = new Set("a an the you to for of that this please".split(" "));
const bits = s => String(s).normalize("NFC").toLowerCase().replace(/\u2019/g, "'").match(/\d+(?:[.,:/]\d+)*|[\p{L}\p{M}\p{N}]+(?:'s(?![\p{L}\p{N}]))?|[^\s\p{L}\p{N}.,;:!?"'()\[\]/_\u2013\u201c\u201d\u2018-]/gu) || [];
const one = w => { w = w === "my" ? "our" : w.replace(/'s$/, ""); return w.length > 3 ? w.replace(/([^s])s$/, "$1") : w; };
/** "The list of chairs" is "chair list", so the part after "of" or "for" goes first. seq is the name in order. swapped is the same, the way it's said without "of". */
function title(s) {
  const turn = w => { const i = w.findIndex((x, i) => /^(?:of|for)$/.test(x) && w.slice(0, i).some(y => !SMALL.has(y)) && w.slice(i + 1).some(y => !SMALL.has(y))); if (i < 0) return [w.filter(x => !SMALL.has(x)), ""]; const [rest, by] = turn(w.slice(i + 1)); return [[...rest, ...w.slice(0, i).filter(x => !SMALL.has(x))], w[i] + by, rest.length]; };
  const all = bits(s).map((w, i, l) => w === "you" && i && !/^(?:to|for)$/.test(l[i - 1]) ? "you there" : w), [seq, of, n] = turn(all); return { seq, of, which: all.filter(w => /^(?:this|that)$/.test(w)).join(" "), swapped: seq.map((w, i) => of && i === n - 1 ? one(w) : w) };
}
/** "yes" when the names are the same, "less" when the first has only some of the second's words, "more" when it has all of them and others, "near" when only a small word tells them apart, "mixed" when each has a word the other hasn't, "no" when they share nothing. */
function match(a, b) {
  const x = title(a), y = title(b), same = (p, q) => p.length === q.length && p.every((w, i) => w === q[i]), has = (p, q) => q.every(w => p.map(one).includes(one(w))); if (!x.seq.length || !y.seq.length) return "no";
  // "A photo of the kitchen" isn't "a photo for the kitchen", and "this menu" may not be "that menu", so those are asked about.
  if ((same(x.seq, y.seq) || (!x.of !== !y.of && same(x.swapped, y.swapped)))) return (x.of && y.of && x.of !== y.of) || (x.which && y.which && x.which !== y.which) ? "near" : "yes";
  return has(y.seq, x.seq) ? "less" : has(x.seq, y.seq) ? "more" : x.seq.some(w => has(y.seq, [w])) ? "mixed" : "no";
}
const verb = what => bits(what)[0], thing = what => String(what).trim().replace(/^\S+\s*/, ""), HAND = /^(?:send|email|share|forward)$/;
/** Is this a promise to hand something over? Only those are kept by the thing turning up. A promise to print the menu isn't kept by sending it. */
export const handsOver = what => /^(?:send|share|email|forward|bring|give|deliver|text|message|pass|hand)\b|^get\b.*\byou\b/i.test(String(what).trim());
/** Are two promises about the same named thing? "yes" if the names match word for word, "unsure" if one name holds all of the other or the job differs, "no" if each has a word the other hasn't. */
export function sameThing(a, b) { const m = match(thing(a), thing(b)), job = verb(a) === verb(b) || (HAND.test(verb(a)) && HAND.test(verb(b))); return m === "yes" ? (job ? "yes" : "unsure") : /^(?:less|more|near)$/.test(m) ? "unsure" : "no"; }
/** Takes the due day out of a sentence. "By Friday" and a day at the end are due days. "The Friday count" and "the menu for Friday" are names, so the day stays in. */
export function dropDay(s, said) { const i = said ? s.toLowerCase().indexOf(said.toLowerCase()) : -1; return i < 0 || !(/^(?:by|before|on|within|in)\b/i.test(said) || (!/\bfor $/i.test(s.slice(0, i)) && !/^for\b/i.test(said) && /^\s*(?:$|[.,;!?]|(?:instead|now)\b)/i.test(s.slice(i + said.length)))) ? s : `${s.slice(0, i)} ${s.slice(i + said.length)}`; }
/**
 * The full name of a promised thing, with any day that's part of the name and without the day it's due.
 * Whose it is comes from what was said, seen from the side that made the promise: when they ask for "your floor plan", you've promised "our floor plan". If "what" leaves out a word that was said, it goes back in.
 */
export function fullName({ what, said, quotes = [], asked = false }) {
  let w = dropDay(what, said); const q = said && quotes.find(q => q.toLowerCase().includes(said.toLowerCase())); if (q && dropDay(q, said) === q && !w.toLowerCase().includes(said.toLowerCase())) w += ` ${said}`;
  quotes.forEach((q, i) => { for (const [, owner, x] of q.matchAll(/\b(my|our|your)\s+([\p{L}\p{N}]+)/giu)) w = w.replace(new RegExp(`(?:\\b(?:the|a|an|my|our|your|their|his|her)\\s+)?\\b${x}\\b`, "i"), `${asked && !i ? (/your/i.test(owner) ? "our" : "your") : owner.toLowerCase()} ${x}`); });
  if (/^get\b/i.test(w) && !/\byou\b/i.test(w) && quotes.some(q => /\bget you\b|\bto you\b/i.test(q))) w = w.replace(/^get/i, "send");
  const full = !asked && /\b(?:I'll|I will|we'll|we will)\s+(?:\w+ly |also |just )?\w+\s+(.+)$/i.exec(dropDay((quotes[0] || "").replace(/\u2019/g, "'").replace(/[\s.!]+$/, ""), said).trim()); if (full && match(full[1], thing(w)) === "more") w = `${w.split(" ")[0]} ${full[1]}`;
  return w;
}
const TURN = { my: "your", our: "your", mine: "yours", ours: "yours", me: "you", us: "you", your: "our", yours: "ours", you: "us" }, SAME = { my: "our", mine: "ours", me: "us" }, kind = w => SAME[w.toLowerCase()] || w.toLowerCase();
const OWNER = /(?<!['\u2019\p{L}])(my|our|your|mine|ours|yours|me|us|you)(?!['\u2019\p{L}])/giu, turn = w => { const t = TURN[w.toLowerCase()]; return /^[A-Z]/.test(w) ? t[0].toUpperCase() + t.slice(1) : t; }, turned = s => s.replace(OWNER, turn);
/** Every owner word in a sentence, with the few words after it and the one before. */
const owners = s => { const all = [...s.replace(/\b(can|could|would|will|did|do|if|when) you\b/gi, "$1").matchAll(OWNER)]; return all.map((m, i) => ({ word: m[1], sort: /^(?:my|our|your)$/i.test(m[1]) ? "own" : /s$/i.test(m[1]) && !/^us$/i.test(m[1]) || /^mine$/i.test(m[1]) ? "alone" : "person", after: (m.input.slice(m.index + m[0].length, all[i + 1]?.index).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).slice(0, 4), before: m.input.slice(0, m.index).toLowerCase().match(/[\p{L}\p{N}]+(?=\W*$)/u)?.[0] })); };
/**
 * Whose it is, from your side. When a client says "our site plan", a draft to them has to say "your site plan". Every "our", "your", "me" and "you" is looked up in the exact words, and turned if they said it.
 * said is a list of { by, ours, text }, one for each quote. Returns the line, or null when the words don't show whose it is, or show both. Then only the exact words will do.
 */
export function fromOurSide(what, said) {
  if (/\b(?:I|we|myself|ourselves|yourself|yourselves)\b/i.test(what) && said.some(q => !q.ours)) return null;
  const heard = said.flatMap(q => owners(q.text).map(o => ({ ...o, side: kind(q.ours ? o.word : turn(o.word)) }))), mine = owners(what), only = list => new Set(list.map(h => h.side)).size === 1 ? list[0].side : null;
  const sides = mine.map(o => {
    const near = heard.filter(h => h.sort === o.sort && (o.sort !== "own" || h.after.includes(o.after[0]))), same = near.filter(h => kind(h.word) === kind(o.word));
    if (!same.length) return null; // The words don't have it, so the line was turned round before it got here.
    // Both of you named it. For "send you", the word in front settles it. For "our plan and your plan", the line has to have both.
    return only(near) || only(same.filter(h => o.sort === "own" ? mine.filter(x => x.sort === "own" && x.after[0] === o.after[0]).length > 1 : h.before === o.before));
  });
  if (sides.some(x => !x)) return null;
  let i = 0; return what.replace(OWNER, w => { const side = sides[i++]; return kind(w) === side ? w : turn(w); });
}
/** The exact words, with who said them. */
export const asSaid = said => said.map(q => `${q.by} said: "${q.text}"`).join(" ");
/** The line the rules look at. When their exact words are shown, it's the name. */
export const gist = p => p.exact ? nameOf(p) : p.what;
/** The same line on your own page and cards, where "your" could mean either of you. What's theirs is "their". */
export const told = p => p.exact ? p.what : p.what.replace(/(?<!['\u2019\p{L}])(yours?|you)(?!['\u2019\p{L}])/giu, w => ({ your: "their", yours: "theirs", you: "them" })[w.toLowerCase()]);
/** The name to compare with. It's kept the way the person who promised would say it, because their own messages say it that way too. */
export const nameOf = p => p.thing || (p.side === "theirs" && !p.exact ? turned(p.what) : p.what);

// The plain ways to hand something over or move it. What's left once one of these comes off has to be the name. A sentence in any other shape keeps all its words, so it never matches by luck.
const FIRST = "^(?:(?:as promised|as agreed|as discussed|here you go|thanks|sorry|ok|okay|and|so|but)\\b[,.]?\\s*)*", LAST = "(?:,? (?:as promised|as agreed|as discussed|as requested|you asked for|you wanted|we (?:talked about|spoke about|discussed)|attached|here|sorry))*$", re = s => new RegExp(s, "i"), DID = "(?:i|we)(?:'ve| have)?(?: just| now| already| also)?";
const NOTHING = re(`${FIRST}(?:here (?:you go|it is|they are)|(?:it's |it is |they're |both |all )?attached|enclosed|see attached|please find attached)?${LAST}`), GIVES = [re(`${FIRST}(?:please find |please see |find )?(?:here's|here is|here are|attached(?: is| are)?|enclosed(?: is| are)?|${DID} (?:attached|enclosed|sent|emailed|shared|forwarded)(?: you)?) (.+?)${LAST}`), re(`${FIRST}(.+?)(?: is| are)?(?: now)? (?:attached|enclosed)${LAST}`), re(`${FIRST}(.+?)${LAST}`)];
const MOVES = [re(`${FIRST}(?:i|we)(?:'ll| will| can)(?: now| only)? (?<job>\\w+)(?: you)? (.+?)(?: (?:to you|over|ready|instead|now))*$`), re(`${FIRST}(.+?)(?:'ll be| will be| is| are)(?: now| only)?(?: (?:with you|ready|delayed|running late|late|there|coming|pushed back|to|instead|now))*$`)];
/** Does this sentence name the thing? "yes" for the same name, "part" when it says less, "other" when it has a word the name hasn't, "none" when it names nothing, as in "Here you go", and "no" when it's about something else. */
export function names(what, text, { known = "", moving = false } = {}) {
  let s = String(text).replace(/\u2019/g, "'").replace(/\s+/g, " ").trim().replace(/^(?:hi|hello|hey|dear|good morning|good afternoon)\b(?: \w+)?,\s*/i, "").replace(/^(?:morning|afternoon)(?: (\w+))?,\s*/i, (all, x) => !x || (/^[A-Z]/.test(x) && !bits(what).map(one).includes(one(x.toLowerCase()))) ? "" : all).replace(/[\s.!,:]+$/, "").replace(moving ? /,? sorry(?: about that)?$/i : "\u0000", ""); const last = /, (\w+)$/.exec(s); if (last && bits(known).includes(last[1].toLowerCase())) s = s.slice(0, last.index);
  if (NOTHING.test(s)) return "none"; const m = (moving ? MOVES : GIVES).map(r => r.exec(s)).find(Boolean), said = m ? m.at(-1) : s, job = m?.groups?.job?.toLowerCase();
  if (moving && (job ? job !== verb(what) && !(handsOver(what) && (handsOver(job) || /^(?:get|have)$/.test(job))) : !handsOver(what) && /\b(?:with you|there|coming)\b/i.test(s))) return "other"; // A new day for sending it isn't a new day for printing it.
  if (/^(?:it|they|that|this)$/i.test(said)) return "none";
  const less = match(said, thing(what)); if (less === "less" && /\bto\b/i.test(said) && !/\bto\b/i.test(what)) return "other"; // "The letter to them" isn't "the letter from them".
  return { yes: "yes", less: "part", no: "no" }[less] || "other";
}
/** Compares a file's own name with the thing. "yes" when it says nothing else, "whole" when it's the full name, "unsure" when it adds a word, "no" when it shares none. */
export function fileName(what, file, company = "") {
  const theirs = bits(company), own = bits(what), said = file.replace(/\.\w{2,4}$/, "").replace(own.some(w => /^v\d+$/.test(w)) ? /$^/ : /(?:^|[-_ .])(?:v\d+|pdf)(?=$|[-_ .])/gi, " ").split(/[-_. ]+/).filter(Boolean); while (said.length > 1 && theirs.includes(said[0].toLowerCase()) && !own.includes(said[0].toLowerCase())) said.shift();
  return { yes: "whole", less: "yes", no: "no" }[match(said.join(" "), thing(what))] || "unsure";
}
