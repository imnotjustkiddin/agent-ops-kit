// Questions no article could answer. One is a question. Two about the same thing is a missing article.
import { words, find } from "./articles.mjs";

// Words nearly every message here has. Sharing "kettle" doesn't make two questions the same.
const COMMON = new Set(words("kettle classic travel order buy sell separately"));
const key = (q) => [...new Set(words(q))].filter((w) => !COMMON.has(w));

export function addGap(gaps, { thread, message, question, about = question, at }) {
  if (gaps.some((g) => g.asked.some((a) => a.message === message && a.question === question))) return null;
  const k = key(about);   // the whole message, because "Can I buy just the lid?" says little on its own
  const g = gaps.find((x) => x.asked.some((a) => key(a.about).filter((w) => k.includes(w)).length >= 2)) || (gaps.push({ id: `gap-${gaps.length + 1}`, asked: [] }), gaps.at(-1));
  g.asked.push({ thread, message, question, about, at, reply: "" });
  return g;
}
/** What the person told the customer is the best first draft of the missing article. */
export const addReply = (gaps, thread, reply) => { for (const g of gaps) for (const a of g.asked) if (a.thread === thread && !a.reply) a.reply = reply; };

export function gapState(g, sections) {
  if (g.asked.some((a) => find(a.question, sections))) return "written";
  return new Set(g.asked.map((a) => a.thread)).size >= 2 ? "write it" : "asked once";
}
