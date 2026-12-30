// The second pair of eyes. It didn't write the reply, and it isn't told how the writer got there.
// It gets four things: what the customer wrote, the draft, the sections the draft names, and today's date.
//
// Code can't tell what a sentence means. "We ship to Mexico" uses the same words as "We can't ship to Mexico." So it
// doesn't try. A sentence passes when the article has that exact sentence, or a person has approved it as part of the
// frame. Everything else goes to a person, true or not. And a draft can't leave out a sentence, or move one. "Boil it, then
// fill it" has all the right words. So each section has to be there whole, in the article's own order, with nothing in between.
import { safeName } from "./drafts.mjs";

const PROMISE = /\b(guarantee\w*|promise\w*|refund\w*|money back|free of charge|for free|compensat\w*|approved|discount\w*|store credit|on us)\b/i;
// 240, 1.5 and $9 are facts. A wrong one sounds as sure as a right one, so every number is looked up.
// "Two years" is as wrong as "2 years", so number words count too. "One" doesn't, because it's usually not a number.
const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, ninety: 90 };
const IN_WORDS = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "gi");
export const numbers = (text) => (text.replace(IN_WORDS, (w) => WORDS[w.toLowerCase()]).match(/\$?\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/[$,]/g, "").replace(/\.0+$/, ""));
const sentences = (text) => text.split(/\n+|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
const same = (s) => s.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
// "Hi Ana," and nothing else. "Hi, we ship to Mexico." is a claim with a greeting stuck on.
const greeting = (line, name) => (name ? same(line) === same(`Hi ${safeName(name)},`) : /^Hi [^.!?:;]{1,40},$/.test(line) && line.split(" ").length <= 4);

export function checkReply({ message, draft, sections, unanswered = [], ours = "" }) {
  const why = [], source = sections.map((s) => `${s.title} ${s.heading} ${s.text}`).join(" ");
  if (!sections.length) return { ok: false, why: ["No help article is named, so there's nothing to check it against."] };
  for (const s of sections) if (s.overdue) why.push(`${s.file} was due a review on ${s.review_by}. ${s.owner} has to read it before anyone quotes it.`);
  const known = new Set(numbers(`${source} ${message.order_id || ""}`));
  for (const n of new Set(numbers(draft))) if (!known.has(n)) why.push(`It says ${n}. That number isn't in ${sections.map((s) => s.ref).join(" or ")}.`);
  const promised = draft.match(PROMISE);
  if (promised && !source.toLowerCase().includes(promised[0].toLowerCase())) why.push(`It says "${promised[0]}". Money and promises are a person's to make.`);
  const fromArticle = sections.flatMap((x) => sentences(x.text)), allowed = new Set([...fromArticle, ...sentences(ours)].map(same));
  const [first, ...rest] = draft.trim().split("\n"), lines = sentences(greeting(first.trim(), message.name) ? rest.join("\n") : draft).filter((x) => x !== "[YOUR NAME]");
  for (const x of lines) if (!allowed.has(same(x))) why.push(`"${x}" isn't something the article says in those words, so I can't show it's true.`);
  const there = new Set(lines.map(same)), left = fromArticle.filter((x) => !there.has(same(x)));
  if (!why.length && left.length) why.push(`It leaves out: "${left.join(" ")}" That could change the answer.`);
  const run = lines.map(same).join("\n");
  if (!why.length) for (const s of sections) if (!`\n${run}\n`.includes(`\n${sentences(s.text).map(same).join("\n")}\n`)) why.push(`It has the sentences of ${s.ref} in a different order. The article's order may matter.`);
  if (!why.length && fromArticle.some((x) => lines.filter((y) => same(y) === same(x)).length > sections.filter((s) => sentences(s.text).some((y) => same(y) === same(x))).length)) why.push("It says one of the article's sentences more than once. A step done twice may be wrong.");
  for (const q of unanswered) why.push(`They also asked: "${q}" Nothing here answers that.`);
  if (/\{\{|\bundefined\b/.test(draft)) why.push("A blank was left unfilled.");
  if (draft.split(/\s+/).length > 160) why.push("It's over 160 words.");
  return { ok: !why.length, why };
}
