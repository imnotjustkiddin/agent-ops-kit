// Learns how each rep writes from two things: mail they sent, and what they changed in a draft.
import { InputError } from "./files.mjs";
export const TAGS = ["wording", "length", "fact", "promise", "timing", "judgment"];
const toks = s => String(s).trim().split(/\s+/).filter(Boolean);

// The longest run of words the two texts share, in order. Everything else is a change.
function align(a, b) {
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const changes = []; let i = 0, j = 0, out = [], add = [], gap = [];
  const open = () => out.length || add.length, flush = () => { if (open()) changes.push({ from: out.join(" "), to: add.join(" ") }); out = []; add = []; gap = []; };
  // One or two shared words in the middle of a change belong to it. "Thanks for getting back to me" and "Good to hear from you" share only "to".
  const bridge = () => { out.push(...gap); add.push(...gap); gap = []; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { if (open()) { gap.push(a[i]); if (gap.length > 2) flush(); } i++; j++; continue; }
    bridge();
    if (j >= b.length || i < a.length && L[i + 1][j] >= L[i][j + 1]) out.push(a[i++]);
    else add.push(b[j++]);
  }
  flush();
  return { same: L[0][0], changes };
}

/** How much survived, and what to call it. "same" here still allows a comma. The ladder doesn't: it wants every word. */
export function compare(draft, sent) {
  if (!sent) return { share: 0, kind: "not sent", exact: false, changes: [] };
  const a = toks(draft), b = toks(sent), { same, changes } = align(a, b), share = 2 * same / (a.length + b.length || 1);
  return { share, kind: share >= .95 ? "as is" : share >= .7 ? "light edit" : "rewrite", exact: a.join(" ") === b.join(" "), changes };
}

/** Two separate sightings make a rule. A rule somebody states counts at once. A newer rule replaces an older one. */
export function learnRules(edits) {
  const seen = {}, rules = {};
  for (const e of edits) {
    for (const t of e.tags || []) if (!TAGS.includes(t)) throw new InputError(`Edit ${e.id}: "${t}" isn't a reason I know. Use ${TAGS.join(", ")}.`);
    const put = (from, to, why) => { rules[`${e.rep}|${from}`] = { rep: e.rep, from, to, why, at: e.at }; };
    if (e.rule) { put(e.rule.from, e.rule.to, `a rule they stated on ${e.at.slice(0, 10)}`); continue; }
    const d = compare(e.draft, e.sent);
    if (d.kind === "rewrite" || d.kind === "not sent" || (e.tags || []).some(t => ["fact", "promise", "judgment"].includes(t))) continue; // Those teach what to say, not how to say it.
    for (const c of d.changes) {
      if (!c.from || !c.to || toks(c.from).length < 2) continue; // One swapped word is too thin to be a habit.
      const k = `${e.rep}|${c.from}|${c.to}`; (seen[k] ||= new Set()).add(e.id);
      if (seen[k].size >= 2) put(c.from, c.to, `${seen[k].size} edits said the same`);
    }
  }
  const watch = Object.entries(seen).filter(([k, s]) => s.size === 1 && !rules[k.split("|").slice(0, 2).join("|")]).map(([k]) => { const [rep, from, to] = k.split("|"); return { rep, from, to }; });
  return { rules: Object.values(rules), watch };
}
export function applyVoice(text, rep, rules) {
  const used = [];
  for (const r of rules.filter(r => r.rep === rep)) {
    const at = new RegExp(`(^|\\s)${r.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "g");
    if (at.test(text)) { text = text.replace(at, (_, s) => s + r.to); used.push(r); }
  }
  return { text, used };
}

/** What their own mail has in common. Counted, so you can check it. */
export function profileVoice(sent, rep) {
  const mine = sent.filter(m => m.rep === rep); if (!mine.length) return null;
  const top = xs => { const n = {}; for (const x of xs) n[x] = (n[x] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const L = mine.map(m => m.text.split("\n").filter(Boolean)), body = L.map(l => l.slice(1, -1).join(" "));
  const lens = body.flatMap(b => b.split(/[.?!]\s/).filter(Boolean).map(s => toks(s).length)).sort((a, b) => a - b);
  return { rep, messages: mine.length, opens: top(L.map(l => l[0].split(/\s/)[0])), closes: top(L.map(l => /^(Best|Thanks|Cheers),?$/.test(l.at(-2)) ? l.at(-2) : "name only")), words_in_a_sentence: lens[lens.length >> 1], enough: mine.length >= 10 };
}

/** Answer once. A known question gets the approved answer back, word for word. An unknown one goes to a person. */
export function known(question, faq) {
  const w = new Set(String(question).toLowerCase().match(/[a-z]+/g) || []);
  const hits = faq.map(a => ({ a, n: a.keys.filter(k => w.has(k)).length })).filter(x => x.n >= 2).sort((x, y) => y.n - x.n);
  return hits.length && hits[0].n !== hits[1]?.n ? hits[0].a : null;
}
