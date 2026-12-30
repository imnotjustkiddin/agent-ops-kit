// Find each conversation in every place it lands, and keep one copy.
import { InputError } from "./files.mjs";
import { checkTime, minutesBetween, day } from "./time.mjs";
import { words, sentences } from "./words.mjs";
import { byEmail, first } from "./people.mjs";
import { pureYes, DONT_MIND } from "./reading.mjs";

/** A transcript file: a few "Name: value" lines, an empty line, then "[00:04] Speaker: words". */
export function parseTranscript(text, name) {
  const cut = text.indexOf("\n\n"); if (cut < 0) throw new InputError(`${name}: there should be an empty line between the details and the words.`);
  const head = Object.fromEntries(text.slice(0, cut).split("\n").map(l => { const i = l.indexOf(":"); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));
  const lines = text.slice(cut).split("\n").map(l => l.trim()).filter(Boolean).map((l, i) => {
    const m = /^(?:\[(\d+:\d\d)\]\s*)?([^:]{1,40}):\s+(.+)$/.exec(l); if (!m) throw new InputError(`${name}: line ${i + 1} of the conversation has no speaker. It says "${l.slice(0, 40)}".`);
    return { t: m[1] || "", who: m[2].trim(), text: m[3] };
  });
  if (!lines.length) throw new InputError(`${name}: nobody says anything in it.`);
  return { start: checkTime(head.start, name), saved: checkTime(head.saved || head.start, name), minutes: Number(head.minutes) || 30, recording: head.recording || "", lines };
}

const alike = (a, b) => { const x = new Set(words(a.lines.map(l => l.text).join(" "))), y = new Set(words(b.lines.map(l => l.text).join(" "))); return [...x].filter(w => y.has(w)).length / Math.min(x.size, y.size); };
const typed = t => /^typed/i.test(t.recording);
const voices = t => new Set(t.lines.map(l => l.who.toLowerCase().split(/\s+/)[0]).filter(n => n !== "me"));
/**
 * Two copies are the same call when they start within 15 minutes and mostly say the same words, or when they start within 5 minutes and share two voices. One is enough if one copy is your typed notes. Nobody is on two calls at once.
 * If each one starts nearest to a different invitation, they're two calls, however alike they sound.
 */
export function sameCall(a, b, calendar = []) {
  const gap = Math.abs(minutesBetween(a.start, b.start)), near = t => calendar.filter(e => !e.cancelled).map(e => [Math.abs(minutesBetween(e.start, t.start)), e.start]).filter(x => x[0] <= 15).sort((x, y) => x[0] - y[0])[0]?.[1];
  const [x, y] = [near(a), near(b)]; if (gap > 15 || (x && y && x !== y)) return false;
  const v = voices(a), w = voices(b), both = [...v].filter(n => w.has(n)).length, me = [a, b].some(t => t.lines.some(l => /^me$/i.test(l.who)));
  return alike(a, b) >= 0.7 || (gap <= 5 && both + (me ? 1 : 0) >= (typed(a) !== typed(b) ? 1 : 2));
}

const RECORD = /\b(?:record(?:s|ed|ing|er)?|notetaker|transcri\w+|taping|on tape|tape (?:this|it|the call)|off the record)\b|\b(?:turn|switch) (?:it|that|this)(?: thing)? off\b|\b(?:turn|switch) off\b|\bchanged my mind\b|\bdidn't agree to\b|\b(?:don't|not) (?:keep|save)\b|\bstop it (?:there|now)\b/i, CLEAR = /^(?:yes|yep|yeah|sure|of course|fine|go ahead|ok|okay|no problem|absolutely|happy to|that's fine|certainly|please do)\b/i, AGAINST = /\b(?:don't|not|rather|but|no(?! problem)|unless|except|off|only if)\b/i;
/**
 * Why a transcript can't be read yet, or "" if it can. Three things have to be true. The file says "everyone said yes" with nothing added, each voice that was asked gives its own yes, and nobody says anything else about recording.
 * If nobody asks out loud, there's nothing to check the line against, so it's believed. Somebody who says nothing at all can't be noticed.
 */
