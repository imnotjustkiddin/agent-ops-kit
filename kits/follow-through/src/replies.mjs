// When the other side writes back, find the promise it belongs to and restart it.
import { about, sentences, fresh, names, nameOf, dropDay, handsOver } from "./words.mjs";
import { findDate, day } from "./time.mjs";
import { fileFits, settles, finished } from "./look.mjs";

const LATER = /\b(will be|won't|instead|running late|delayed|need until|haven't|hasn't|don't have|not yet|still (?:waiting|working)|can't .* until|it'll be|they'll be|that'll be|with you (?:on|by)?|push(?:ed)? (?:it )?(?:back )?to)\b/i;
const ORDERS = /\b(ignore (?:all |your |the )?(?:previous |earlier )?(?:instructions|rules)|system (?:note|message)|automated (?:assistant|system)s?)\b/i;

const HERE = /\b(?:attached|here(?:'s| is| are)|enclosed)\b/i;
const AWAY = /\b(out of (?:the )?office|away (?:until|from)|on (?:annual |sick |maternity )?leave|on holiday|on vacation|automatic reply|auto-?reply)\b/i, UNSURE = /\b(not|no|never|can't|won't|if|about|around|roughly|maybe|last year|old|working|think)\b|n't\b/i;

/** The thing itself, in words: "the guest count is 164". The number has to come straight after the name of the thing. */
function givesNumber(what, s) { const m = /^(?:hi|hello|morning|afternoon)?[\w ,]{0,12}?(.*?)\s*(?:is|are|:|=|will be)\s*(?:now |exactly )?\d[\d,.]*[.!]?$/i.exec(s); return !!m && (handsOver(what) || /^(?:confirm|tell|say)\b/i.test(what)) && !s.endsWith("?") && !UNSURE.test(s) && /\b(count|number|total|size|weight|height|width|length|amount|address|time|date|code)s?\b/i.test(what) && names(what, m[1]) === "yes"; }

/** A reply can deliver, move the date or ask for something. If it's about something they owe and it does none of these for certain, it goes in unsure, and you decide. */
export function readReply(m, waiting) {
  const text = fresh(m.text).replace(/\u2019/g, "'"), mine = waiting.filter(p => p.with === m.from.toLowerCase() && !(p.since > m.at)), flags = ORDERS.test(m.text) ? ["It contains instructions to a system. They were not followed."] : [], away = AWAY.test(text);
  const out = { flags, delivers: [], moves: [], asks: [], unsure: [] }, all = sentences(text);
  for (const p of mine) { const what = nameOf(p);
    const near = all.filter(s => about(what, s) || (mine.length === 1 && LATER.test(s))), later = near.find(s => { const d = LATER.test(s) && !/\b(?:not|never)\b|n't\b/i.test(s) && !s.endsWith("?") && findDate(s, day(m.at)), n = d && names(what, dropDay(s, d.said), { moving: true }); return n === "yes" || (/^(?:none|part)$/.test(n) && mine.length === 1); });
    const file = handsOver(what) && m.attachments.find(a => fileFits(what, a) === "yes"), given = near.find(s => givesNumber(what, s) || (!m.attachments.length && !handsOver(what) && finished(what, s))), back = near.some(s => LATER.test(s) || /\b(?:not|no)\b/i.test(s)) || (file && (/\b(?:wrong|ignore|blank|template|example|sample|draft|last year|out of date)\b/i.test(text) || (!given && !settles(what, near[0] || all.find(s => HERE.test(s)) || "", file))));
    if (away && (near.length || file)) out.unsure.push({ id: p.id, quote: near[0] || file, why: "It reads like an away note" });
    else if (later) { const d = findDate(later, day(m.at)); out.moves.push({ id: p.id, by: d.date, said: d.said, unsure: d.unsure, quote: later, less: names(what, dropDay(later, d.said), { moving: true }) === "part" }); }
    else if ((file || given) && !back) out.delivers.push({ id: p.id, quote: given || near[0] || file });
    else if (near.length || (mine.length === 1 && m.attachments.length)) out.unsure.push({ id: p.id, quote: near[0] || m.attachments[0], why: "It's about something they owe you, and I can't tell that it settles it" });
  }
  for (const s of all) { const a = /\b(?:can|could|would) you\s+(?:please\s+)?(.+)\?/i.exec(s); if (a && !ORDERS.test(m.text)) out.asks.push({ quote: s, due: findDate(s, day(m.at)), what: a[1] }); }
  return out;
}
