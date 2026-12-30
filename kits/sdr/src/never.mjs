// Who does a no cover? The person who wrote it, for sure. When it names somebody else, or the whole company, the owner says who, and nothing more goes to that company until they have.
import { InputError } from "./files.mjs";
import { day } from "./clock.mjs";
import { BOUNCED, normal, offLimits, sameName, workDomain } from "./suppress.mjs";
import { person } from "./yes.mjs";
import { addRow as add } from "./keep.mjs";

/** Everything we know about somebody on our list: name, address, company and where the company lives on the web. */
export const whoOf = (ctx, c) => ({ email: c.email, name: c.name, places: [c.company, ctx.state.accounts[c.account_id]?.domain].filter(Boolean) });
export const offWho = (ctx, who) => offLimits(ctx.suppression(), who);
/** The check, for a contact. The gate asks it again at the moment anything goes out. */
export const off = (ctx, c) => offWho(ctx, whoOf(ctx, c));
export function sayOff(r) {
  if (r.how === "no") return `Do not contact: ${r.row.reason}`;
  if (r.about === "company") return `Somebody there said no, or may have, on ${r.row.added_on}: ${r.row.reason} Who does it cover? Nothing goes to this company until the owner says`;
  if (r.about === "person") return `They may have said no on ${r.row.added_on}: ${r.row.reason} A person reads it first`;
  return `This could be somebody who said no: ${r.row.name || r.row.value}, on ${r.row.added_on}. Is it the same person? Nothing goes until the owner says`;
}
const cellFor = (ctx, c) => [c.company, ctx.state.accounts[c.account_id]?.domain || workDomain(c.email)].filter(Boolean).join(" | ");
/** The company this address belongs to, when it's one of ours. */
const accountAt = (ctx, email, name = "") => Object.values(ctx.state.accounts).find(a => a.domain && workDomain(email) && (workDomain(email) === normal(a.domain) || workDomain(email).endsWith(`.${normal(a.domain)}`)) || name && sameName(a.name, name));
const cellAt = a => a ? [a.name, a.domain].filter(Boolean).join(" | ") : "";

export function addNo(ctx, email, reason, on, { name = "", company = "" } = {}) {
  if (!email) return; const v = normal(email), dead = reason === BOUNCED;
  if (ctx.suppression().some(r => r.type === "email" && normal(r.value) === v && (dead || r.reason !== BOUNCED && (r.name || !name)))) return;
  add(ctx, { type: "email", value: v, ...(dead ? {} : { name, company }), reason, added_on: day(on || ctx.now) });
}

