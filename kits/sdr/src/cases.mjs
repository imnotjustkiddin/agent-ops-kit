// After the sale. Old emails and call notes become records you can look up: what happened, what we decided, why, and how it turned out.
import { InputError } from "./files.mjs";
const STOP = new Set("a an and are as at be by can do for from had has have he her his i if in is it its me my not of on or our she so that the their them then there they this to too us was we were what when will with you your could would again".split(" "));
const stem = w => w.replace(/(ing|ed|es|s)$/, m => w.length - m.length >= 3 ? "" : m);
const toks = s => (String(s).toLowerCase().match(/[a-z]+/g) || []).filter(w => !STOP.has(w)).map(stem);

/** A reader suggests records. This checks them. Every line must be found, word for word, in the source it names. */
export async function buildCases(ctx, account) {
  const entries = await ctx.history.list(account), byId = Object.fromEntries(entries.map(e => [e.id, e])), good = [], refused = [];
  for (const r of await ctx.history.read(entries)) {
    const src = (r.sources || []).map(id => byId[id]?.text).filter(Boolean).join("\n"), lost = ["situation", "decision", "reason", "outcome"].filter(k => r[k] && !src.includes(r[k]));
    if (lost.length) refused.push({ id: r.id, why: `The ${lost.join(" and ")} can't be found in the source` });
    else if (!r.decision) refused.push({ id: r.id, why: "No decision in it. Nothing to learn from" });
    else good.push({ ...r, account, worked: r.outcome ? r.worked : null });
  }
  ctx.state.cases[account] = good; ctx.save();
  return { entries: entries.length, cases: good, refused };
}

/** Rare words count for more, so "room" and "moved" beat "session". Under the floor it says there's no close case. */
export function closest(cases, situation, { floor = .15, top = 3 } = {}) {
  if (!cases.length) return { hits: [], note: "There are no past cases yet." };
  const docs = cases.map(c => new Set(toks(`${c.situation} ${c.thread}`))), n = docs.length, idf = w => Math.log(1 + n / (1 + docs.filter(d => d.has(w)).length));
  const q = new Set(toks(situation)), len = s => Math.sqrt([...s].reduce((a, w) => a + idf(w) ** 2, 0)) || 1;
  const hits = cases.map((c, i) => { const both = [...q].filter(w => docs[i].has(w)); return { ...c, score: both.length < 2 ? 0 : both.reduce((a, w) => a + idf(w) ** 2, 0) / (len(q) * len(docs[i])), shared: both }; }).filter(h => h.score >= floor).sort((a, b) => b.score - a.score).slice(0, top);
  return { hits, note: hits.length ? "" : "Nothing we've done before is close enough. A person decides this one fresh." };
}
export function suggest(cases, situation) {
  const { hits, note } = closest(cases, situation), good = hits.find(h => h.worked === true), bad = hits.find(h => h.worked === false);
  return { situation, hits, note, draft: good ? `Last time this was close (${good.at}), we decided to ${good.decision.replace(/^We (decided|agreed) to /, "")}. Reason: ${good.reason || "not written down"}. What happened: ${good.outcome}${bad ? `\nWatch out: on ${bad.at} we decided to ${bad.decision.replace(/^We (decided|agreed) to /, "")}, and "${bad.outcome}"` : ""}` : "", needs: "A person reads the old cases, decides, and writes the answer." };
}

/** Lookup or fine-tuning? The number is a cautious starting line, not a law. */
export function tuneOrLookup({ cases, reviewed_pairs = 0, lookup_misses = null, wants = "facts", may_use_data = false }) {
  const no = [];
  if (wants !== "style or format") no.push("You want facts and past decisions. Those change, and a lookup can show you its source");
  if (lookup_misses === null) no.push("You haven't measured where lookup fails, so there's nothing to improve on");
  if (reviewed_pairs < 500) no.push(`You have ${reviewed_pairs} reviewed examples. A cautious starting line is 500`);
  if (!may_use_data) no.push("Nobody has confirmed that you may train on this mail");
  return { cases, advice: no.length ? "Lookup is enough" : "Worth a small trial against lookup, on examples you held back", because: no };
}
