// One follow-up draft for each call, in the person's voice. Nothing here can send.
import { nice, niceTime, day, addDays } from "./time.mjs";
import { first, byEmail } from "./people.mjs";
import { heldBack } from "./share.mjs";

const cap = s => s[0].toUpperCase() + s.slice(1);
/** The day, the way it was really given. A day nobody said is never written down as if somebody had. */
const byWhen = p => p.exact && !p.shown && p.date_is !== "suggested" ? ` (${nice(p.by)}${p.date_is === "unsure" ? ", I think" : ""})` : p.date_is === "suggested" ? " (we didn't pick a day)" : p.date_is === "unsure" ? ` ${p.by_said}, which I take to be ${nice(p.by)}` : ` by ${nice(p.by)}`;
const words = p => p.shown?.line || p.what, line = p => `- ${cap(words(p))}${byWhen(p)}`;
export const GAP = n => `- [${n === 1 ? "One thing is" : `${n} things are`} left out here. The card says what. Add ${n === 1 ? "it" : "them"} yourself, or delete this line]`;
/** Times from the calendar that are still free, on two different days, never today. */
export function freeTimes(free, now, n) { const out = []; for (const t of [...free].sort()) if (t > addDays(day(now), 1) && out.length < n && !out.some(x => day(x) === day(t))) out.push(t); return out; }

/** Open promises in three piles: fine to show, waiting for your yes, and said when they weren't there. The last pile isn't hinted at in a draft. */
export function sorted(promises, to, people, now) {
  const open = promises.filter(p => p.state === "open"), why = new Map(open.map(p => [p, heldBack(p, { to, people, now })]));
  return { show: open.filter(p => !why.get(p)), hold: open.filter(p => why.get(p) && p.room !== "no" && !p.hidden), secret: open.filter(p => why.get(p) && (p.room === "no" || p.hidden)), why };
}

export function writeDraft({ call, to, promises, voice, playbook, free, now, people }) {
  const { show, hold } = sorted(promises, to, people, now), ours = show.filter(p => p.side === "ours"), theirs = show.filter(p => p.side === "theirs"), gap = side => hold.filter(p => p.side === side).length, times = freeTimes(free, now, playbook.offer_times);
  const text = [
    voice.greeting.replace("{first}", first(to)), "",
    day(call.start) === day(now) ? "Thanks for the call today." : `Thanks for the call on ${nice(day(call.start))}.`, "",
    ...(ours.length || gap("ours") ? ["What I'm doing:", ...ours.map(line), ...(gap("ours") ? [GAP(gap("ours"))] : []), ""] : []),
    ...(theirs.length || gap("theirs") ? ["What I have you down for:", ...theirs.map(line), ...(gap("theirs") ? [GAP(gap("theirs"))] : []), ""] : []),
    ...(times.length ? [`If it helps to talk again, I'm free ${times.map(niceTime).join(" or ")}.`, ""] : []),
    voice.check_line, "", voice.sign_off, voice.name
  ].join("\n");
  return { id: `D-${call.id}`, call: call.id, to: [to.email], subject: `${to.company}: after our call on ${nice(day(call.start))}`, text, times, sent: false };
}

/** Every rule a draft has to pass before a person sees it. An empty list means it's fine to show. */
export function checkDraft(d, { call, promises, voice, people, heard, now }) {
  const bad = [], to = byEmail(people, d.to[0]), { show: open, hold, secret } = to ? sorted(promises, to, people, now) : { show: [], hold: [], secret: [] };
  if (!to) bad.push("it isn't addressed to anyone in the address book");
  else if (!d.text.startsWith(voice.greeting.replace("{first}", first(to)))) bad.push(`the greeting doesn't spell ${first(to)}'s name the way the address book does`);
  for (const h of Object.keys(heard)) if (new RegExp(`\\b${h.replace(/[^\w ]/g, "").replace(/\b\w/g, c => c.toUpperCase()) || "\u0000"}\\b`).test(d.text) && !people.some(p => p.name.toLowerCase().split(" ").includes(h))) bad.push(`it uses "${h}", which is a mishearing`);
  for (const p of open) if (!d.text.toLowerCase().includes(words(p).toLowerCase())) bad.push(`it leaves out "${words(p)}"`);
  for (const p of [...hold, ...secret]) if (d.text.toLowerCase().includes(p.what.toLowerCase())) bad.push(`it shows "${p.what}", and you haven't said they may see it`);
  if (hold.length && !d.text.includes("left out here")) bad.push("something is left out, and it doesn't say so");
  const allowed = new Set([...open.filter(p => p.date_is !== "suggested").map(p => nice(p.by)), ...d.times.map(t => nice(t)), nice(day(call.start))]);
  for (const x of d.text.match(/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d{1,2} [A-Z][a-z]+/g) || []) if (!allowed.has(x)) bad.push(`${x} isn't in the ledger as a day somebody gave`);
  for (const p of open) if (p.date_is !== "suggested" && p.by < day(now)) bad.push(`it promises "${p.what}" by ${nice(p.by)}, and that has gone`);
  if (/[$£€]\s?\d/.test(d.text)) bad.push("it has a price in it. A person writes prices");
  for (const w of voice.never) if (d.text.toLowerCase().includes(w.toLowerCase())) bad.push(`it says "${w}"`);
  if (/\battached\b/i.test(d.text)) bad.push("it says something is attached, and nothing is");
  const n = d.text.split("\n").filter(l => !l.startsWith("- ") || l.split(" ").length > 25).join(" ").split(/\s+/).length; // The list is as long as the call was. The rest has to be short.
   if (n > voice.max_words) bad.push(`it has ${n} words around the list. The limit is ${voice.max_words}`);
  return bad;
}

/** A few honest words for something that's late. It gives no excuse, and it leaves you the two things only you know: a new day, and why it matters. */
export function lateNote(p, { to, people, voice, now }) {
  if (!to || heldBack(p, { to, people, now, late: true })) return "";
  const when = p.date_is === "suggested" ? "" : ` by ${nice(p.by)}`, hi = voice.greeting.replace("{first}", first(to)), end = `${voice.sign_off}\n${voice.name}`;
  if (p.exact && !p.shown) return `${hi}\n\nThis is from our call. ${p.what}\n\n${p.side === "ours" ? "I haven't done it yet. I'm sorry.\n\nIt'll be done by [the day you can really do it]." : "I haven't seen it yet. [Why it matters, in one line.]\n\nWhich day can you do it?"}\n\n${end}`;
  return p.side === "ours" ? `${hi}\n\nI said I'd ${words(p)}${when}, and I haven't done it yet. I'm sorry.\n\nIt'll be done by [the day you can really do it].\n\n${end}`
    : `${hi}\n\nI have you down to ${words(p)}${when}, and I haven't seen it. [Why it matters, in one line.]\n\nWhich day can you do it?\n\n${end}`;
}
