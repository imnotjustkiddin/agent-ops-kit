// The fixed replies in reply-drafts/, and what each one does to the conversation.
import fs from "node:fs";
import path from "node:path";
import { words } from "./articles.mjs";

// ack      "we've got it, a person will answer." The customer is still waiting, so the clock keeps running.
// ask      we need something from them. Now they're the ones who owe a reply.
// answer   we think it's dealt with. Their next message, or their silence, says whether it was.
const DOES = {
  safety: "ack", legal: "ack", account: "ack", privacy: "ack", check_who: "ack", already_refunded: "ack", outside_window: "ack", over_every_limit: "ack", check_delivery: "ack",
  ask_for_order: "ask", "damaged-propose": "ask", "delivery-propose": "ask", "refund-propose": "ask", "unshipped-propose": "ask", unclear: "ask",
  "unclear-known": "ask", order_change: "answer", feedback: "answer", too_soon: "answer", question: "answer",
};
export const does = (key) => DOES[key] || "answer";

export const draftKey = (r) => {
  if (r.kind === "spam") return null;
  if (r.refund === "ask_for_order") return "ask_for_order";
  // The order record says which reply fits. Someone whose parcel never came can't send it back.
  if (r.refund === "propose" && r.kind !== "damaged" && r.where === "not shipped") return "unshipped-propose";
  if (r.refund === "propose" && r.kind !== "damaged" && r.where === "late") return "delivery-propose";
  if (r.refund === "propose") return `${r.kind}-propose`;
  if (r.kind === "unclear" && r.refund === "none" && r.order_id) return "unclear-known";   // never ask for a number we have
  if (["none", "hold"].includes(r.refund)) return r.kind;
  return r.refund;
};

// A name goes into our reply, so it can't bring brackets, tags or new lines with it.
export const safeName = (name) => (name || "there").replace(/[\r\n<>[\]{}]/g, " ").slice(0, 40);

export const fill = (text, { name, order_id, person, answer_within }) => text.trim().replaceAll("{{name}}", safeName(name)).replaceAll("{{order_id}}", order_id || "your order").replaceAll("{{person}}", person || "a person").replaceAll("{{within}}", answer_within || "1 business day");

/** Questions the fixed reply doesn't answer go in as a blank. A draft with a blank in it can't be sent as it is. */
export const alsoAnswer = (draft, questions) => questions.length ? draft.replace(/\[YOUR NAME\]\s*$/, () => `[ALSO ANSWER: ${questions.join(" ").replace(/[\[\]{}]/g, " ")}]\n\n[YOUR NAME]`) : draft;

