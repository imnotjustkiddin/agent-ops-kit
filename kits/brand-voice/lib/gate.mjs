// The check every draft goes through, whoever or whatever wrote it: claims and lists first, then what your edits taught.
import { checkDraft, sentences, parts } from "./voice.mjs";
import { broken, wording } from "./learn.mjs";
import { unproved, HARD_KINDS } from "./person.mjs";

export const header = (text) => Object.fromEntries(parts(text).top.map((l) => l.split(/:\s*/)).filter((x) => x.length === 2));
export const noHeader = (text) => { const { from, lines } = parts(text); return lines.slice(from).join("\n"); };
export const SPOKEN = "the owner spoke first";
const KINDS = ["routine", "nobody has said", SPOKEN, "bad news", "health", "safety", "money", "allergy", ...HARD_KINDS];
export function gate(text, voice, today, setting) {
  const problems = checkDraft(text, voice, today), page = voice.learned, h = header(text), where = (setting || h.setting || "").toLowerCase(), { top, from, lines } = parts(text);
  const stop = (line, what, fix) => problems.push({ level: "stop", line, what, fix });
  // The lines at the top are labels. Only four are allowed, and none can hold a sentence, so there's nowhere to hide one.
  const fits = { id: /^[\w-]+$/, setting: /^[\w-]+$/, page: /^(none|[\w-]{1,16})$/ };
  const label = (l) => { const m = /^(id|setting|page|kind): *(.*?) *$/.exec(l); return !!m && (m[1] === "kind" ? m[2].toLowerCase().split(" and ").every((k) => KINDS.includes(k) || voice.reserved.includes(k)) : fits[m[1]].test(m[2])); };
  const odd = top.findIndex((l) => l.trim() && !label(l)), fence = lines.findIndex((l) => /^\s*(```|~~~)/.test(l));
  if (odd >= 0) stop(odd + 2, `This doesn't belong between the --- lines at the top: "${top[odd].trim()}"`, "Only id, setting, page and kind go there. Move a subject line, or anything else that will be sent, below the second ---.");
  if (fence >= 0) stop(fence + 1, "I don't check what's between ``` marks.", "Take the marks out, so that the words are checked too.");
  if (!sentences(text).length) stop(1, "There are no words here to check.", "Put the draft below the lines at the top.");
  if (page && where) {
    const body = lines.map((l, i) => ({ l, i })).slice(from);
    for (const { l, i } of body) for (const r of broken(l, page.rules, where)) problems.push({ level: "stop", line: i + 1, what: `Your own edits say no: "${r.text}". ${r.said ? `${r.said} said so on ${r.since}.` : `Changed in ${r.sightings.join(" and ")}.`}`, fix: wording(r) });
    if (h.page && h.page !== page.stamp) problems.push({ level: "stop", line: 1, what: `This was drafted from page ${h.page}. The page is ${page.stamp} now.`, fix: "Draft it again, so that it's written from what you know today." });
  }
  lines.forEach((l, i) => {
    if (/\[\s*check\b/i.test(l) || /\[[A-Z][A-Z ,'-]{2,}\]/.test(l)) stop(i + 1, `There's still a gap to fill: "${l.trim()}"`, "Find out what goes there, or cut the sentence.");
    if (/https?:|www\./i.test(l) && i >= from) problems.push({ level: "ask", line: i + 1, text: l.trim(), hard: [], what: `There's a link here: "${l.trim()}"`, fix: "I can't open it. Check where it goes." });
  });
  const stops = problems.filter((p) => p.level === "stop"); // no need to ask about a sentence that has to change anyway
  problems.push(...unproved(sentences(text, true), voice, today).filter((u) => !stops.some((p) => p.line === u.line && p.what.includes(u.text))));
  return problems.sort((a, b) => a.line - b.line);
}
