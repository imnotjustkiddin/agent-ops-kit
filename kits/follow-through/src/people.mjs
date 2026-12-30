// Who was that? Transcripts misspell names, so a name in a transcript is a clue and the invitation is the evidence.
import { InputError } from "./files.mjs";
const low = s => String(s || "").toLowerCase().trim();

export function checkPeople(list) {
  const seen = new Set();
  for (const p of list) {
    for (const k of ["name", "email", "company", "kind"]) if (!p[k]) throw new InputError(`people.json: ${p.name || p.email || "a person"} has no ${k}.`);
    if (seen.has(low(p.email))) throw new InputError(`people.json: ${p.email} appears twice.`); seen.add(low(p.email));
  }
  return list;
}
/** An address one or two letters away from one you know. That's how a fake bill gets paid. */
export function lookalike(people, email) {
  const a = low(email);
  return people.find(p => { const b = low(p.email); let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let was = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, was + (a[i - 1] !== b[j - 1])); was = up; } } return row[b.length] > 0 && row[b.length] <= 2; });
}
export const byEmail = (people, email) => people.find(p => low(p.email) === low(email));
export const first = p => p.name.split(" ")[0];

/** A rough key for how a name sounds. Kieran and Ciaran share one. */
export function sound(name) {
  const s = low(name).replace(/[^a-z]/g, "").replace(/^ph/, "f").replace(/bh/g, "v").replace(/^[cq](?![h])/, "k").replace(/ck/g, "k").replace(/c/g, "k").replace(/ph/g, "f").replace(/z/g, "s").replace(/w/g, "v");
  return (s[0] || "") + s.slice(1).replace(/[aeiouyh]/g, "").replace(/(.)\1+/g, "$1");
}

/** A label worth remembering for the next call. "Me", "Speaker 2" and a name that belongs to somebody you know can mean another person next time. */
export const worthKeeping = (label, people) => !/^(me|you|i|us|host|guest|caller|client|unknown.*|(?:speaker|voice|person|participant)\b.*|\W*\d+\W*)$/i.test(label.trim()) && !people.some(p => [low(p.name), low(first(p))].includes(low(label)));

/**
 * Match each speaker label to a person. In order: your answer for this call, the full name, a first name that only one guest has, a mishearing we were told about before, then whoever is left on the invitation, if the two names sound alike. A name that sounds nothing like theirs is somebody else until you say.
 * Two guests with the same first name are never settled by it, and nor is somebody you know who wasn't invited. Anyone still unmatched stays unmatched.
 */
export function whoSpoke(labels, invited, people, heard, named = {}) {
  const found = {}, how = {}, left = new Set(invited.map(low)), take = (l, p, why) => { found[l] = p.email; how[l] = why; left.delete(low(p.email)); };
  const guests = () => [...left].map(e => byEmail(people, e)).filter(Boolean), rest = () => labels.filter(l => !found[l]);
  for (const l of labels) if (named[l] && byEmail(people, named[l])) take(l, byEmail(people, named[l]), "you said so");
  for (const l of rest()) { const p = guests().filter(p => low(p.name) === low(l)); if (p.length === 1) take(l, p[0], "name on the invitation"); }
  const twice = new Set(rest().filter(l => invited.map(e => byEmail(people, e)).filter(p => p && low(first(p)) === low(l)).length > 1));
  for (const l of rest()) { const p = guests().filter(p => low(first(p)) === low(l)); if (p.length === 1 && !twice.has(l)) take(l, p[0], "name on the invitation"); }
  for (const l of rest()) if (heard[low(l)] && left.has(heard[low(l)])) take(l, byEmail(people, heard[low(l)]), "misheard this way before");
  for (const l of rest()) { const p = guests().filter(p => low(l).replace(/\.$/, "") === `${low(first(p))} ${low(p.name.split(" ").at(-1))[0]}`); if (p.length === 1) take(l, p[0], "name on the invitation"); }
  const me = rest().filter(l => /^me$/i.test(l)), us = guests().filter(p => p.kind === "us"); if (me.length === 1 && us.length === 1) take(me[0], us[0], "your own notes");
  const one = rest(), stranger = l => people.some(p => [low(p.name), low(first(p))].includes(low(l)));
  if (one.length === 1 && left.size === 1 && !twice.has(one[0]) && !stranger(one[0])) { const p = byEmail(people, [...left][0]); if (p && sound(one[0].split(" ")[0]) === sound(first(p))) take(one[0], p, "the only other person invited"); }
  return { found, how, unknown: rest() };
}

/** Names inside a promise. One exact match with no sound-alike is safe. Anything else goes to a person. */
export function namesIn(text, people) {
  const out = [];
  for (const w of new Set(text.match(/\b[A-Z][a-z]{2,}\b/g) || [])) {
    const like = people.filter(p => low(first(p)) === low(w) || sound(first(p)) === sound(w)); if (!like.length) continue;
    out.push({ word: w, sure: like.length === 1 && low(first(like[0])) === low(w), could_be: like.map(p => p.email) });
  }
  return out;
}
