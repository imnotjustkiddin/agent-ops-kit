// What a person's edits teach the desk. The person never fills in a form. The change itself is the lesson.
import { words } from "./articles.mjs";
import { numbers } from "./check.mjs";

const tidy = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const split = (text) => tidy(text.replace(/\n+/g, "\n").split("\n").map((l) => l.trim()).join(" \u0000 ")).split(/\s*\u0000\s*|(?<=[.!?])\s+/).filter(Boolean);
const BLANK = /\[[A-Z][^\]]*\]/;
// "[YOUR NAME]" and "[DATE]" are there to be filled in, so filling one isn't an edit.
// A name is short and has no full stop, or "[YOUR NAME]" would match any sentence at all.
const matches = (d, s) => d === "[YOUR NAME]" ? s.split(" ").length <= 4 && !/[.!?]$/.test(s) : d.toLowerCase() === s.toLowerCase() || (BLANK.test(d) && new RegExp(`^${d.split(/\[[A-Z][^\]]*\]/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+?")}$`, "i").test(s));

/** Line up two versions sentence by sentence. Returns the verdict and each change. */
export function compare(draft, sent) {
  const a = split(draft), b = split(sent), L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = matches(a[i], b[j]) ? 1 + L[i + 1][j + 1] : Math.max(L[i + 1][j], L[i][j + 1]);
  const changes = []; let i = 0, j = 0, from = [], to = [];
  const push = () => { if (from.length || to.length) changes.push({ from: from.join(" "), to: to.join(" ") }); from = []; to = []; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && matches(a[i], b[j])) { push(); i++; j++; }
    else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) from.push(a[i++]);
    else to.push(b[j++]);
  }
  push();
  // Fewer than half the sentences kept means they started again. That's one big edit, not a lesson about wording.
  return { verdict: changes.length ? "edited" : "same", changes, rewritten: L[0][0] < a.length / 2 };
}

const PROMISE = /\b(refund|free|guarantee|promise|credit|discount|replace)\w*\b/i;
/** Not every edit is about wording. A new number means the article is wrong. A new promise was one person's call. */
export function sortChange({ from, to }) {
  if (numbers(from).join() !== numbers(to).join()) return "fact";
  if (PROMISE.test(to) && !PROMISE.test(from)) return "promise";
  return "wording";
}

const alike = (x, y) => { if (!x && !y) return 1; const a = new Set(words(x)), b = new Set(words(y)); if (!a.size || !b.size) return 0; return [...a].filter((w) => b.has(w)).length / Math.max(a.size, b.size); };
export const sameChange = (a, b) => a.from.toLowerCase() === b.from.toLowerCase() && alike(a.to, b.to) >= 0.6;

/**
 * Write one change down. Once goes on the watch list. The same change in a second conversation becomes
 * a proposed rule. A person turns it on. book is {watch, rules}. Returns what happened, in words.
 */
export function learn(book, { lane, thread, at, who, change, reserved, fromArticle = false }) {
  const number = sortChange(change), type = fromArticle ? "fact" : number, seen = { thread, at, who };
  if (type === "fact" && number !== "fact") return { type, say: "The article's own words were changed, so its owner takes a look. No wording rule." };
  if (type === "fact") return { type, say: "The number changed, so the article needs a look. No wording rule." };
  if (type === "promise") return { type, say: "A promise for one customer. It stays with that customer." };
  if (reserved) return { type: "fixed", say: "These are fixed words. A person changes them in reply-drafts, never the desk." };
  if (book.rules.some((r) => r.lane === lane && sameChange(r, change))) return { type, say: "There's already a rule for this." };
  const w = book.watch.find((x) => x.lane === lane && sameChange(x, change));
  if (!w) { book.watch.push({ lane, ...change, seen: [seen] }); return { type, say: "Seen once. On the watch list." }; }
  if (w.seen.some((s) => s.thread === thread)) return { type, say: "Same conversation, so it still counts once." };
  book.watch.splice(book.watch.indexOf(w), 1);
  const rule = { id: `rule-${book.rules.length + 1}`, lane, from: change.from, to: change.to, seen: [...w.seen, seen], state: "proposed" };
  book.rules.push(rule);
  return { type, rule, say: `Seen twice. Proposed as ${rule.id}.` };
}

/** Rules a person has turned on change the draft before the check reads it, so a bad rule is caught like a bad draft. */
export function applyRules(draft, rules, lane) {
  const used = [];
  for (const r of rules.filter((x) => x.state === "on" && x.lane === lane)) {
    const next = r.from ? draft.replace(r.from, () => r.to) : draft.replace("[YOUR NAME]", () => `${r.to}\n\n[YOUR NAME]`);
    if (next !== draft) { used.push(r.id); draft = next.replace(/\n{3,}/g, "\n\n"); }
  }
  return { draft, used };
}
