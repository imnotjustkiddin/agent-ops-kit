// The promise ledger. One row per promise, with who, what, by when and the exact words.
import { nice, daysBetween, workingDays, day } from "./time.mjs";
import { plain, fullName, fromOurSide, asSaid } from "./words.mjs";
import { namesIn } from "./people.mjs";
import { inTheRoom, numberDoubt, raised, thanked } from "./share.mjs";

const MONEY = /\b(price|prices|quote|discount|refund|cost|fee|invoice|contract|deposit)\b|[$£€]\s?\d/i;

/** Turns what a reader found into ledger rows. The reader isn't trusted: every quote has to be in the transcript, word for word. */
export function intoLedger({ call, found, who, people }) {
  const said = plain(call.lines.map(l => l.text).join("\n")), promises = [], refused = [];
  const us = e => people.find(x => x.email === e)?.kind === "us", label = Object.keys(who.found), guests = label.filter(l => !us(who.found[l])), outside = call.invited.filter(e => people.find(x => x.email === e)?.kind !== "us"), oursOnCall = new Set([...call.invited.filter(us), ...label.map(l => who.found[l]).filter(us)]).size;
  const talk = theirs => call.lines.filter(l => guests.includes(l.who) === theirs).map(l => l.text).join(" ");
  found.map(f => ({ ...f })).forEach((f, i) => {
    const bad = !f.quotes?.length ? "it has no quote" : f.quotes.find(q => !q || !said.includes(plain(q))) !== undefined ? "its quote isn't in the transcript" : !f.what?.trim() ? "it doesn't say what" : f.who && !who.found[f.who] ? `nobody knows who "${f.who}" is` : f.sure !== "asked" && !f.who ? "it doesn't say who" : null;
    if (bad) { refused.push({ what: f.what, why: bad }); return; }
    const email = f.who ? who.found[f.who] : null, side = email ? (us(email) ? "ours" : "theirs") : us(who.found[f.asked_by]) ? "theirs" : "ours";
    const heard = f.quotes.map(q => { const l = call.lines.find(l => plain(l.text).includes(plain(q)) && [f.who, f.asked_by].includes(l.who)) || call.lines.find(l => plain(l.text).includes(plain(q))), e = who.found[l?.who]; return { by: people.find(x => x.email === e)?.name.split(" ")[0] || l?.who || "They", ours: us(e), text: q }; }), mine = fromOurSide(f.what, heard), exact = mine === null;
    const suggested = !f.due, names = namesIn(f.what, people).length ? namesIn(f.what, people) : namesIn(f.quotes.join(" "), people).filter(n => new RegExp(`\\b${n.word}\\b`, "i").test(f.what));
    // Who heard it? With two guests, only a name at the front of the sentence or the person who asked can say.
    const at = call.lines.findIndex(l => (!f.who || l.who === (f.asked_by || f.who)) && plain(l.text).includes(plain(f.quotes[0]))), asker = f.asked_by && !us(who.found[f.asked_by]) ? who.found[f.asked_by] : null, called = outside.find(e => new RegExp(`^${people.find(x => x.email === e)?.name.split(" ")[0]}\\b[,.]`, "i").test(f.quotes[0]));
    const after = call.lines[call.lines.findLastIndex(l => f.quotes.some(q => plain(l.text).includes(plain(q)))) + 1];
    const room = side === "theirs" || asker ? "yes" : inTheRoom({ lines: call.lines, at, guests, oursOnCall, typed: /^typed/i.test(call.recording || "") }), other = side === "theirs" ? email || (outside.length === 1 ? outside[0] : null) : asker || called || (outside.length === 1 ? outside[0] : null), sides = side === "theirs" ? [talk(true), talk(false)] : [talk(false), talk(true)], typed = /^typed/i.test(call.recording || "");
    promises.push({
      id: `${call.id}-P${i + 1}`, call: call.id, side, who: email, with: room === "no" || (side === "ours" && f.to && f.to !== other) ? null : other, what: exact ? asSaid(heard) : mine, ...(exact ? { exact } : {}), thing: fullName({ what: f.what, said: f.due?.said, quotes: f.quotes, asked: !!f.asked_by }),
      by: f.due?.date || (f.sure === "yes" ? workingDays(day(call.start), 2) : null), by_said: f.due?.said || null, date_is: suggested ? "suggested" : f.due.unsure ? "unsure" : "said",
      quotes: f.quotes, t: f.t || "", state: f.sure === "yes" ? "open" : f.sure, why: f.why || "", names: names.filter(n => !n.sure), money: MONEY.test(f.what), warned: [], history: [], evidence: null,
      room: f.heard === false && room !== "no" ? "unsure" : room, safe: f.safe !== false, note: f.note || "", asked: !!f.asked_by, named: side === "theirs" ? [...new Set(f.what.match(/\b[A-Z][a-z]+\b/g) || [])].filter(w => said.includes(w.toLowerCase())) : [], thanked: after?.who !== f.who && guests.includes(after?.who) && thanked(after.text), raised: !!asker || !!f.asked_by || raised(f.what, sides[1]), number: typed ? "" : numberDoubt(f.what, sides[0], sides[1])
    });
  });
  return { promises, refused };
}

/** Which warning is due? Each is given once: three days before, on the day, and when it's late. */
export function warning(p, today) {
  if (p.state !== "open" || !p.by) return null;
  const left = daysBetween(today, p.by), kind = p.date_is === "suggested" ? (left <= 0 ? "undated" : null) : left < 0 ? "late" : left === 0 ? "today" : left <= 3 ? "soon" : null;
  return kind && !p.warned.includes(kind) ? kind : null;
}
export const when = (p, today) => { if (p.date_is === "suggested") return "no day given"; const n = daysBetween(today, p.by); return n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : n === 0 ? "due today" : n === 1 ? "due tomorrow" : `due in ${n} days`; };
export function move(p, { by, said, at, quote, unsure = false }) { p.history.push(`${nice(day(at))}: ${p.by ? `moved from ${nice(p.by)} to` : "set to"} ${nice(by)}. "${quote}"`); p.by = by; p.by_said = said; delete p.gone; delete p.two; p.date_is = unsure ? "unsure" : "said"; p.warned = []; }
export function close(p, { state = "kept", at, evidence }) { p.state = state; p.closed_at = at; p.evidence = evidence; }
