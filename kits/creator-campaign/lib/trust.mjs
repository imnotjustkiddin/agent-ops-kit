// Who may say yes, which exact file they said yes to, and what this kit can't see.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { readCut, outOfDate } from "./cut.mjs";

const DAY = 864e5, HINT = new Set("ai a.i an a the my our your assistant bot model script system kit agent claude chatgpt chat gpt openai anthropic gemini copilot llm robot automatic auto".split(" "));
/** These words mean software wherever they turn up. The softer ones, like "assistant" or "system", are fine once a human job is written beside them. */
const SURE = /\b(a\.i|ai|\p{L}*(?:bot|gpt)s?|claude|gemini|copilot|siri|alexa|llms?|language models?|automat\p{L}*|algorithms?|artificial|not (?:a )?(?:human|person)|openai|anthropic)\b/iu;
const SOFT = "assistants?|models?|agents?|software|program(?:me)?s?|apps?|tools?|scripts?|systems?|machines?|computers?|virtual|digital|helpers?", soft = new RegExp(`\\b(?:${SOFT})\\b`, "i"), ACTS = new RegExp(`\\b(?:${SOFT}) (?:that|which|to|for|we|i|does|runs|reads|checks)\\b`, "i");
const DOES = /^(?:also |she |he |they )?(?:owns?|runs? (?!on\b)|manages?|fix(?:es)?|sells?|teach(?:es)?|looks? after|works?|does|keeps?|makes?|handles?|serves?|leads?|buys?|books?|cleans?|repairs?|hires?|trains?)\b/i;
const WHO = /\b(owner|co-owner|founder|partner|manager|director|engineer|developer|designer|teacher|mechanic|foreman|forewoman|operator|technician|clerk|cashier|accountant|bookkeeper|editor|buyer|coach|lawyer|head of|(?:shop|sales|store|office|teaching|personal|library|kitchen|dental|legal|care) assistant|assistant (?:manager|buyer|teacher|editor|director|coach)|(?:estate|travel|letting|booking|ticket|insurance|sales) agent|(?:fashion|life) model|sister|brother|wife|husband|mother|father|daughter|son|cousin|friend)s?\b/i;
export const machine = (p) => { const w = (p.who_they_are || "").trim(), n = p.name || ""; if (SURE.test(w) || /\b(AI|A\.I|LLM)\b/.test(n) || /(^|[^\p{L}])(\p{L}*(bot|gpt)|assistant)s?([^\p{L}]|$)/iu.test(n)) return true;
  return soft.test(w) && (ACTS.test(w) || !(DOES.test(w) || (WHO.test(w) && !/\b(?:app|software|tool|program|programme|script|computer|system|machine)s?$/i.test(w)))); };
/** Is this a name at all? The words above only catch the obvious. The real gate is the owner's own list, in `cannot`. */
export const isPerson = (s) => { const w = String(s ?? "").toLowerCase().split(/[^\p{L}.]+/u).filter(Boolean); return w.length > 0 && !w.every((x) => HINT.has(x)); };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Why this name can't do this job, or null. A name nobody put on the list can't do anything, whoever or whatever it is. */
export function cannot(c, name, job, creatorId = "") {
  if (!isPerson(name)) return "There's no person's name on it";
  const p = c.people.find((r) => same(r.name, name)); if (!p) return `${name} isn't in 00-people.csv, the list of people who may say yes`;
  if (machine(p)) return `00-people.csv describes ${name} as "${p.who_they_are || p.name}", and only a person can ${job}`; if (!p.who_they_are) return `00-people.csv doesn't say who ${name} is`;
  if (!/^yes$/i.test(p[job])) return `00-people.csv doesn't say yes to "${job}" for ${name}`;
  return creatorId && c.sourcing.some((r) => r.creator_id === creatorId && same(r.creator, name)) ? `${name} can't ${job} for herself or himself` : null;
}

/** Facts that a person on the list stands behind. The rest are only typing. */
export const checkedFacts = (c) => c.facts.filter((f) => f.fact && f.proof && !cannot(c, f.checked_by, "approve"));

