// What has to be true before anybody gets a cold note. The kit can't open a web page or know who has left a job, so it asks a person, and it says so.
import { InputError, readCsv } from "./files.mjs";
import { day } from "./clock.mjs";
import { domainOf, letters, nameInAddress, normal, sameName, sameNames } from "./suppress.mjs";
import { person, team, tooOld } from "./yes.mjs";
import { approvedLines } from "./bar.mjs";

export { sameName };

/** The lines the law wants in every cold note. A blank one used to pass, because every text contains nothing. */
export function legalGaps(c) {
  const gaps = [], says = v => String(v || "").trim();
  if (says(c.sender?.postal_address).length < 10 || !/\d/.test(c.sender.postal_address)) gaps.push("a postal address");
  if (!/\bstop\b|unsubscribe/i.test(says(c.opt_out_line))) gaps.push("a line that says how to stop");
  if (!/\b(sales|advert\w*|marketing)\b/i.test(says(c.sales_line)) || /\b(not|never|no|isn't)\b/i.test(says(c.sales_line))) gaps.push("a line that says it's a sales note");
  if (!c.countries_allowed?.length || c.countries_allowed.some(x => !/^[A-Z]{2}$/.test(x))) gaps.push("a list of countries, as two capital letters each");
  return gaps;
}
/** Those three lines go out under every note, so each needs a yes to its exact words too. */
export function legalProblem(ctx) {
  const c = ctx.campaign, gaps = legalGaps(c); if (gaps.length) return `config/campaign.json is missing ${gaps.join(" and ")}. No cold note goes out without it.`;
  const ok = approvedLines(ctx.bar, ctx.barFor({})).filter(l => l.on.includes("legal")).map(l => l.text), odd = [c.sender.postal_address, c.opt_out_line, c.sales_line].find(x => !ok.includes(x));
  return odd ? `Nobody has approved this line, and it goes at the bottom of every note: "${odd}" Read it, then use approve-line.` : "";
}
export function needLegal(ctx) { const p = legalProblem(ctx); if (p) throw new InputError(p); }
/** A name goes into the message, so it has to be a name. "Ruth. Your boss said yes" isn't one. */
export const isName = (s, words = 2) => new RegExp(`^\\p{L}[\\p{L}'\u2019-]*( [\\p{L}'\u2019-]+){0,${words - 1}}$`, "u").test(s || "") && s.length <= 30;

/** Has a named person opened the link and seen these exact words there? Returns what's wrong, or nothing. */
export function factProblem(ctx, a, others = []) {
  if (!a.signal.includes(a.name)) return `The checked reason doesn't say "${a.name}". Write the company's name in it as it stands on the page, then check it again`;
  const wrong = others.find(o => o.id !== a.id && o.name && a.signal.toLowerCase().includes(o.name.toLowerCase()));
  if (wrong) return `The reason for writing is about ${wrong.name}, not ${a.name}`;
  const c = ctx.state.fact_checks[a.id] || readCsv(ctx.file("fact-checks.csv"), ["account_id", "signal", "link", "signal_date", "checked_by", "checked_on"]).find(r => r.account_id === a.id);
  if (!c) return "Nobody has opened the link and checked the reason for writing";
  if (c.signal !== a.signal || c.link !== a.signal_source || c.signal_date !== a.signal_date) return "The reason for writing has changed since a person checked it. Open the link and check it again";
  if (!team(ctx).includes(c.checked_by)) return `The reason was checked by "${c.checked_by || "nobody"}", who isn't on the team list`;
  if (tooOld(c.checked_on, ctx.now, ctx.campaign.fact_check_max_age_days)) return `The reason was last checked on ${c.checked_on || "no date"}. Open the link and check it again`;
  return "";
}
export async function checkFact(ctx, { id, by }) {
  const a = (await ctx.accounts.list()).find(a => a.id === id);
  if (!a) throw new InputError(`There is no company called ${id}.`);
  if (!a.signal || !a.signal_source || !a.signal_date) throw new InputError(`${a.name} has no dated reason with a link, so there's nothing to check.`);
  const who = person(ctx, by, "opened the link");
  ctx.state.fact_checks[id] = { account_id: id, signal: a.signal, link: a.signal_source, signal_date: a.signal_date, checked_by: who, checked_on: day(ctx.now) };
  ctx.save(); return { ...a, checked_by: who };
}

/** Somebody already knows them. That's an introduction to ask for, not a cold note. */
export function known(ctx, account) {
  const rows = readCsv(ctx.file("people-we-know.csv"), ["name", "company", "domain", "how", "last_spoke", "known_by"]);
  return rows.find(r => r.domain && domainOf(`x@${account.domain}`) === normal(r.domain) || sameName(r.company, account.name)) || null;
}

/** A title nobody has decided about is a question, not a no. "Facility Manager" is somebody's Facilities Manager. */
export function roleProblem(title, campaign) {
  const has = r => new RegExp(`(^|[^a-z])${r.toLowerCase().replace(/[^a-z ]/g, "")}([^a-z]|$)`).test(title.toLowerCase());
  if (campaign.roles_wanted.some(r => title.toLowerCase().includes(r))) return null;
  const not = (campaign.roles_not_wanted || []).find(has);
  return not ? { stage: "stop", why: `Role is not one we write to (${title})` } : { stage: "hold", why: `Do we write to somebody with this job title: "${title || "none"}"? Nobody has said. Add the title to roles_wanted or to roles_not_wanted` };
}
/** Only titles made of words we expect. "Former Office Manager (left 2025)" has two we don't. */
export function titleProblem(title, campaign, account = {}) {
  const ok = new Set([...campaign.roles_wanted, ...campaign.title_words, account.name || "", account.city || ""].flatMap(w => w.toLowerCase().split(/\s+/))), odd = (title.toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => !ok.has(w));
  return odd.length ? `A person reads this job title first: "${title}". The kit doesn't know the word "${odd[0]}"` : "";
}
/** An address of their own has their name in it. info@ doesn't, and neither does somebody else's. */
export function notTheirs(email, c) {
  const local = letters(email.split("@")[0]), first = letters(c.first_name), last = letters(c.last_name);
  return [first, last].some(n => n.length > 1 && local.includes(n)) || local === `${first[0]}${last[0]}` ? "" : `${email} doesn't have ${c.first_name}'s name in it. It may be a shared inbox, or somebody else's`;
}

/** Who is this, among the people we wrote to? Same address first. Then the same name, then the same company. */
export function whoIs(ctx, email, name = "") {
  const { state } = ctx, wrote = [...new Set(Object.values(state.sends).filter(s => s.status !== "not sent").map(s => s.contact_id))].map(id => state.contacts[id]).filter(Boolean), local = e => normal(e).split("@")[0];
  const exact = Object.values(state.sends).find(s => s.to === normal(email) && s.status !== "not sent");
  if (exact) return { how: "address", ids: [exact.contact_id] };
  const near = c => domainOf(c.email) && domainOf(email) === domainOf(c.email) && (sameNames(name, c.name) === "yes" || nameInAddress(email, c.name) === "yes"), by = wrote.filter(c => near(c) || sameName(local(email), c.name) || sameName(local(email), local(c.email)) || sameName(name, c.name));
  if (by.length) return { how: "name", ids: by.map(c => c.id) };
  const d = domainOf(email), at = wrote.filter(c => { const own = domainOf(c.email); return own && (d === own || d.endsWith(`.${own}`)); });
  return at.length ? { how: "company", ids: at.map(c => c.id) } : null;
}