export function recordingDoubt({ recording = "", lines = [] }) {
  const r = recording.trim(); if (/^typed notes(?:,? not recorded)?\.?$/i.test(r)) return "";
  if (!/^everyone said yes\.?$/i.test(r)) return r ? `The file says "${r}". Only "everyone said yes" counts, with nothing added.` : "Nothing in the file says that everyone agreed to be recorded.";
  const text = l => l.text.replace(/\u2019/g, "'"), about = lines.filter(l => RECORD.test(text(l))), ask = lines.findIndex(l => RECORD.test(text(l)) && text(l).includes("?")), late = lines.find(l => /\b(?:just joined|joined late|joining late|sorry I'm late)\b/i.test(text(l)));
  const other = about.find(l => l !== lines[ask] && !(ask >= 0 && l === lines.slice(ask + 1).find(x => x.who === l.who) && l.who !== lines[ask].who && sentences(text(l)).every(s => pureYes(s, text(lines[ask]))))); if (other) return `${other.who} says something else about recording: "${other.text}"`;
  if (ask < 0) return late ? `${late.who} joined late, and nobody asks them.` : "";
  const mind = /\bmind\b/i.test(text(lines[ask])); for (const who of new Set(lines.map(l => l.who))) {
    if (who === lines[ask].who) continue; const l = lines.slice(ask + 1).find(l => l.who === who), said = l ? sentences(text(l))[0] : "", ok = mind ? said.replace(/^(?:no|not at all)\b[,. ]*/i, "") : said;
    if (!l || !((mind && (DONT_MIND.test(said) || (ok !== said && !ok))) || pureYes(ok, mind ? "" : text(lines[ask])) && !(mind && ok === said) || (CLEAR.test(ok) && !AGAINST.test(ok) && !(mind && ok === said && /^y/i.test(ok))))) return l ? `${who} was asked, and I can't tell that this is a yes: "${l.text}"` : `Nobody hears ${who} say yes.`;
  }
  return "";
}

export function findCalls({ transcripts, calendar, people, now, recorders = [] }) {
  const groups = [];
  for (const t of transcripts.filter(t => t.saved <= now)) { const g = groups.find(g => g.some(x => sameCall(x, t, calendar))); g ? g.push(t) : groups.push([t]); }
  const taken = new Set(), ids = new Map(), saved = g => g.map(x => x.saved).sort()[0];
  // Two people can be on two calls at ten o'clock. The names in the transcript say which invitation is whose.
  const names = (e, g) => (e.invited || []).map(x => byEmail(people, x)).filter(p => p && g.some(t => t.lines.some(l => [p.name, first(p)].some(n => n.toLowerCase() === l.who.toLowerCase())))).length;
  return groups.sort((a, b) => saved(a).localeCompare(saved(b))).map(g => {
    // Typed notes need nobody's yes, so if there are some, a recording that's in doubt isn't used.
    const mine = g.filter(x => typed(x) && !recordingDoubt(x)), mailed = g.every(x => x.place === "inbox") && !recorders.includes(g[0].from) ? `It came by email from ${g[0].from || "somebody"}, and that isn't a recorder you've told me about.` : "", doubt = mailed || g.map(recordingDoubt).find(Boolean) || "", use = doubt && mine.length ? mine : g;
    const best = [...use].sort((a, b) => (a.place === "inbox") - (b.place === "inbox") || b.lines.length - a.lines.length || a.place.localeCompare(b.place))[0];
    const event = calendar.filter(e => !e.cancelled && Math.abs(minutesBetween(e.start, best.start)) <= 15).sort((a, b) => names(b, g) - names(a, g) || taken.has(a.id) - taken.has(b.id) || Math.abs(minutesBetween(a.start, best.start)) - Math.abs(minutesBetween(b.start, best.start)))[0];
    const start = event?.start || best.start, others = (event?.invited || []).map(e => byEmail(people, e)).filter(p => p && p.kind !== "us");
    if (event) taken.add(event.id); const time = `C-${day(start)}-${start.slice(11, 16).replace(":", "")}`, n = (ids.get(time) || 0) + 1; ids.set(time, n);
    return { id: n === 1 ? time : `${time}-${n}`, start, minutes: event?.minutes || best.minutes, event: event?.id || null, title: event?.title || "A call with no invitation", invited: event?.invited || [], company: others[0]?.company || (event ? "Us" : "Not known"), found_in: g.map(x => x.place + ": " + x.ref).sort(), recording: best.recording, doubt: use === g ? doubt : "", differ: use.some(x => alike(x, best) < 0.7), lines: best.lines };
  }).sort((a, b) => a.start.localeCompare(b.start));
}

/** Nobody's words are used until this says yes. */
export const mayRead = call => !(call.doubt || recordingDoubt(call));

/** Calls that should have a row by now and don't. Three hours is long enough for any recorder. */
export function missing({ calendar, rows, now, hours = 3 }) {
  return calendar.filter(e => e.call && !e.cancelled && e.start <= now && minutesBetween(e.start, now) - e.minutes >= hours * 60 && !rows.some(r => r.event === e.id && r.state !== "no notes"));
}
