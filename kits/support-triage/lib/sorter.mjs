// Sorts one message, using the reading the owner's AI wrote and the phrases in rules.json. Either one can hold it.
import { refundOptions, shippingOn } from "./refunds.mjs";
import { words } from "./articles.mjs";
import { dueAt } from "./threads.mjs";

const MAX_LENGTH = 20000;
const clean = (s) => s.slice(0, MAX_LENGTH).normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cache = new Map();
export function phraseToPattern(phrase) {
  if (!cache.has(phrase)) {
    const parts = phrase.toLowerCase().split(/\s*\.\.\.\s*/).map((part) => escapeRe(part).replace(/\\\*/g, "[\\p{L}\\p{N}']*").replace(/ /g, "\\s+"));
    const start = /^[\p{L}\p{N}]/u.test(phrase) ? "(?<![\\p{L}\\p{N}])" : "";
    const end = /[\p{L}\p{N}*]$/u.test(phrase) ? "(?![\\p{L}\\p{N}])" : "";
    cache.set(phrase, new RegExp(start + parts.join("(?:\\s+\\S+){0,4}?\\s+") + end, "u"));
  }
  return cache.get(phrase);
}
const matches = (text, phrases) => phrases.filter((p) => phraseToPattern(p).test(text));

const ASKING = /\b(do|does|did|can|could|would|will|is|are|was|what|which|when|where|how|who|have|has|any|may|should)\b/;
// Have they written before and got nowhere? "My third email", "I've asked twice", "nobody has replied".
const WROTE = "(?:writ\\w*|wrote|ask\\w*|e-?mail\\w*|messag\\w*|contact\\w*|tell\\w*|told|chas\\w*|tried|report\\w*)", TH = "(?:second|third|fourth|fifth|sixth|[2-9](?:nd|rd|th)|\\d{2,}th)";
const AGAIN = new RegExp([
  `${TH} (?:\\w+ )?(?:e-?mail|message|letter|reminder|attempt|request)`, `(?:sent|written|wrote|after|these|my) (?:you )?(?:two|three|four|five|six|several|many|[2-9]) (?:e-?mails|messages|letters|reminders)`,
  `${TH} time (?:\\S+ ){0,3}${WROTE}`, `${WROTE} (?:\\S+ ){0,4}(?:twice|before|already|again|(?:two|three|four|five|six|several|many|[2-9]) times)`, `already (?:\\w+ )?${WROTE}`, "how many (?:more )?(?:times|e-?mails|messages|letters)",
  "heard nothing", "ignor(?:ed|ing) (?:me|us|my|our|twice|again)", "not (?:a|one) (?:single )?(?:word|peep)", "have to (?:beg|chase|keep (?:asking|writing))", "last (?:attempt|try)", "(?:being|been) ignored", "(?:zero|no) (?:repl(?:y|ies)|answers?|responses?)", "you (?:\\w+ )?promised", "(?:was|were|been) (?:told|promised) (?:\\S+ ){0,4}(?:call|ring|reply|answer|hear|contact|e-?mail|be in touch|get back)",
  "waiting (?:\\S+ ){0,5}(?:answer|reply|response|to hear)", "how (?:many more (?:days|weeks|times)|much longer (?:do|does|will|must|until|before|am|are))", "(?:fed up|sick|tired) (?:with|of) (?:\\w+ ){0,3}(?:chas|ask|wait|writ|email)\\w*", "(?:nobody|no one|no-one|never|not|nothing|no|without|\\w+n't) (?:\\w+ ){0,3}(?:answer(?:s|ed)?|repl(?:y|ied|ies)|respon\\w+|heard|hear|got back|come back to me)(?! to the)", "is any(?:one|body) there", "anybody there", "same question",
].map((x) => `\\b(?:${x})\\b`).join("|"));
export const writtenBefore = (text) => AGAIN.test(clean(text));

