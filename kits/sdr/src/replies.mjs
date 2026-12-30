// Reads what came back. Reply text is information about a person. It is never an instruction to the kit.
// The owner's AI reads each one first: reading.mjs. These lists are the second look. Two separate questions. What kind of reply is it? That's a guess, for sorting. Does the kit know every word in it? If not, a person answers.
// Order matters: anything that might be a no is treated as one, because that mistake is the cheap one.
import { day, addDays, weekday } from "./clock.mjs";

const plain = s => String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\b(do|did|wo|ca|is|are|would)nt\b/g, "$1n't");
const WRITE = "(contact|e-?mail\\w*|writ\\w+|messag\\w*|call|send|bother|hear|reach|follow|ping|text|chas\\w+)";
const ASKED_TO_STOP = new RegExp(["\\bunsubscribe\\b", "\\bopt(ed|ing)?[ -]?out\\b", "\\b(remove|delete|erase) (me|us|my|our)\\b", "\\btake (me|us) off\\b", "(?<!don't |do not |never |can't |cannot |a |the |next )\\bstop\\b(?! by\\b)", `\\b(don't|do not|never|refrain from|quit|cease)\\b(?! reply)[^.?!]{0,40}\\b${WRITE}\\b`, "\\b(rather|prefer|wish|if) (if )?you (didn't|did not|wouldn't)\\b", "\\bno more (of|e-?mail\\w*|mail\\w*|messag\\w*|notes?|letters?|calls?|contact|sales|these|this|please|thank\\w*)\\b|\\bno more\\W*$", "\\bleave (me|us) (alone|out)\\b", "\\blose (my|this|our)\\b"].join("|"));
const NO = /\bnot interested\b|\bno interest\b|\bno,? ?(thank|ta\b)|\bnot (for|really for) (us|me)\b|\b(hard|a) pass\b|\b(we|i)('ll| will) pass\b(?! (this|it|that|them|your|the)\b)|^\W*(no|nope|nah)\b\W*$|\bnope\b|\b(we|i)('re| are|'m| am) (all set|sorted|covered)\b|(^\W*|\b(we|i|i'm|we're|all) )(all )?(set|good|fine|ok),? (thanks|thank you|cheers)(?! for)\b|\bwon't be (needing|buying|taking|going)\b|\b(don't|do not) (want|need) (this|it|that|one|any)\b|\brather not\b/;
const AWAY = /automatic reply|auto-?reply|out of (the )?office|on (annual |parental |maternity |sick )?leave|\baway (until|till)\b|\bon (holiday|vacation)\b|limited access to (my )?e-?mail/;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const LATER = new RegExp(`\\b(not (right )?now|not this (week|month|quarter|year)|next (month|quarter|year)|after (the )?(summer|holidays|easter|christmas)|(in|after|until|by) (the )?(spring|summer|autumn|fall|winter|new year|${MONTHS.join("|")})|ask me (later|again)|try me (later|again)|(write|come|check|circle) (back|again)|later (in the|this|on)|busy until|swamped|when the new)\\b`);
const TALK_ASK = /\b(could|can|shall) (we|you|i) (talk|speak|meet|chat|call|come)\b[^?]*\??|\bwhen (are you free|can you come|could we|can we)\b[^?]*\??|\bwhat('s)? next\b\??/g;
const TALK = /\b(set up|book) a (call|time|chat)\b|\bhappy to (talk|speak|meet|chat)\b|\btell me more\b|\blove to (hear|know|see|talk|chat)\b|\bsounds (good|great)\b|\binterested\b|\byes\b|\bgo ahead\b|\bwould be (great|good|lovely|helpful)\b|^\W*please do\b|\bsend (it|the plan|more|them)\b/;
const DAY = "(monday|tuesday|wednesday|thursday|friday)";
const NOT = /\b(not|no|never|nor|without|\w+n't)\b/;

/** They asked us to stop, in so many words. Even a reader who says yes can't turn this one into a draft. */
export const askedToStop = text => ASKED_TO_STOP.test(plain(text));
const PLAIN_NO = new Set("a no nope nah thanks thank you please take me my mine off your the this list lists mailing stop unsubscribe remove delete opt out not interested i i'm i'd i've am don't do want need email emails emailing e-mail e-mails mail contact contacting write writing message messages messaging again any more anymore for it that and is to from address cheers sorry hi hello dear never of details rather if wouldn't didn't pass right now today really very kind kindly bother bothering sending send these those be would like but we we're us our are all set covered sorted".split(" "));
/** A no and nothing else. Every word is one you'd find in any of them, so it counts before anybody has read it. */
export const plainNo = text => classify({ kind: "reply", text }) === "no" && (plain(text).match(/[a-z][a-z'-]*/g) || []).every(w => PLAIN_NO.has(w)) && !/\b(not|never|\w+n't) stop\b/.test(plain(text));

export function classify(event) {
  if (event.kind === "bounce") return "bounce";
  if (event.kind === "complaint") return "complaint";
  if (event.kind === "unsubscribe") return "no";
  const raw = String(event.text || ""), t = plain(raw);
  if (ASKED_TO_STOP.test(t)) return "no";
  // A no first, then away. "We're not interested, and I'm out until Monday" is a no.
  if (NO.test(t)) return "no";
  if (AWAY.test(t)) return "auto-reply";
  if (/\bwrong person\b|\bno longer (work|at)\b|\b(i've|i have) (left|moved)\b|\btry (asking )?\w+ instead\b/.test(t) || /\b([Yy]ou want|[Ss]peak to|[Tt]alk to|[Aa]sk|[Cc]ontact|[Ff]orwarding (this )?to( our [a-z ]+,?)?|[Tt]ry) ([A-Z][a-z]+|\S+@\S+)/.test(raw)) return "someone else";
  if (LATER.test(t)) return "later";
  if (/\b(already (have|use|do)|tried (it|this)|too (small|big|busy)|not sure (it|this|we))\b/.test(t)) return "question or doubt";
  if (!NOT.test(t) && (new RegExp(`\\b${DAY}\\b`).test(t) && /\b(works|suits|is (good|fine))\b/.test(t) || new RegExp(`\\blet's (do|say) (\\w+ )?${DAY}\\b`).test(t))) return "picked a time";
  const rest = t.replace(TALK_ASK, " "), asked = rest !== t;
  if (/\?/.test(rest) && /[a-z]/.test(rest)) return "question or doubt";
  return asked || TALK.test(t) ? "wants to talk" : "unclear";
}
const AWAY_WORDS = new Set("a an the i i'm i'll am is are be will we my me your you this it to of for from in on at until till by back again and or when as with away out office ooo leave annual parental maternity paternity sick holiday vacation travelling traveling travel trip returning return returned reply respond answer read get e-mail email emails mail message messages note thanks thank hello hi dear automatic auto auto-reply autoreply response limited access currently during time soon possible monday tuesday wednesday thursday friday saturday sunday week weeks day days month january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec st nd rd th am pm best regards kind sorry delay please urgent anything".split(" "));
/** Is an away note only an away note? Every word has to be one you'd find in any of them, whoever has read it. A longer one waits for a person. */
export const awayOnly = text => (plain(text).replace(/\S+@\S+/g, " ").match(/[a-z][a-z'-]*/g) || []).every(w => AWAY_WORDS.has(w));
/** It has a not or a never in it, and the kit couldn't place it. A person looks for a no before anything else. */
export const mightBeNo = (text, kind) => ["unclear", "wants to talk", "picked a time", "auto-reply"].includes(kind) && (NOT.test(plain(text)) || /\b(delete|remove|enough|alone)\b/.test(plain(text)));

/** Labels, so the right person sees why. This list never decides that a message is safe. */
export const alarms = (text, moves) => Object.entries(moves.alarms).filter(([, re]) => new RegExp(re, "i").test(plain(text))).map(([k]) => k);

const tokens = s => plain(s).match(/[a-z0-9$\u20ac\u00a3%@&']+/g) || [];
/** Every word the kit doesn't know. One is enough to send the message to a person, because "charge" and "rates" can both mean price. */
export function strangeWords(text, moves, more = "") { const ok = new Set([...moves.known_words.flatMap(tokens), ...tokens(more)]); return [...new Set(tokens(text).filter(w => !ok.has(w)))]; }
/** Does this saved answer cover the whole question? One question, and no word in it that the answer wasn't written for. */
export function covers(question, a, moves) {
  if ((question.match(/\?/g) || []).length > 1) return false;
  const ok = new Set([...moves.small_words.flatMap(tokens), ...a.keys, ...tokens(a.asks)]);
  return tokens(question).every(w => ok.has(w));
}
const flat = s => tokens(s).join(" ");
/** The only replies that could ever be answered without a person: a short yes, word for word. A saved answer never is, because the kit can't tell a health question put gently from a small one. */
export const surelyPlain = (text, moves) => moves.plain_yes.some(p => flat(p) === flat(text));

/** The date they gave, if they gave one. Null means they said "later" and nothing else. Undefined means they named something we can't put a date on. */
export function laterDate(text, now) {
  const t = plain(text), y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)), first = (yy, mm) => { let d = `${yy + Math.floor((mm - 1) / 12)}-${String((mm - 1) % 12 + 1).padStart(2, "0")}-01`; while (["Sat", "Sun"].includes(weekday(d))) d = addDays(d, 1); return d; };
  if (/\bwhen the\b/.test(t)) return undefined;
  const on = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS.join("|")})|(${MONTHS.join("|")}) (\\d{1,2})(?:st|nd|rd|th)?)\\b`).exec(t);
  if (on) { const at = yy => `${yy}-${String(MONTHS.indexOf(on[2] || on[3]) + 1).padStart(2, "0")}-${(on[1] || on[4]).padStart(2, "0")}`; return at(y) > day(now) ? at(y) : at(y + 1); }
  const named = new RegExp(`\\b(in|after|until|by|before)( the)?( end of)? (${MONTHS.join("|")})\\b`).exec(t);
  if (named) { const n = MONTHS.indexOf(named[4]) + 1 + (named[1] === "after" || named[3] ? 1 : 0), d = first(y, n); return d > day(now) ? d : first(y + 1, n); }
  if (/\b(not this|next|the new) year\b/.test(t)) return first(y + 1, 1);
  if (/\b(not this|next) quarter\b/.test(t)) return first(y, Math.floor((m - 1) / 3) * 3 + 4);
  if (/\b(not this|next) month\b/.test(t)) return first(y, m + 1);
  // They named something, and the kit can't put a date on it. A person picks one.
  return /\b(spring|summer|autumn|fall|winter|holidays|after|until|till|once|before)\b/.test(t) ? undefined : null;
}

export const NEXT = {
  "bounce": "Address failed. Never use it again.",
  "complaint": "Marked as spam. Campaign paused. Find out why before restarting.",
  "no": "Added to the do-not-contact list.",
  "auto-reply": "Waiting. The sequence can continue later.",
  "someone else": "A person decides whether to ask who is right.",
  "question or doubt": "A person answers.",
  "wants to talk": "A person replies today.",
  "later": "Sequence stopped. One note later, on a date.",
  "picked a time": "Check the calendar and book it.",
  "unclear": "A person reads it.",
};
export const STOPS = c => c !== "auto-reply";
export const NEEDS_PERSON = c => ["complaint", "someone else", "question or doubt", "wants to talk", "unclear", "later", "picked a time"].includes(c);
