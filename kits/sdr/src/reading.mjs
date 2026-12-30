// The owner's own AI reads each reply first, says what it is and quotes the words that decide it. Then the word lists look again.
// The word lists can send a message to a person. They can't put somebody on the do-not-contact list against a reading, because a list of words turns "Sounds good, thanks" into a no.
// A reading never sends, approves or answers anything. The worst a fooled one can do is put a wrong draft in front of a person.
import { incoming } from "./inbox.mjs";
import { InputError, readJsonLines } from "./files.mjs";
import { isDate } from "./clock.mjs";
import { digest } from "./yes.mjs";
import { alarms, askedToStop, awayOnly, classify, mightBeNo, plainNo, strangeWords } from "./replies.mjs";

export const KINDS = ["wants to talk", "picked a time", "question or doubt", "later", "someone else", "no", "unclear", "auto-reply"];
/** The reading for this message, if there is one, and only for these exact words. */
export function readingOf(ctx, id, text) {
  const r = ctx.state.readings[id] || (ctx.savedReadings ??= Object.fromEntries(readJsonLines(ctx.file("readings.jsonl")).map(r => [r.id, r])))[id];
  if (!r || r.text !== String(text || "") || !KINDS.includes(r.kind) || !Array.isArray(r.about)) return null;
  return { ...r, print: digest(r) };
}
const one = s => String(s || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
/** The words the reading rests on have to be in the message, they can't be a no themselves, and nothing left over may have a "no" or a "not" in it. */
function proved(text, r) {
  const t = one(text), q = one(r?.quote); if (!q || !t.includes(q) || classify({ kind: "reply", text: q }) === "no") return false;
  return !mightBeNo(t.replace(q, " "), "unclear") && classify({ kind: "reply", text: t.replace(q, " ") }) !== "no";
}
/**
 * What kind of message is it? A no your AI read is a no. So is one made of nothing but a no.
 * When the word lists see a no and your AI doesn't, or nobody has read it, it goes to the owner. It's never put on the list quietly.
 * "They're away" needs both readers, because it's the only kind that lets the messages carry on.
 */
export function judge(ctx, e, r = readingOf(ctx, e.id, e.text)) {
  const words = classify(e); if (e.kind && e.kind !== "reply") return { kind: words };
  let kind = words, unsure = false; const sure = proved(e.text, r);
  if (r?.kind === "no" || plainNo(e.text)) kind = "no";
  else if (words === "no") { kind = !r || r.kind === "auto-reply" ? "unclear" : r.kind; unsure = !sure || askedToStop(e.text); }
  else if (words === "auto-reply" || r?.kind === "auto-reply") kind = r && r.kind !== "auto-reply" ? r.kind : words === "auto-reply" && awayOnly(e.text) ? "auto-reply" : "unclear";
  else if (r) kind = r.kind;
  return { kind, words, might: unsure || !sure && mightBeNo(e.text, kind) || kind === "unclear" && words === "auto-reply", about: [...new Set([...alarms(e.text || "", ctx.moves), ...(r?.about || [])])], reading: r };
}
/** From somebody we can't place. Could these words be asking us to stop? Until a reader has said otherwise, one word the kit doesn't know is enough. */
export const couldBeStop = (ctx, text, j) => Boolean(String(text || "").trim()) && (["no", "unclear"].includes(j.kind) || Boolean(j.might) || mightBeNo(text, "unclear") || !j.reading && strangeWords(text, ctx.moves).length > 0);

/** Everything that came in and nobody has read yet, web forms included. */
export async function toRead(ctx, forms = []) {
  const all = [...await incoming(ctx), ...forms.filter(f => f.asked && f.received <= ctx.now).map(f => ({ id: f.id, from: f.email, received: f.received, text: f.asked, kind: "reply" }))], seen = new Set();
  return all.filter(e => e.kind === "reply" && !seen.has(e.id) && seen.add(e.id) && !ctx.state.answers[e.id] && !ctx.state.door[e.id] && !readingOf(ctx, e.id, e.text));
}
export async function saveReading(ctx, forms, { id, as, about, answer = "", who = "", when = "", quote = "", covers = "" }) {
  const e = (await toRead(ctx, forms)).find(e => e.id === id) || Object.values({ ...ctx.state.events, ...ctx.state.unmatched }).find(e => e.id === id && !ctx.state.answers[id]);
  if (!e) throw new InputError(`There's no message called ${id} waiting to be read.`);
  if (!KINDS.includes(as)) throw new InputError(`"${as || ""}" isn't a kind of reply. Use one of: ${KINDS.join(", ")}. If you aren't sure, use unclear.`);
  const topics = String(about ?? "").split(",").map(s => s.trim()).filter(Boolean), ok = ctx.desk.always_a_person;
  if (!topics.length || topics.some(t => t !== "none" && !ok.includes(t))) throw new InputError(`Say what it touches, with --about. Use none, or any of: ${ok.join(", ")}. Age, a disability, a worry or a body part counts as medical.`);
  if (who && !ctx.state.contacts[who]) throw new InputError(`There is no contact called ${who}.`);
  if (when && (!isDate(when) || when <= ctx.now)) throw new InputError("--when needs a date still to come, such as 2027-05-03.");
  if (quote && !one(e.text).includes(one(quote))) throw new InputError(`"${quote}" isn't in ${id}. Copy the words from the message, exactly as they stand.`);
  ctx.state.readings[id] = { id, text: String(e.text || ""), kind: as, about: topics.filter(t => t !== "none"), answer, who, when, ...(quote ? { quote: one(quote) } : {}), ...(covers.trim() ? { covers: /^(me|(only )?them|the sender|sender)$/i.test(covers.trim()) ? "me" : covers.trim() } : {}), at: ctx.now };
  ctx.save(); return ctx.state.readings[id];
}
