// The bar every draft has to clear. Each test names the sales method it comes from, and a test with no source is refused.
import { InputError } from "./files.mjs";
import { seal, tooOld } from "./yes.mjs";
export const STEPS = ["first", "follow-up", "invite", "message", "reply", "recap"];
const FACTS = ["metrics", "buyer", "decision", "paperwork", "pain", "champion"];
const limit = { first: 90, "follow-up": 90, message: 60, reply: 90 };
const wc = s => s.split(/\s+/).filter(Boolean).length;
/** The part a person reads, without the legal lines at the bottom. */
export const core = (text, sender = {}) => [sender.postal_address, sender.opt_out_line, sender.sales_line].filter(Boolean).reduce((t, x) => t.replace(x, ""), text).trim();

const one = s => String(s).replace(/\s+/g, " ").trim();
const fill = (text, v) => text.replace(/\{\{(\w+)\}\}/g, (w, k) => v[k] || w);
/** Lines a named person stood behind, with proof, that nobody has changed since. */
export const approvedLines = (bar, x = {}) => (bar.lines || []).filter(l => l.text && l.proof && (!x.team || x.team.includes(l.by)) && l.seal === seal(l) && (!x.now || !tooOld(l.approved_on, x.now, bar.lines_good_for_days)));
export const bridgeFor = (bar, kind, x = {}) => approvedLines(bar, x).find(l => l.for_signal && l.for_signal === kind)?.text || "";
/**
 * What's left of a message once every approved line, the greeting and the name are taken out. It should be nothing.
 * A list of bad words can't catch a new lie. This way round, a sentence nobody approved can't pass, whatever it says.
 */
export function notApproved(text, on, x) {
  const v = { signal: x.account?.signal, company: x.account?.name, insight: x.profile?.insight, ...x.values }, kind = x.account?.signal_kind;
  let t = one(text); const names = v.first_name ? v.first_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "[A-Z][\\w'-]+";
  t = t.replace(new RegExp(`^(Hi|Hello) ${names},\\s*`), "");
  for (const l of approvedLines(x.bar, x).filter(l => l.on.includes(on) && (!l.for_signal || l.for_signal === kind)).map(l => one(fill(l.text, v))).sort((a, b) => b.length - a.length)) {
    const at = t.indexOf(l); if (at < 0 || at > 0 && !/[\s\u0001]/.test(t[at - 1]) || !/^(\s|$)/.test(t.slice(at + l.length))) continue;
    t = `${t.slice(0, at)}\u0001${t.slice(at + l.length)}`;
  }
  t = t.trim(); const sign = v.sender_name || (/\u0001 ([A-Z][a-z]+)$/.exec(t) || [])[1]; if (sign && t.endsWith(sign)) t = t.slice(0, -sign.length);
  return t.split("\u0001").map(s => s.trim()).filter(Boolean);
}
export function subjectProblem(subject, x) { const left = notApproved(subject, "subject", x); return left.length ? [`Nobody has approved this subject: "${left.join(" ")}"`] : []; }

const CHECKS = {
  approved_lines: (t, x) => { const left = notApproved(t, x.on, x); return !left.length || `Nobody has approved this: "${left.join('" and "')}"`; },
  has_signal: (t, x) => x.account?.signal && t.includes(x.account.signal) || "The public reason for writing is missing",
  one_question: t => { const n = (t.match(/\?/g) || []).length; return n === 1 || `${n} questions, should be 1`; },
  has_insight: (t, x) => t.includes(x.profile.insight) || "Nothing in it teaches them anything from an approved note",
  easy_no: (t, x) => x.full.includes(x.opt_out_line) || "There's no easy way to say no",
  short: (t, x) => x.on === "invite" ? t.length <= 199 || `${t.length} characters, limit 199` : wc(t) <= limit[x.on] || `${wc(t)} words, limit ${limit[x.on]}`,
  no_meeting_ask: t => !/\b(meet|meeting|call|calendar|\d+ minutes of)\b/i.test(t) || "Asks for a meeting before they've shown interest",
  allowed_words: (t, x) => { const w = x.profile.do_not_say.find(w => t.toLowerCase().includes(w.toLowerCase())); return !w || `Says "${w}", which we can't back up`; },
  quotes_buyer: (t, x) => (x.call.their_words || []).some(q => t.includes(q)) || "None of the buyer's own words are in it",
  six_facts: (t, x) => { const known = FACTS.filter(f => x.call.facts?.[f]), gaps = FACTS.filter(f => !x.call.facts?.[f]); return known.length < 3 ? `Only ${known.length} of 6 buying facts are known` : gaps.every(g => t.includes(g)) || `Doesn't admit what we don't know: ${gaps.join(", ")}`; },
  both_sides: (t, x) => { const s = x.call.steps || []; return ["us", "them"].every(side => s.some(k => k.side === side)) && s.every(k => k.who && /^\d{4}-\d\d-\d\d$/.test(k.by || "")) || "Each side needs a step with a name and a date"; },
};

export function checkBar(bar) {
  const seen = new Set();
  for (const t of bar.tests) {
    if (!t.source || !/^https:\/\//.test(t.source) || !t.method) throw new InputError(`copy-bar.json: "${t.id}" has no source. A test nobody can look up is an opinion.`);
    if (!CHECKS[t.check]) throw new InputError(`copy-bar.json: "${t.id}" uses a check called "${t.check}", which doesn't exist.`);
    if (seen.has(t.id)) throw new InputError(`copy-bar.json: "${t.id}" is listed twice.`); seen.add(t.id);
    for (const o of t.on) if (!STEPS.includes(o)) throw new InputError(`copy-bar.json: "${t.id}" is for "${o}". Use ${STEPS.join(", ")}.`);
  }
  return bar;
}
export function grade(text, on, x) {
  const read = core(text, { postal_address: x.postal_address, opt_out_line: x.opt_out_line, sales_line: x.sales_line });
  return x.bar.tests.filter(t => t.on.includes(on)).map(t => { const r = CHECKS[t.check](read, { ...x, on, full: text }); return { id: t.id, asks: t.asks, method: t.method, source: t.source, pass: r === true || Boolean(r) && typeof r !== "string", why: typeof r === "string" ? r : "" }; });
}
export const misses = results => results.filter(r => !r.pass).map(r => `${r.id}: ${r.why || "missing"}`);