/** Different people write a yes in different ways. A yes with a condition in it isn't one of them. */
export const saysYes = (a) => /^(approved?|yes|y|ok|okay)[.!]?$/i.test((a.decision || "").trim());
const tick = (s) => /^(yes|y)$/i.test((s || "").trim()), ver = (v) => String(v ?? "").trim().toLowerCase().replace(/^v(?:er(?:sion)?)?\.?\s*/, ""), mark = (s) => (s || "").trim().toLowerCase(), file = (s) => ((s || "").trim() ? path.basename(s.trim()) : "");
const IFS = /\b(once (?:she|he|they|it|that|the|we|you|this)|as soon as|haven't (?:watched|seen|looked|read)|didn't (?:watch|look|read)|not (?:watched|seen|looked|read)|provided|on condition|subject to|as long as|if (?:she|he|they|it|we|the|that)|after (?:she|he|they|the change|a change|that)|unless|pending|when (?:she|he|they) (?:has|have|takes?|fix\w*|changes?|cuts?)|(?:needs?|has|have) to (?:change|go|come out|be)|take (?:that|it|out)|without watching|unwatched|trust (?:her|him|them))\b/i;
/** The owner answers one question: "Yes as it is, or yes after a change?" Only the first is a yes. The note beside it is read too, and always shown. */
export function unsettled(a) {
  if (!tick(a.facts_right) || !tick(a.disclosure_right)) return `${a.id} is approved, but it doesn't say yes to both the facts and the ad label.`;
  if (!/^(yes|y|as it is|as is|yes as it is|yes, as it is)$/i.test((a.as_it_is || "").trim())) return a.as_it_is ? `${a.id} is a yes after a change ("${a.reason || "no note"}"). The changed one needs its own yes.` : `Ask ${a.reviewer || "the reviewer"} about ${a.id}: "Yes as it is, or yes after a change?" Then write the answer under as_it_is.`;
  return IFS.test((a.reason || "").replace(/’/g, "'")) ? `The note on ${a.id} reads like a condition: "${a.reason}". Ask ${a.reviewer} again: "Yes as it is, or yes after a change?"` : null;
}
/** What a row in the log is about: the video, its story frames, or the words under the post. */
export const partOf = (a) => { const t = (a.part || "").trim().toLowerCase(); return ["video", "frames", "text"].includes(t) ? t : /\b(frames?|stor(?:y|ies))\b/i.test(a.piece || "") ? "frames" : /\b(post text|post's text|words under|description)\b/i.test(a.piece || "") ? "text" : "video"; };

/** A yes is good for two weeks. After that somebody looks again, because prices, dates and people change. */
export const YES_LASTS = 14;
/** Is this yes about this exact video, and still fresh? Null means it is. */
export function wrongCut(c, a, post, part = "video") {
  if (partOf(a) !== part) return `${a.id} is about the ${{ video: "video", frames: "story frames", text: "words under the post" }[partOf(a)]}, not this.`;
  if (a.post_id !== post.post_id) return `${a.id} doesn't say it's for ${post.post_id}.`;
  if (!a.version || !a.fingerprint) return `${a.id} doesn't say which file was watched. It needs the version and the fingerprint.`;
  if (!a.file) return `${a.id} doesn't name the file that was watched.`;
  if (part === "video" && (post.posted || post.fingerprint || post.version)) {
    if (!post.version || !post.fingerprint) return `Nobody wrote down which file went up as ${post.post_id}, so I can't match it to ${a.id}.`;
    if (file(post.file) !== file(a.file)) return `${a.id} was a yes to ${a.file}. ${post.post_id} names ${post.file || "no file"}.`;
    if (ver(post.version) !== ver(a.version) || mark(post.fingerprint) !== mark(a.fingerprint)) return `${a.id} was a yes to version ${a.version} (${a.fingerprint}). This is version ${post.version} (${post.fingerprint}).`;
  }
  // An older cut is one that came in no later, with a lower version, or the same one on an earlier row. Every other cut ends this yes.
  const at = c.approvals.indexOf(a), older = (x, i) => x.received && a.received && x.received <= a.received && (Number(ver(x.version) || NaN) < Number(ver(a.version)) || (Number(ver(x.version) || NaN) === Number(ver(a.version)) && i < at)), again = (x) => mark(x.fingerprint) === mark(a.fingerprint) && file(x.file) === file(a.file) && saysYes(x) && !unsettled(x) && !cannot(c, x.reviewer, "approve", x.creator_id), rivals = c.approvals.filter((x, i) => x !== a && partOf(x) === part && !again(x) && !(post.posted && x.received > post.posted) && !older(x, i));
  const lost = rivals.find((x) => (!x.creator_id || x.creator_id === a.creator_id) && !c.posts.some((p) => p.post_id === x.post_id)); if (lost) return `${lost.id} doesn't say which video it's about. It could be this one, so ${a.id} has to wait until it does.`;
  const newer = rivals.find((x) => x.post_id === a.post_id);
  if (newer) return `A newer cut came in after ${a.id}. ${newer.id} says "${newer.decision || "waiting"}", so the old yes is over.`;
  if (!a.decided_on || !a.received || (a.received && a.decided_on < a.received)) return `${a.id} has no real date on the yes.`;
  const day = post.posted || c.asOf; if (post.posted && a.decided_on > post.posted) return `The yes in ${a.id} came on ${a.decided_on}, after it went up.`;
  return day && Date.parse(day) - Date.parse(a.decided_on) > YES_LASTS * DAY ? `The yes in ${a.id} is from ${a.decided_on}, and a yes lasts ${YES_LASTS} days. Look again.` : wrongFile(c, a) || wrongWords(c, a, post, part);
}
/** Twelve letters and numbers worked out from what's inside the file. Change one second of the video and they change. */
export function fingerprint(file) {
  const h = createHash("sha256"), fd = fs.openSync(file, "r"), part = Buffer.alloc(1 << 20); try { for (let n; (n = fs.readSync(fd, part)) > 0; ) h.update(part.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest("hex").slice(0, 12);
}
/** The campaign's own cuts folder. Loop's sheets have none, so they use the practice files that come with the kit. */
const PRACTICE = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "practice-cuts");
const cutFile = (c, a) => { const own = path.join(c.folder, "cuts"), f = path.join(fs.existsSync(own) ? own : PRACTICE, path.basename(a.file)); return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null; };
/** A typed fingerprint proves nothing, so this opens the file and works it out. No file, no yes. */
export function wrongFile(c, a) {
  const f = a.file && cutFile(c, a); if (!f) return `I can't find ${a.file || "a file"} in the cuts folder, so I can't tell if it's the one ${a.id} said yes to.`;
  const now = fingerprint(f); return now === mark(a.fingerprint) ? wrongCaptions(c, a, f) : `${a.file} isn't the file that ${a.id} said yes to. Its fingerprint is now ${now}.`;
}

/** Captions beside a video are part of what was approved, and they're easy to change. Their own fingerprint sits in words_fingerprint. */
export function captionsBeside(f, taken = []) {
  if (/\.(txt|md|srt|vtt)$/i.test(f)) return []; const base = path.basename(f).replace(/\.[^.]+$/, "").toLowerCase(), dir = path.dirname(f);
  // Anything that starts with the video's name counts, like "v.en.srt" or "v_spanish.srt", unless it was approved on its own or belongs to another video, like "v_2.mp4".
  const all = fs.readdirSync(dir), longer = [...all, ...taken].filter((x) => !/\.(srt|vtt|txt|sbv|ass|ssa|ttml|dfxp|scc)$/i.test(x)).map((x) => path.basename(x).replace(/\.[^.]+$/, "").toLowerCase()).filter((x) => x !== base && x.startsWith(base));
  return all.filter((x) => { const n = x.toLowerCase(); return n.startsWith(base) && /^(?=[^\p{L}\p{N}]).*\.(srt|vtt|txt|sbv|ass|ssa|ttml|dfxp|scc)$/u.test(n.slice(base.length)) && !taken.includes(x) && !longer.some((l) => n.startsWith(l)); }).sort().map((x) => path.join(dir, x));
}
function wrongCaptions(c, a, f) {
  const all = captionsBeside(f, c.approvals.filter((x) => x !== a).map((x) => file(x.file))), was = mark(a.words_fingerprint); if (all.length > 1) return `${a.id} has ${all.length} caption files beside it: ${all.map((x) => path.basename(x)).join(", ")}. Keep the one that goes up.`;
  if (!all.length) return was ? `The captions that ${a.id} said yes to are gone from the cuts folder.` : null; const now = fingerprint(all[0]);
  return !was ? `The yes in ${a.id} doesn't say which captions were read. Read ${path.basename(all[0])}, then write its fingerprint, ${now}, under words_fingerprint.` : was === now ? null : `The captions beside ${a.file} changed after ${a.id} said yes. Their fingerprint is now ${now}. They need a new yes.`;
}
/** The words of an approved piece: the file itself if it's words, or the captions kept beside the video under the same name. */
export function wordsOf(c, a) {
  const f = a.file && cutFile(c, a); if (!f) return null; const w = /\.(txt|md|srt|vtt)$/i.test(f) ? f : captionsBeside(f, c.approvals.filter((x) => x !== a).map((x) => file(x.file)))[0]; return w ? fs.readFileSync(w, "utf8") : null;
}
/** A fact has to be true on the day it goes up, not only on the day of the yes. Frames and post text need their label too. */
function wrongWords(c, a, post, part) {
  const t = wordsOf(c, a), day = post.posted || post.due; if (t === null) return part === "video" ? null : `${a.id} has no words to read. Save what it says as a text file in the cuts folder.`;
  const facts = checkedFacts(c), old = day && outOfDate(t, facts, day, part)[0]; if (old) return `${a.id} says "${old.line}", and ${old.f.id} was only checked for ${old.f.checked_on || "no day"} to ${old.f.good_until || "no day"}. It goes up on ${day}. Check the fact again.`;
  if (part === "video") return null; const r = readCut(t, facts, day || c.asOf || "", part), owed = part === "frames" ? Number(c.deals.find((d) => d.deal_id === post.deal_id)?.frames_each || 0) : 0; return r.label ? `${a.id}: ${r.label}` : r.frames < owed ? `${a.id} has words for ${r.frames} of ${owed} story frames.` : null;
}

/** The same question for every yes in the log, including one that no post has used yet. */
export function swappedFiles(c) {
  const bad = [], unseen = [];
  for (const a of c.approvals) if (saysYes(a)) { const no = wrongFile(c, a); if (no) (a.file && !cutFile(c, a) ? unseen : bad).push([a, no]); }
  return { bad, unseen };
}

/** Shapes that look like a private detail. It knows only these, so an empty answer isn't proof. */
export function privateIn(text) {
  const t = String(text ?? "").replace(/\d{4}-\d{2}-\d{2}/g, " ").replace(/https?:\/\/\S+/g, " ");
  if (/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/.test(t) || /(?:\d[ -]?){8,}/.test(t)) return "a bank, card or phone number";
  if (/\S@\S+\.\w/.test(t)) return "an email address";
  if (/\b\d{3}[-. )]+\d{4}\b/.test(t)) return "a phone number";
  if (/\b\d+[a-z]?\s+(?:[\p{L}'.]+\s+){1,3}(street|st|road|rd|avenue|ave|lane|ln|drive|dr|court|way|close|place|terrace|gardens|crescent|mews|boulevard|blvd|grove|highway)\b/iu.test(t) || /\b(?:flat|apt\.?|apartment|unit|suite)\s+#?\d+[a-z]?\b/i.test(t)) return "a street address";
  return /\b(home address|lives at|sort code|account number|routing number|passport|iban)\b/i.test(t) ? "a private detail" : null;
}
export const hide = (text) => (privateIn(text) ? "[Held back. It looks private. Read it in the sheet.]" : text);