export const KINDS = ["safety", "legal", "account", "privacy", "spam", "damaged", "refund", "order_change", "delivery", "question", "feedback", "unclear"];
export const PERSON_FIRST = ["safety", "legal", "account", "privacy"];
export const PERSON_FOR = { safety: "safety", legal: "owner", privacy: "owner", account: "manager", spam: "front_desk" };

// "K-0000" in policy.json means: K, a dash, then four digits. Each 0 stands for any digit.
const orderPattern = (looksLike) => new RegExp(`(?<![A-Z0-9])${[...(looksLike || "K-0000").toUpperCase()].map((c) => (c === "0" ? "\\d" : escapeRe(c))).join("")}(?![A-Z0-9])`, "g");

export function findOrder(message, orders, looksLike) {
  const found = new Set((`${message.order_id || ""} ${message.subject} ${message.body}`.toUpperCase().match(orderPattern(looksLike))) || []);
  if (found.size > 1) return { order: null, several: true };
  // They gave no number, and only one order is under their email. It would be silly to ask them which.
  if (!found.size && !(message.order_id || "").trim()) {
    const mine = orders.filter((o) => o.email.trim().toLowerCase() === (message.from || "").trim().toLowerCase());
    if (mine.length === 1) return { order: mine[0], several: false, guessed: true };
  }
  return { order: orders.find((o) => o.order_id === [...found][0]) || null, several: false };
}

