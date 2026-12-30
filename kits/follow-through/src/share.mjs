// What may the other person read? A line goes in a draft only if they heard it and it's plain. Everything else waits for a person.
// These rules don't look for private things, because there's no end to those. They look for proof that a line is fine, and hold it without one.
import { overlap, words, gist } from "./words.mjs";
import { byEmail, first } from "./people.mjs";


const BYE = /\b(?:bye|goodbye|speak soon|talk soon|see you|take care|(?:got to|gotta|have to|need to|must|better|going to) (?:go|run|drop|dash|leave|jump|shoot)|drop(?:ping)? off|heading off|signing off|leaving now)\b/i;
/** Was the guest there when this was said? "yes", "unsure" or "no". Looking at who speaks next is the only way to tell from the words. */
export function inTheRoom({ lines, at, guests, oursOnCall, typed = false }) {
  const spoke = lines.map((l, i) => guests.includes(l.who) ? i : -1).filter(i => i >= 0), before = spoke.filter(i => i < at).at(-1) ?? -1, later = spoke.some(i => i > at);
  if (spoke.includes(at)) return "yes"; if (before >= 0 && BYE.test(lines[before].text)) return "no";
  if (later) return "yes"; if (oursOnCall > 1) return "no";
  return typed ? "yes" : "unsure"; // Nobody hears them again. They may have gone without a word I know.
}

