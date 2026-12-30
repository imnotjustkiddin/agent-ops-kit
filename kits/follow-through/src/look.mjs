// Look before you build. The work may already be sent, drafted or on a list.
import { about, overlap, sentences, fresh, names, fileName, nameOf, gist, handsOver } from "./words.mjs";
import { findDate, day } from "./time.mjs";

// A plan isn't proof. "Send the plan by Friday 5 February" in our own follow-up doesn't mean that it was sent.
const FUTURE = /\b(I'll|I will|we'll|we will|going to|you said|you were going to|I have you down|by \w+day \d|we didn't pick a day|which I take to be)/i;
const A_FILE = /\b(plan|quote|photos?|certificate|brochure|contract|list|form|document|drawing|sheet|file|invoice|proposal|report|copy|menu|map|layout|deck|slides|video|picture|spec|schedule|price|proof|recipe|policy|agreement|letter)s?\b/i;
const HERE = /\b(attached|here(?:'s| is| are)|enclosed)\b/i, NOT_DONE = /\b(not|no|never|haven't|hasn't|didn't|isn't|aren't|wasn't|can't|couldn't|won't|yet|still|but|tried|trying|almost|nearly|if|when|should|would|could|might|waiting|pending|chance|sorry)\b|n't\b/i;
const DONE = { send: "sent", get: "got", find: "found", bring: "brought", write: "wrote", put: "put", set: "set", pay: "paid", make: "made", buy: "bought", tell: "told", speak: "spoke", ring: "rang", hold: "held" };

/** Does a file's own name say that it's this thing? "yes" if it says nothing else, "no" if it shares no word, "unsure" for anything between, such as an old plan. The name of the company it went to may stand in front. */
export const fileFits = (what, file, company = "") => fileName(what, file, company).replace("whole", "yes");
/** "I called the florist" for a promise to call the florist, or "the ramp fits" for a promise to check it. Anything looser is a question for you. A promise to print the menu needs "printed". */
export function finished(what, s, company = "") {
  if (NOT_DONE.test(s) || s.endsWith("?")) return false;
  const verb = what.split(" ")[0].toLowerCase(), past = DONE[verb] || (/e$/.test(verb) ? `${verb}d` : /[^aeiou]y$/.test(verb) ? verb.replace(/y$/, "ied") : `${verb}(?:${verb.at(-1)})?ed`);
  const did = new RegExp(`\\b(?:I|we)(?:'ve| have)?(?: just| already| now)? ${past}\\b`, "i"), is = /^(the [\w ]+?) (?:fits|works|clears|measures|opens|matches|holds)[.!]?$/i.exec(s);
  return names(what, did.test(s) ? s.replace(did, "") : is && /^(check|measure|confirm|find)$/.test(verb) ? is[1] : "?", { known: company }) === "yes";
}

/**
 * Has this promise been kept in the mail we sent?
 * kept     the message says so in plain words, and if it's a file, the right file really is on it
 * ask      it's about this promise and it isn't proof. You decide, with the reason
 * null     no sign of it
 */
export function sentAlready(p, sent, company = "") {
  let gap = null; const what = nameOf(p);
  for (const m of sent.filter(m => m.to.includes(p.with))) {
    const body = fresh(m.text).replace(/\u2019/g, "'"), named = m.attachments.find(a => fileFits(what, a, company) === "yes"), file = handsOver(what) && (A_FILE.test(what) || !!named), said = sentences(body).filter(s => !FUTURE.test(s) && !(findDate(s, day(m.at))?.date > day(m.at))), hit = said.find(s => about(what, s)) || (file && m.attachments.some(a => fileFits(what, a, company) === "yes") ? said.find(s => HERE.test(s)) : null);
    if (!hit) { if (named && !NOT_DONE.test(body) && !gap) gap = { state: "ask", id: m.id, at: m.at, words: sentences(body).find(s => !/^(?:hi|hello|dear|hey)\b/i.test(s)) || m.subject, title: "Is this one done?", why: `The mail has ${named} on it, and doesn't say what it is.` }; continue; }
    const base = { id: m.id, at: m.at, words: hit }, ask = (title, why) => { gap = { state: "ask", ...base, title, why }; };
    if (!file) { if (finished(what, hit, company) && !WRONG.test(m.text)) return { state: "kept", ...base }; if (!hit.endsWith("?")) ask("Is this one done?", "It's about this promise, and I can't tell that it's finished."); continue; }
    const fits = m.attachments.map(a => [fileFits(what, a, company), a]), right = fits.find(f => f[0] === "yes");
    if (right && !NOT_DONE.test(hit) && !hit.endsWith("?") && (!settles(what, hit, right[1], company) || WRONG.test(fresh(m.text)))) { ask("Is that the finished one?", `The file is called ${right[1]}. Between that and your words, I can't tell that it's the same thing.`); continue; }
    if (right && !NOT_DONE.test(hit) && !hit.endsWith("?")) return { state: "kept", ...base, file: right[1] };
    if (hit.endsWith("?")) continue;
    if (right) { ask("Is this one done?", `The right file is on it, and there's a doubt in your words.`); continue; }
    if (!m.attachments.length && !NOT_DONE.test(hit) && (/:$/.test(hit) || /:\s+\S/.test(hit) || !HERE.test(hit))) { if (overlap(what, hit) > 0.5) ask("Is this one done?", "It's about this promise, and there's no file on the mail. It may have gone another way, or be in the words."); continue; }
    if (!m.attachments.length && HERE.test(hit) && !NOT_DONE.test(hit)) { if (/https?:\/\//.test(m.text)) ask("Does that link open for them?", "There's a link and no file. I can't open links."); else gap = { state: "no file", ...base }; }
    else if (m.attachments.length && !NOT_DONE.test(hit)) ask("Is that the right file?", `The file on it is called ${m.attachments.join(", ")}, and that doesn't match what you promised.`);
  }
  return gap;
}
/** The words have to give the thing its name. If they say less, or only "here you go", the file has to have the whole name. "Here's the varnish chart" never settles the paint chart. */
export function settles(what, s, file, company = "") { const n = names(what, s, { known: company }); return n === "yes" || (/^(?:part|none)$/.test(n) && fileName(what, file) === "whole"); }
const WRONG = /\b(?:wrong|ignore|blank|template|example|sample|draft|last year|out of date|instead|voicemail)\b/i;
/** The right file, in a mail to somebody else. It proves nothing, and you'd want to know. */
export function sentElsewhere(p, sent, company = "") {
  const m = p.with && A_FILE.test(gist(p)) && sent.find(m => !m.to.includes(p.with) && m.attachments.some(a => fileFits(nameOf(p), a) === "yes") && sentences(fresh(m.text)).some(s => HERE.test(s) && about(gist(p), s)));
  return m ? { state: "ask", id: m.id, at: m.at, words: m.subject, title: "It went to somebody else.", why: `went to ${m.to.join(", ")}, not to the person you promised.` } : null;
}
export const taskFor = (p, tasks) => tasks.filter(t => t.state !== "done" && overlap(gist(p), t.title) >= 0.6).sort((a, b) => overlap(gist(p), b.title) - overlap(gist(p), a.title))[0] || null;
/** A draft counts only if there's a draft. A task that says "draft ready" is somebody's hope. */
export const draftFor = (email, since, drafts) => drafts.find(d => d.to.includes(email) && d.at >= since && d.text.trim().length > 40) || null;
export const saysDraftReady = t => /draft (is )?ready/i.test(`${t.title} ${t.note || ""}`);