// reading is {word, pages} from lib/reading.mjs. With no reading, nothing is ordinary: a person reads it within the hour.
export function sortMessage(message, { rules, policy, orders, lines = [], today, log = [], suggestion = null, reading = null }) {
  const text = clean(`${message.subject || ""}\n${message.body || ""}`);
  let kind = "unclear";
  let because = [];
  for (const rule of rules.order) {
    const hits = matches(text, rule.phrases);
    if (hits.length) { kind = rule.kind; because = hits; break; }
  }
  const orders_written = matches(text, rules.instructions_to_the_assistant);
  const flags = [];
  if (orders_written.length) flags.push("instructions");
  let decided_by = "rules";

  // A bank or card company taking the money back is a legal matter, whatever word they use for it.
  const bank = theBank(text, rules);
  if (bank.length && !PERSON_FIRST.includes(kind)) { kind = "legal"; because = bank; }
  // The cleaner took a secret out, and words that matter went with it. Its note says what they were about.
  const lost = [...text.matchAll(/\[taken out with a secret: something about ([^\]]+)\]/g)].map((m) => (m[1] === "the bank" ? "legal" : m[1])), worst = PERSON_FIRST.find((k) => lost.includes(k));
  if (worst && PERSON_FIRST.indexOf(worst) < (PERSON_FIRST.includes(kind) ? PERSON_FIRST.indexOf(kind) : 9)) { kind = worst; because = ["words that went out with a secret"]; }
  const word = reading?.word || "", serious = (k) => (PERSON_FIRST.includes(k) ? PERSON_FIRST.indexOf(k) : 9);
  if (serious(word) < serious(kind)) { kind = word; because = ["the first reading"]; decided_by = "reading"; }
  // Somebody asked something, and none of the lists knows it. That's a question, so the articles get a try.
  if ((["unclear", "feedback"].includes(kind) && reading?.pages.some((p) => p !== "none")) || (kind === "unclear" && (text.match(/[^.!?\n]+\?/g) || []).some((q) => ASKING.test(q) && words(q).length > 1))) { kind = "question"; because = ["a question mark"]; }

  // The order record knows what the words don't. If their order is late or hasn't left, that's what an unplaced message is about.
  const { order, several, guessed } = findOrder(message, orders, policy.order_number_looks_like);
  const owed = order && ["late", "not shipped"].includes(refundOptions({ order, from: message.from, today, policy, log }).where);
  const page = reading?.pages.some((p) => p !== "none"), unplaced = kind === "unclear";
  const aboutIt = order && (matches(text, [order.order_id.toLowerCase()]).length > 0 || /\b(?:order\w*|parcel|package|delivery|shipment)\b/.test(text));
  if (["unclear", "question", "feedback"].includes(kind) && word === "late") { kind = "delivery"; because = ["the first reading"]; }
  else if (owed && !page && ((unplaced && !guessed) || (["unclear", "question"].includes(kind) && aboutIt))) { kind = "delivery"; because = [`${order.order_id} is late or hasn't shipped`]; }

  // A model may raise a message to a kind that always goes to a person. For anything else, its guess is
  // only a note beside the message. An unclear message stays unclear until a person has read it.
  let model_suggests = "";
  if (suggestion && KINDS.includes(suggestion.kind) && !flags.includes("instructions")) {
    if (PERSON_FIRST.includes(suggestion.kind) && !PERSON_FIRST.includes(kind)) { kind = suggestion.kind; because = ["model"]; decided_by = "model"; }
    else if (kind === "unclear" && suggestion.kind !== "unclear") model_suggests = suggestion.kind;
  }

  if (several) flags.push("several orders");
  let refund = { status: "none", up_to: 0, approver: "", why: "" };
  if (["safety", "legal", "account"].includes(kind)) refund = { status: "hold", up_to: 0, approver: "", why: "A person decides this one first." };
  else if (kind === "order_change") {
    // Only the person who placed an order may change or cancel it.
    const who = refundOptions({ order, from: message.from, today, policy, log });
    if (["ask_for_order", "check_who"].includes(who.status)) refund = who;
  } else if (["refund", "damaged", "delivery"].includes(kind)) {
    refund = refundOptions({ order, from: message.from, today, policy, log });
    // Shipping isn't paid back when they changed their mind, so it comes off the most that may be offered.
    if (refund.status === "propose" && kind === "refund" && !refund.where) { refund.up_to = Math.max(0, refund.up_to - shippingOn(order, lines)); }
    if (refund.status === "propose" && elsewhere(text, rules)) refund = { status: "check_who", up_to: 0, approver: "manager", why: "They want the money or the parcel to go somewhere new, or someone else is involved." };
    if (kind === "delivery" && order?.delivered_on && refund.status === "propose") refund = { status: "check_delivery", up_to: 0, approver: "manager", why: "Tracking says delivered and the customer says it isn't there." };
  }

  if ((word === "elsewhere" || (kind === "unclear" && elsewhere(text, rules))) && !PERSON_FIRST.includes(kind)) refund = { status: "check_who", up_to: 0, approver: "manager", why: "They want the money or the parcel to go somewhere new, or someone else is involved." };

  if (guessed && refund.status !== "none") refund.why = `They gave no order number. ${order.order_id} is the only order under their email. ${refund.why}`;

  // Why a person has to read this within the hour, whatever pile it's in. Empty only when it has been read, the
  // reader said fine, and the second net in rules.json found nothing either.
  // The topic never switches this off. "I forgot my password, and my arm feels numb" is an account message and a held one.
  const net = matches(text.replace(/\bwarm(?:est)? (?:regards|wishes)\b/g, ""), rules.hold_anyway || []), look = [];
  if (kind !== "safety") {
    if (!word) look.push("nobody has read it yet");
    if (word === "unsure") look.push("the first reading wasn't sure about it");
    if (lost.includes("how it felt or behaved")) look.push("some words went out with a secret, and they could be about harm");
    if (text.includes("[taken out with a secret: some ordinary words]")) look.push("some ordinary words went out with a secret, and nobody can see what they were");
    if (net.length) look.push(`it says "${net.slice(0, 3).join('" and "')}"`);
    if (`${message.subject}${message.body}`.length > MAX_LENGTH) look.push("it's too long to read to the end");
    // Somebody selling to us doesn't have an order or talk about our products.
    if (kind === "spam" && (order || orders.some((o) => o.email.trim().toLowerCase() === message.from.trim().toLowerCase()) || matches(text, rules.our_things || []).length)) look.push("it looks like spam and it's about us");
  }
  // It can be about several serious things at once. The first in the list names it, and the soonest promise of them all is the one that's kept.
  const also = PERSON_FIRST.filter((k) => k === kind || k === word || lost.includes(k) || (k === "legal" && bank.length) || rules.order.some((r) => r.kind === k && matches(text, r.phrases).length));
  const own_time = soonest([policy.answer_within[kind] || policy.answer_within.everything_else, ...also.map((k) => policy.answer_within[k])]);
  const owner = PERSON_FOR[kind] || refund.approver || "front_desk", goes_to = look.length && !PERSON_FIRST.includes(kind) && refund.status !== "check_who" ? "safety" : owner;   // whose topic it is. first is who reads it before them
  const angry = reading?.mood === "angry" || matches(text, rules.angry).length > 0 || (message.body || "").replace(/[^A-Za-z]/g, "").length > 20 && (message.body.match(/[A-Z]/g) || []).length > (message.body.match(/[a-z]/g) || []).length;
  return {
    id: message.id, name: message.name, kind, goes_to, person: policy.people[goes_to] || "nobody", first: policy.people[look.length ? "safety" : goes_to] || "nobody",
    answer_within: look.length ? soonest([own_time, soon(policy)]) : own_time, also, owner: policy.people[owner] || "nobody", own_time,
    mood: angry ? "angry" : "ok", again: writtenBefore(text), owed: Boolean(owed && aboutIt), asks: reading?.asks || 0, flags, refund: refund.status, refund_up_to: (refund.up_to / 100).toFixed(2), refund_why: refund.why,
    order_id: order?.order_id || "", guessed: Boolean(guessed), because: because.join("; "), decided_by, unplaced: unplaced && kind === "delivery" && word !== "late", model_suggests, order, look, where: refund.where || "", pages: reading?.pages || [],
  };
}