const SMALL = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
export const numbersIn = s => (String(s).toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").match(/\b\d+(?:\.\d+)?\b|[a-z]+/g) || []).map(w => SMALL[w] ?? (/^\d/.test(w) ? Number(w) : null)).filter(n => n !== null);
/** Fifteen and fifty sound the same to a recorder. A number is safe when both sides said it and nobody said another that sounds like it. */
export function numberDoubt(what, mine, theirs) {
  for (const n of numbersIn(what)) {
    const heard = numbersIn(theirs), twin = n > 12 && n < 20 ? (n - 10) * 10 : n >= 30 && n < 100 && n % 10 === 0 ? n / 10 + 10 : null;
    if (twin && [...heard, ...numbersIn(mine)].includes(twin)) return `Both ${n} and ${twin} were said. Check the number`;
    if (!heard.includes(n)) return `Only one of you said ${n}. Check the number`;
  }
  return "";
}

const HAND = /^(?:send|share|forward|bring|deliver|post|copy|confirm)\b/i, YOU = /\b(?:(?:email|get|call|ring|phone|text|message|tell|show|let|write|have) you|(?:to|for|with) you)\b/i, MINE = /\b(?:they|them|their|theirs|she|he|her|hers|him|his|we|my|me|us|I|someone|somebody|everyone|everybody|anyone|who|whose)\b/i, SIDE = /[,;:()]|\b(?:whether|if|because|so|but|until|that|which|before|after|when|why|about|without|instead|unless)\b/i;
const MONEY = /[$\u00a3\u20ac]|\b(?:pay|paid|unpaid|owe|owed|charge|refund|discount|deposit|cost|costs|margin|mark-?up|profit|arrears|overdraft|fee|fees|price|free|waive|credit|cheaper|rate|budget|contract|terms|liab\w+|legal|lawyer|solicitor|insur\w+ claim)\b/i;
const LEAD = /^.*?\b(?:I'll|I will|we'll|we will|I can|we can|going to|promise to|let me|(?:can|could|would|will) you(?: please)?|(?:shall|should) (?:I|we))\s+/i, DAY = /^(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)$|^(?:mon|tues|wednes|thurs|fri|satur|sun)day$|^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/i;

// Plain jobs, for a line the other side didn't bring up. It has to be one of these, on a thing, in a few words, with their thanks straight after it.
const JOB = /^(?:measure|book|fit|order|check|collect|pick up|choose|sign off|paint|clean|mend|repair|draw|print|test|drop|leave|arrange|finish|update)\b/i, THANKS = new Set("great perfect lovely thanks thank you brilliant super good ok okay yes sounds wonderful cool nice one fab fine cheers excellent ideal so much that's that is please do smashing sure".split(" "));
/** Nothing but thanks. Any other word, and I can't tell what they made of it. */
export const thanked = s => { const w = String(s).toLowerCase().replace(/\u2019/g, "'").match(/[a-z']+/g) || []; return w.length > 0 && !/\?/.test(s) && w.every(x => THANKS.has(x)); };

/** Why this promise can't go in a draft to this person by itself, or "" if it can. */
export function heldBack(p, { to, people, now, late = false }) {
  if (p.gone && !late) return "Its day had gone before there was a draft";
  // Your yes was for these words, to this person, for three working days.
  if (p.shown) return p.shown.what !== p.what || p.shown.to !== to.email ? "It changed after you said yes" : p.shown.until < now.slice(0, 10) ? "Your yes has run out" : "";
  if (p.hidden) return "You said they shouldn't see it";
  if (p.two) return "You've said two days for it, and only you know which one is right";
  if (p.room !== "yes") return p.room === "no" ? "It was said after they'd left, or to somebody else" : "They don't speak again after it, so I can't tell that they heard";
  if (p.safe === false) return p.note || "The reading says to ask you first";
  if (p.with !== to.email) return "More than one guest was on the call, and I can't tell who it was said to";
  const what = gist(p); // When the draft shows their exact words, the rules still look at the thing itself.
  const said = p.quotes[0].replace(/\u2019/g, "'").replace(LEAD, "").replace(p.by_said || "\u0000", "").replace(/^(\w+(?: \w+)?) (?:me|us|you)\b/i, "$1").replace(/\b(?:to|for) (?:me|us)\b/i, m => p.asked ? "" : m).replace(/\bfrom me\b/i, "").replace(/^(\w+(?: together)? (?:the|a|an|some|two|three) [\w ]+?) and (?:send|text|email|post|share|bring|show) (?:it|them)\b(?: over)?/i, "$1").replace(p.side === "theirs" ? /^(\w+) that (?=\w)|\bleave (?:it|that) (?:with|to) me\b[.]?/i : "\u0000", "$1 "), text = p.exact ? said : `${said} ${what}`;
  const opens = new Set((text.match(/(?:^|[.?!]\s+)[A-Z][a-z]+/g) || []).map(x => x.replace(/^\W+/, ""))); // The first word of a sentence always has a capital.
  for (const w of text.match(/\b[A-Z][a-z]+\b/g) || []) { const known = p.settled?.[w] ? [byEmail(people, p.settled[w])] : people.filter(q => [...q.name.split(" "), ...q.company.split(" ")].includes(w)); if (opens.has(w) && !known.length) continue; if (p.side === "theirs" && !known.length && p.named?.includes(w)) continue; // Their own promise, about a thing with a name, such as York stone.
    if (!DAY.test(w) && !known.some(q => q.company === to.company) && !Object.values(p.settled || {}).some(e => first(byEmail(people, e)) === w)) return `It names ${w}`; }
  const low = words(said), other = people.find(q => q.company !== to.company && low.includes(first(q).toLowerCase()) && !p.settled); if (other) return `It names ${first(other)}`;
  if (/@|\bhttps?:|\bwww\./i.test(text)) return "It has an address in it";
  if (MONEY.test(text)) return "It's about money or terms";
  if (MINE.test(said)) return "It talks about somebody";
  if (p.number) return p.number;
  if (/\b(?:it|this|those|these)\b/i.test(what.replace(/^(\w+ (?:the|a|an|some) [\w ]+ and (?:send|text|email|post|share|bring|show)) it\b/i, "$1")) || /\bthat\b(?! \w+ed)/i.test(what)) return "It doesn't say what";
  if (what.split(/\s+/).length > 12) return "It's long, so it may say more than the promise";
  if (p.side === "theirs" && !p.asked) return SIDE.test(said) ? "It says more than the promise" : ""; // They said it themselves.
  if (!p.raised && p.thanked && JOB.test(what) && !SIDE.test(said) && !/\b(?:your|to|for|with|from)\b/i.test(said) && words(what).length <= 4) return "";
  if (!p.raised && (SIDE.test(said) || !(HAND.test(what) || YOU.test(p.quotes[0])) || /\bto (?!you\b)|^share\b.* with (?!you\b)/i.test(said))) return "They didn't bring it up, and it isn't something you're handing to them";
  return "";
}
/** Did the other side talk about this thing themselves? */
export const raised = (what, theirs) => overlap(what, theirs) >= 0.5;