// ---------- does it cover more than the sender? ----------
const US = /\b(we|us|our|ours|we're|we'd|we'll|we've)\b/i;
const OTHERS = /\b(company|firm|business|organi[sz]ation|team|teams|staff|office|building|department|division|group|whole|entire|everyone|everybody|anyone|anybody|nobody|none|all of|colleagues?|co-?workers?|boss|manager|assistant|he|she|him|her|hers|his|they|them|their|theirs|others?|people|folks)\b/i;
const CAPITAL_OK = new Set("i i'm i'd i'll i've monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december stop unsubscribe no not please thanks thank regards ok yes re linkedin".split(" "));
/** Names, addresses and words for other people. It can only add a question for the owner. It never takes one away. */
export function namesOthers(ctx, text, mine = "", us = true) {
  const t = String(text || "").replace(/\u2019/g, "'"), ours = new Set(`${mine} ${ctx.campaign.sender.company} ${ctx.campaign.sender.owner} ${ctx.team.reps.map(r => r.name).join(" ")}`.toLowerCase().split(/[^\p{L}']+/u));
  if (us && US.test(t) || OTHERS.test(t) || /\S+@\S+/.test(t)) return true;
  return t.split(/[.!?\n]+/).some(s => (s.trim().match(/[\p{L}'-]+/gu) || []).slice(1).some(w => /^\p{Lu}\p{Ll}/u.test(w) && !CAPITAL_OK.has(w.toLowerCase()) && !ours.has(w.toLowerCase())));
}
/** Our companies whose name, or whose person's name, is in the words. */
const named = (ctx, text) => { const t = ` ${String(text || "").toLowerCase()} `, has = s => s && s.length > 3 && t.includes(s.toLowerCase()); return Object.values(ctx.state.accounts).filter(a => has(a.name) || Object.values(ctx.state.contacts).some(c => c.company === a.name && has(c.name))); };
const quote = s => { const t = String(s || "").replace(/\s+/g, " ").trim(); return `"${t.length > 160 ? `${t.slice(0, 160)}...` : t}"`; };

export const openAsks = ctx => { const rows = ctx.state.asks; return rows.filter((r, i) => r.type === "ask" && !rows.some((s, j) => j > i && s.type === "settled" && normal(s.value) === normal(r.value) && s.name === r.name)); };
/** Kept in its own file, so it still holds after a reset and in the next campaign. The name is the message it's about. */
function ask(ctx, { id, value, company, reason, on }) {
  const same = r => normal(r.value) === normal(value) && r.name === id, last = ctx.state.asks.filter(same).at(-1);
  if (value && (!last || last.type === "settled" && /^Read again/.test(last.reason))) add(ctx, { type: "ask", value: normal(value), name: id, company, reason, added_on: day(on || ctx.now) });
}
/** Somebody has read that message again, so its question is closed. */
export function unask(ctx, id, by, only = () => true) { for (const r of openAsks(ctx).filter(r => r.name === id && only(r))) add(ctx, { type: "settled", value: r.value, name: r.name, company: r.company, reason: by }); }
/** What the owner still has to say about companies where somebody said no. */
export const questions = ctx => openAsks(ctx).filter(r => !r.value.includes("@")).map(r => ({ id: r.name, value: r.value, company: r.company.split(" | ")[0] || r.value, words: r.reason, on: r.added_on }));

/**
 * One no, from anywhere: a reply, another address, a form, a phone call, a spam report.
 * m: { id, from, name, company, text, on, why, ids, placed, reading, unread }. ids are the contacts this is. placed is false when we don't know who wrote.
 */
export function takeNo(ctx, m) {
  const cs = (m.ids || []).map(id => ctx.state.contacts[id]).filter(Boolean), one = cs[0], acc = one ? ctx.state.accounts[one.account_id] : accountAt(ctx, m.from, m.company), at = one ? cellFor(ctx, one) : cellAt(acc) || m.company || "";
  addNo(ctx, m.from, m.why, m.on, { name: one?.name || m.name || "", company: at });
  for (const c of cs) addNo(ctx, c.email, normal(c.email) === normal(m.from) ? m.why : `${m.why}, from ${normal(m.from)}`, m.on, { name: c.name, company: cellFor(ctx, c) });
  scope(ctx, { ...m, no: true });
}
/** Asks the owner who a message covers, when it's about more than the person who wrote it, or when the kit can't tell. */
export function scope(ctx, m) {
  const cs = (m.ids || []).map(id => ctx.state.contacts[id]).filter(Boolean), one = cs[0], covers = m.reading?.covers || "", spam = m.kind === "complaint";
  const more = covers && covers !== "me" || m.no && !spam && (namesOthers(ctx, m.text, `${one?.name || m.name || ""}`) || m.unread) || !m.no && namesOthers(ctx, m.text, one?.name, false) || m.no && !one && !spam && String(m.name || "").trim().split(/\s+/).length < 2;
  if (!more) return false;
  const home = one ? ctx.state.accounts[one.account_id] : accountAt(ctx, m.from, m.company), all = [...new Set([home, ...named(ctx, `${m.text} ${covers}`)].filter(Boolean))];
  for (const a of all) ask(ctx, { id: m.id, value: a.domain || a.name, company: cellAt(a), reason: quote(m.text), on: m.on });
  if (!all.length && (workDomain(m.from) || m.company) && (covers && covers !== "me" || namesOthers(ctx, m.text, m.name))) ask(ctx, { id: m.id, value: workDomain(m.from) || m.company, company: m.company || "", reason: quote(m.text), on: m.on });
  return true;
}
/** It might be a no, and nobody has said. They get nothing more until somebody has, this campaign or the next. */
export function maybeNo(ctx, m) {
  const cs = (m.ids || []).map(id => ctx.state.contacts[id]).filter(Boolean);
  for (const [email, c] of [[m.from, cs[0]], ...cs.map(c => [c.email, c])]) ask(ctx, { id: m.id, value: normal(email), company: c ? cellFor(ctx, c) : cellAt(accountAt(ctx, email)), reason: quote(m.text), on: m.on });
}

// ---------- the owner answers ----------
const owner = (ctx, by, doing) => { const n = person(ctx, by, doing); if (n !== ctx.campaign.sender.owner) throw new InputError(`${ctx.campaign.sender.owner} decides this, because it's about who we may write to. You said ${n}.`); return n; };
/** who: "only them", "everyone", or names with commas between. */
export function covers(ctx, { what, who, by }) {
  const n = owner(ctx, by, "is deciding who a no covers"), w = normal(what), open = questions(ctx).filter(q => normal(q.id) === w || normal(q.value) === w || normal(q.company) === w);
  if (!open.length) throw new InputError(`Nobody is waiting to hear about "${what || ""}". ${questions(ctx).length ? `Waiting: ${questions(ctx).map(q => `${q.id}, ${q.company}`).join("; ")}.` : "There are no open questions."}`);
  const say = String(who || "").trim(); if (!say) throw new InputError('Say who it covers: --who "only them", --who "everyone", or the names, such as --who "Nora Webb, Paul Drayton".');
  for (const q of open) {
    const r = openAsks(ctx).find(r => r.name === q.id && normal(r.value) === normal(q.value)), why = `${n} decided this from ${q.id}: ${q.words}`;
    if (/^(everyone|everybody|all|the (whole )?company)$/i.test(say)) add(ctx, { type: /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(r.value) ? "domain" : "company", value: r.value, company: r.company, reason: why });
    else if (!/^only (them|him|her|the sender)$/i.test(say)) for (const name of say.split(",").map(s => s.trim()).filter(Boolean)) { if (!/^[\p{L}][\p{L}'\u2019. -]*$/u.test(name)) throw new InputError(`"${name}" doesn't look like a name.`); add(ctx, { type: "person", value: name, company: r.company || r.value, reason: why }); }
    add(ctx, { type: "settled", value: r.value, name: r.name, company: r.company, reason: `${n} said: ${say}` });
  }
  ctx.save(); return { by: n, who: say, companies: [...new Set(open.map(q => q.company))] };
}
/** Same name, different person. Only the owner can say so, and never for an address or a company that's on the list itself. */
export function notSame(ctx, { id, by, why }) {
  const n = owner(ctx, by, "is saying they're different people"), c = ctx.state.contacts[id]; if (!c) throw new InputError(`There is no contact called ${id}.`);
  if (!String(why || "").trim()) throw new InputError('Say how you know: --why "I asked the front desk, and there are two of them".');
  const r = off(ctx, c); if (!r || r.about === "company" || r.about === "person") throw new InputError(r ? `${c.name} is waiting on a different question. ${sayOff(r)}.` : `${c.name} isn't held for a name.`);
  if (r.how === "no" && (["domain", "company"].includes(r.row.type) || normal(r.row.value) === normal(c.email))) throw new InputError(`${c.name}'s own ${normal(r.row.value) === normal(c.email) ? "address" : "company"} is on the list, so this can't lift it.`);
  add(ctx, { type: "cleared", value: c.name, company: cellFor(ctx, c), reason: `${n} says this isn't ${r.row.name || r.row.value}: ${why.trim()}` });
  ctx.save(); return { by: n, name: c.name };
}