// A reply somebody wrote by hand that only says "we've got it". The customer is still waiting, so it mustn't stop the clock.
// Every part of it has to be thanks, a receipt, or something we will do or are doing. One part that says anything else makes it an answer.
const WE = "(?:i|we|someone|somebody|one of us|who|(?:our|the) (?:\\w+ )?(?:team|manager|owner|colleague|department|office)|(?:some|any)(?:one|body) (?:on|from|in) \\w+ \\w+|(?!it\\b|this\\b|that\\b|they\\b|the\\b|a\\b|an\\b|you\\b|your\\b|there\\b|he\\b|she\\b)\\p{L}+)";
const HOLLOW = [
  new RegExp(`^(?:${WE}(?:'ll| will| shall| hopes? to|(?:'m|'re|'s| am| are| is) (?:going to|hoping to|trying to|about to))|will|shall|to)\\b(?! (?:not|only)\\b)`, "iu"),
  new RegExp(`^(?:${WE}(?:'m|'re|'s| am| are| is)|are|am|is|currently|still|now) (?:\\p{L}+ )?\\p{L}+ing\\b`, "iu"),
  new RegExp(`^(?:(?:${WE}|it|this)(?:'ve|'s| have| has| had)? (?:just |now |been |already )*)?(?:passed|forwarded|escalated|handed|flagged|raised|asked|shared|logged|noted|registered|opened|received|read|seen|got|have)\\b(?=.*\\b(?:message|e-?mail|note|request|enquiry|inquiry|complaint|query|ticket|case|on|over|team|manager|owner|to \\p{L}+|it|this)\\b)(?!.*\\b(?:in stock|in (?:black|white)|on its way|on the way)\\b)`, "iu"),
  /^your (?:message|e-?mail|note|request|enquiry|inquiry|complaint|query|case)\b/i,
  /^(?:you'll|you will|you should) (?:hear|get|have|receive)\b.*\b(?:from|back|reply|answer|update|soon|shortly)\b/i,
  /^(?:many )?(?:thank|thanks|(?:so |very )?sorry|apolog|(?:i'm|we're|i am|we are) (?:\w+ )?sorry|we apologi|i apologi|cheers|noted|received|come back to you|get back to you|let me|let us|just letting|just to let|got it|understood|on it|ok|okay|hello|hi|please bear|bear with|please be patient|please wait|hang|hold on|one moment|leave (?:it|this) with|we appreciate|i appreciate|as soon as|once we|once i|when we|when i|while we|while i|until|soon|shortly|in the meantime|for now)(?!.*\b(?:not|\w+n't|cannot)\b)/i,
];
// Something has happened already: sent, refunded, canceled, sold out.
const DONE = /(?:'ve|'s|'re|\b(?:have|has|had|was|were|is|are|went)) (?:\w+ ){0,2}(?:sent|refunded|cancel\w+|replaced|posted|shipped|fixed|changed|paid|sold|booked|deleted|removed|updated|reset|ordered|done|back|settled|sorted|solved|resolved|on its way|on the way)\b/i;
const plain = (s) => s.normalize("NFKC").replace(/[’]/g, "'").trim();
export function onlyHolding(text, about = "") {
  const lines = plain(text).split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && /^(?:hi|hello|hey|dear)\b[^.!?]{0,40}$/i.test(lines[0])) lines.shift();
  if (lines.length > 1 && lines.at(-1).split(/\s+/).length <= 3 && !/[.!?]$/.test(lines.at(-1))) lines.pop();
  const body = lines.join("\n");
  if (/\?\s*$/m.test(body)) return false;   // a question to them is their turn
  const bits = body.replace(/^(?:hi|hello|hey|dear)(?: \p{L}+)?[,.!] */iu, "").split(/[.!;\n]+|,(?:\s*so\s)?|\s+(?:and|but)\s+/).map((x) => x.trim()).filter(Boolean);
  if (bits.every((b) => HOLLOW.some((r) => r.test(b)))) return true;
  // A few words that share nothing with what they wrote, and hold no yes, no or number. It can't be shown to be an answer.
  const theirs = new Set(words(about));
  return words(body).length <= 3 && !DONE.test(body) && !/\d|\b(?:yes|no|not|can|cannot|\w+n't|don|we do|it does)\b/i.test(body) && !words(body).some((w) => theirs.has(w));
}

/** No fixed reply knows what went wrong for an angry customer. A person has to write that line, so the draft can't go out without it. */
export const angryLine = (draft) => draft.replace(/\[YOUR NAME\]\s*$/, () => "[ONE LINE ON WHAT WENT WRONG FOR THEM, IN THEIR WORDS, AND THE DAY IT WILL BE PUT RIGHT]\n\n[YOUR NAME]");
/** They wrote before and nobody answered. Only a person can say why, so the draft has a blank for it. */
export const waitLine = (draft) => draft.replace(/\[YOUR NAME\]\s*$/, () => "[ONE LINE THAT SAYS SORRY FOR NOT ANSWERING BEFORE, AND WHEN THEY WILL HEAR NEXT]\n\n[YOUR NAME]");

const fileFor = (dir, key) => path.join(dir, "reply-drafts", `${key}.md`);
export const hasReply = (dir, key) => fs.existsSync(fileFor(dir, key));
export const fixedReply = (dir, key, who) => fill(fs.readFileSync(fileFor(dir, key), "utf8"), who);