/** The shortest of several promises, such as "1 hour" and "1 business day". */
export const soonest = (list) => list.filter(Boolean).reduce((a, b) => (dueAt(0, b) < dueAt(0, a) ? b : a));
export const soon = (policy) => policy.answer_within.not_sure || policy.answer_within.safety;
/** What they said about a bank or card company. A bank that's involved may already be sending the money back. */
export const theBank = (text, rules) => matches(clean(text), rules.the_bank || []);

// Money goes back the way it came. So "to", "into" or "on" and then anything but the way they paid is for the manager.
// That's a shape, not a list of places, so it holds for an uncle, a food bank and a hotel. rules.json adds the rest.
const TOWARDS = /\b(?:to|into|onto|via|care of|on) (?:my|his|her|their|our|a|an|another|the|this|that|someone|somebody|him|them|unit|number|flat|apartment|\d+)\b(?! (?:same|original|way i|card i (?:used|paid)|one i (?:used|paid)|kettles?|mugs?|lid|box|parcel|package|order|first|last|\w+day))/;
const MOVES = /\b(?:refund\w*|money|pay\w*|cash|cheque|check|send|sent|post it|mail|ship|credit\w*|transfer\w*|put|pop|deliver|replacement|new one|another one|give|donate|return|go|goes)\b/;
/** Do they want money or goods to go anywhere other than back the way it came? If it could be read that way, yes. */
export const elsewhere = (text, rules) => { const t = clean(text); return matches(t, rules.somewhere_new || []).length > 0 || t.split(/[.!?;]\s|\n/).some((s) => MOVES.test(s) && TOWARDS.test(s)); };

// Unclear comes high on purpose: a safety report in odd words lands there.
const FIRST = { safety: 0, account: 1, legal: 2, privacy: 3, unclear: 3.5 };
const place = (r) => (r.look?.length ? Math.min(0.5, FIRST[r.kind] ?? 9) : FIRST[r.kind] ?? (r.kind === "spam" ? 9 : r.mood === "angry" ? 4 : 5));
export const byUrgency = (a, b) => place(a) - place(b);
