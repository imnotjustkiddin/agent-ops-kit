// Follows one creator id through every sheet, and checks that what one sheet says is what the next one uses.
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./sheets.mjs";
import { plainLabel, strangeName, LABEL_BY } from "./cut.mjs";
import { isPerson, machine, checkedFacts, saysYes, unsettled, cannot, wrongCut, privateIn } from "./trust.mjs";
export { isPerson };

export const SHEETS = { people: "00-people.csv", facts: "07-facts.csv", sourcing: "04-sourcing.csv", scores: "04-creators.csv", outreach: "05-outreach-log.csv", deals: "06-deals.csv", budget: "03-budget.csv", approvals: "09-approval-log.csv", codes: "10-codes.csv", posts: "11-posts.csv", results: "11-weekly-results.csv", readings: "11-day-readings.csv", payouts: "12-payouts.csv", compare: "13-compare.csv", heard: "13-first-heard.csv", decisions: "13-decisions.csv" };
const KEY = { people: "name", facts: "id", sourcing: "creator_id", scores: "creator", outreach: "id", deals: "deal_id", budget: "id", approvals: "id", codes: "creator_id", posts: "post_id", results: "week", readings: "id", payouts: "pay_id", compare: "group", heard: "source", decisions: "id" };
const DATES = ["found_on", "first_message", "follow_up", "answered_on", "signed_on", "received", "due_back", "tested_on", "due", "posted", "checked_on", "ads_until", "date", "counted_to", "paid_on", "proposed_on", "decide_by", "decided_on", "looked_on", "draft_due", "good_until", "added_on"];
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const cents = (s) => { const t = String(s ?? "").replace(/[$,\s]/g, ""); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; };
export const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Reads every sheet. With a date, it shows the campaign as it stood that day: later things haven't happened. */
export function loadChain(folder, { asOf = null, counts = null } = {}) {
  const c = { folder, asOf };
  for (const [k, f] of Object.entries(SHEETS)) {
    const full = path.join(folder, f);
    if (!fs.existsSync(full)) throw new Error(`I can't find ${full}. Copy the whole blank folder, so that every sheet is there.`);
    const sheet = k === "results" && counts ? counts(folder) : parseCsv(fs.readFileSync(full, "utf8"));
    if (!sheet.header.includes(KEY[k])) throw new Error(`${f} needs a column called "${KEY[k]}". It has: ${sheet.header.join(", ")}.`);
    c[k] = sheet.rows.filter((r) => r[KEY[k]] && !["TOTAL", "WEIGHT"].includes(r[KEY[k]])); c[`${k}Header`] = sheet.header;
    // The blank sheets come with ids already typed in. A row with nothing but its id, or a formula that a spreadsheet saved as 0, isn't a row yet.
    if (!["results", "compare", "people"].includes(k)) c[k] = c[k].filter((r) => sheet.header.some((h) => ![KEY[k], "group", "note", "about", "day", "results_column"].includes(h) && r[h] && !/^(=|0(\.0+)?$)/.test(r[h])));
  }
  const nums = path.join(folder, "00-numbers.csv"), num = (n) => c.numbers.find((r) => r.name === n)?.value;
  c.numbers = fs.existsSync(nums) ? parseCsv(fs.readFileSync(nums, "utf8")).rows : []; c.stop = { week: Number(num("check_week")) || 0, under: Number(num("check_under")) || 0 };
  if (!asOf) return c;
  if (!isDay(asOf)) throw new Error(`"${asOf}" isn't a date I can read. Write it like 2027-02-17.`);
  const not = (r, col, clear) => { if (r[col] && r[col] > asOf) for (const x of [col, ...clear]) r[x] = ""; };
  c.deals.forEach((r) => not(r, "signed_on", ["signed_by"]));
  c.approvals = c.approvals.filter((r) => !r.received || r.received <= asOf); c.approvals.forEach((r) => not(r, "decided_on", ["decision", "facts_right", "disclosure_right"]));
  c.posts.forEach((r) => not(r, "posted", ["said_out_loud", "shown_on_screen", "platform_label", "frames", "frames_labeled", "checked_by", "checked_on", "ads_until", "version", "file", "fingerprint", "label_second", "label_words"])); c.posts.forEach((r) => not(r, "checked_on", ["checked_by"]));
  c.payouts.forEach((r) => not(r, "paid_on", ["paid_by"])); c.results.forEach((r) => { if (r.date > asOf) for (const k of c.resultsHeader) if (!["week", "date", "target"].includes(k)) r[k] = ""; });
  // The spending column has no dates. Looking back, money that isn't dated can't be counted.
  if (asOfPart(c)) c.budget.forEach((r) => { if (r.group !== "Creator fees") r.actual = ""; });
  c.readings = c.readings.filter((r) => r.date <= asOf); c.decisions = c.decisions.filter((r) => !r.proposed_on || r.proposed_on <= asOf); c.decisions.forEach((r) => not(r, "decided_on", ["decided_by"]));
  return c;
}

export const creditTo = (c, id, to = "9999") => { const col = id === "ADS" ? "from_ads" : c.codes.find((x) => x.creator_id === id)?.results_column; return c.results.filter((r) => r.date <= to).reduce((n, r) => n + (Number(r[col]) || 0), 0); };
export const costOf = (c, id) => (id === "ADS" ? c.budget.filter((b) => b.group === "Paid promotion").reduce((n, b) => n + (cents(b.actual) || 0), 0) : c.payouts.filter((p) => p.creator_id === id && p.paid_on).reduce((n, p) => n + (cents(p.amount) || 0), 0));
export const hired = (c) => c.scores.filter((r) => /^hire$/i.test(r.decision));
export const nameOf = (c, id) => c.sourcing.find((r) => r.creator_id === id)?.creator || id;

/** Is this post allowed to go up? It needs a yes from a person on the list, for this creator and this exact file, used once and still fresh. */
export function mayPost(c, post) {
  const owed = Number(c.deals.find((d) => d.deal_id === post.deal_id)?.frames_each || 0);
  return yesFor(c, post, "video") || (owed > 0 ? yesFor(c, post, "frames") : null) || yesFor(c, post, "text");
}
/** Three yeses, because three things go out: the video, the story frames and the words under the post. */
const YES_IN = { video: "approval_id", frames: "frames_approval", text: "text_approval" }, usedBy = (p) => Object.values(YES_IN).map((k) => p[k]).filter(Boolean);
function yesFor(c, post, part) {
  const id = post[YES_IN[part]], a = c.approvals.find((x) => x.id === id);
  if (!id || !a) return part === "video" ? "Nobody has approved it yet." : `Nobody has approved the ${part === "frames" ? "story frames" : "words under the post"} yet.`;
  if (a.creator_id !== post.creator_id) return `${a.id} was for a different creator.`;
  if (!saysYes(a)) return `${a.id} says "${a.decision || "waiting"}".`; const open = unsettled(a); if (open) return open;
  const no = cannot(c, a.reviewer, "approve", a.creator_id); if (no) return `${a.id} isn't a person's yes. ${no}.`;
  const other = c.posts.find((p) => p !== post && usedBy(p).includes(a.id));
  return other ? `${a.id} was already used for ${other.post_id}. Each video needs its own.` : wrongCut(c, a, post, part);
}
/** What a viewer had to be able to see. All of it, every time. */
export function disclosure(post, c = null) {
  const no = []; if (!/^yes$/i.test(post.said_out_loud)) no.push("nobody says it's an ad"); if (!/^yes$/i.test(post.shown_on_screen)) no.push("it isn't shown on screen"); if (!/^yes$/i.test(post.platform_label)) no.push("the platform's label is off");
  if (![post.frames, post.frames_labeled].every((x) => /^\d*$/.test(x || ""))) no.push("the story frames aren't counted in numbers"); else if (Number(post.frames_labeled || 0) < Number(post.frames || 0)) no.push(`${Number(post.frames) - Number(post.frames_labeled || 0)} story frames have no label`);
  if (!/^\d+$/.test(post.label_second || "")) no.push("nobody wrote down the second when the label comes"); else if (Number(post.label_second) > LABEL_BY) no.push(`the label comes at ${post.label_second} seconds, which is too late`);
  if (!plainLabel(post.label_words, c && checkedFacts(c))) { const who = c && strangeName(post.label_words, checkedFacts(c)); no.push(who ? `the label names "${who}", and I don't know that's you. Put your business name in a checked fact, on the row called NAME in 07-facts.csv, and this label counts` : `the label says "${post.label_words || "nothing"}", which isn't one of the plain labels. "This is an ad" is`); }
  const who = c ? cannot(c, post.checked_by, "check", post.creator_id) : isPerson(post.checked_by) ? null : "no name"; if (who || !post.checked_on || post.checked_on < post.posted) no.push(`nobody has looked at it since it went up${who && who !== "no name" && post.checked_by ? ` (${who})` : ""}`); return no;
}
/** Only a row that says exactly this is paid on signing. "After signing off the video" isn't. */
const SIGN_WORDS = new Set("half first third payment part advance deposit up front upfront down on at the when is signing signed signature deal contract agreement fee due of a".split(" "));
const SIGNING = { test: (s) => { const w = (s || "").toLowerCase().replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean), t = w.join(" "); return /\b(signing|signed|signature|deposit|upfront|up front|advance|down payment)\b|^first (half|third|payment)$/.test(t) && w.every((x) => SIGN_WORDS.has(x)); } };
/** How much of the fee the signed deal lets go on signing. It reads pay_plan: "60% on signing", "60/40", "$1,000 on signing", "a third on signing". Otherwise it's half. */
function first(deal) {
  const fee = cents(deal.fee) || 0, p = (deal.pay_plan || "").toLowerCase(), pct = p.match(/(\d{1,3})\s?(?:%|percent)[^.,;]*\bsign/)?.[1] ?? (() => { const m = p.match(/^\s*(\d{1,2})\s?[/-]\s?(\d{1,2})\b/); return m && Number(m[1]) + Number(m[2]) === 100 ? m[1] : undefined; })(), sum = cents(p.match(/\$\s?(\d[\d,]*(?:\.\d\d)?)[^.,;$]*\bsign/)?.[1]);
  const most = pct !== undefined ? Math.round((fee * Number(pct)) / 100) : sum ?? (/\bthird[^.,;]*\bsign/.test(p) ? Math.ceil(fee / 3) : null); return most === null ? { most: fee / 2, half: true } : { most: most < fee ? most : 0, half: false };
}
/** "First video" only frees money early if the signed deal says there's a payment after the first video. */
const needs = (deal, name) => { const owed = Number(deal.videos_owed), k = /\b(first|1st) video\b|\bvideo (1|one)\b/i.test(name) ? 1 : owed; return k < owed && /\b(first|1st|each) video\b|\bvideo (1|one)\b/i.test(deal.pay_plan || "") ? k : owed; };
/** Can this be paid? The list says so. A person pays, and writes down when. */
export function payable(c, y) {
  const deal = c.deals.find((d) => d.deal_id === y.deal_id); if (!deal) return "There's no signed deal behind it."; if (!deal.signed_on) return "The deal isn't signed."; const who = cannot(c, deal.signed_by, "sign", deal.creator_id); if (who) return `Who signed ${deal.deal_id}? ${who}.`;
  if (SIGNING.test(y.for)) { // the name of a row can't get more than half the fee out before a video is up
    const fee = cents(deal.fee), up = first(deal), early = c.payouts.filter((p) => p.deal_id === deal.deal_id && SIGNING.test(p.for)); if (early.length > 1) return `${early.map((p) => p.pay_id).join(" and ")} both say they're paid on signing. Only one can be.`;
    return fee !== null && cents(y.amount) > up.most ? `${usd(cents(y.amount))} is more than ${up.half ? `half of ${usd(fee)}. If the signed deal really says so, write it under pay_plan` : `the ${usd(up.most)} that pay_plan allows on signing`}.` : null;
  }
  if (!(Number(deal.videos_owed) > 0)) return `${deal.deal_id} doesn't say how many videos are owed.`;
  const up = c.posts.filter((p) => p.deal_id === deal.deal_id && p.posted); const need = needs(deal, y.for); if (up.length < need) return `${up.length} of ${need} videos are up.`;
  const bad = up.find((p) => disclosure(p, c).length), short = up.find((p) => Number(p.frames || 0) < Number(deal.frames_each || 0));
  return bad ? `${bad.post_id} has a label problem to fix first.` : short ? `${short.post_id} has ${short.frames || 0} of ${deal.frames_each} story frames.` : null;
}
/** The latest day the signed deal allows for a payment, read from pay_plan. It knows "on signing" and "within 14 days of the second video", and says so when it can't tell. */
const COUNT = { a: 1, one: 1, two: 2, three: 3, four: 4, six: 6, seven: 7, ten: 10, fourteen: 14, thirty: 30 }, NTH = { first: 1, "1st": 1, one: 1, second: 2, "2nd": 2, two: 2, third: 3, "3rd": 3, three: 3, fourth: 4, "4th": 4 }, SPAN = "(?:within |in )?(\\d{1,3}|[a-z]+) (day|week)s? (?:of|after|from|following)";
const WHO_PAYS = "^(?:and |then )*(?:(?:the )?(?:(?:other |second |remaining |first |a )?(?:half|third)|rest|balance|remainder)|\\$?\\d[\\d,.]*%?)?(?: is)?(?: paid| due)? ?", AFTER = new RegExp(`${WHO_PAYS}${SPAN} (?:the |each |both )?(?:(first|1st|second|2nd|third|3rd|fourth|4th|last|final) )?(?:video|post)s?(?: (one|two|three|\\d))?(?: (?:is|are|goes|go|going|being))?(?: (?:up|live|posted))?$`), ON_SIGNING = new RegExp(`${WHO_PAYS}(?:${SPAN}|on|at|upon|when|after) (?:the )?(?:signing|signature|signed)$`);
export function dueBy(c, y) {
  const deal = c.deals.find((d) => d.deal_id === y.deal_id); if (!deal?.signed_on) return null; const plan = (deal.pay_plan || "").toLowerCase().replace(/\s+/g, " ").trim(), unclear = { unclear: plan || "nothing written under pay_plan" };
  const parts = plan.split(/[.,;](?!\d)| and /).map((p) => p.trim()).filter((p) => p && !/^\d+ ?[/-] ?\d+$/.test(p)), days = (n, unit) => { const k = Number(n) || COUNT[n]; return k ? k * (unit === "week" ? 7 : 1) : null; };
  const signing = parts.filter((p) => /\bsign/.test(p)), later = parts.filter((p) => !/\bsign/.test(p));
  if (SIGNING.test(y.for)) {
    const m = signing.length === 1 && signing[0].match(ON_SIGNING); if (!m || !isDay(deal.signed_on)) return unclear; const n = m[1] ? days(m[1], m[2]) : 3; // "on signing" gets three days, for a weekend
    return n === null ? unclear : { from: deal.signed_on, to: addDays(deal.signed_on, n), says: m[1] ? `${n} days after signing` : "on signing" };
  }
  const owed = Number(deal.videos_owed), mine = Object.entries(NTH).find(([w]) => new RegExp(`\\b${w} video\\b|\\bvideo ${w}\\b`, "i").test(y.for))?.[1] || Number(y.for.match(/\bvideo (\d)\b/i)?.[1]) || null;
  const terms = later.map((p) => { const m = p.match(AFTER), n = m && days(m[1], m[2]); return n ? { n, nth: /\beach\b/.test(p) ? mine : NTH[m[3]] || NTH[m[4]] || Number(m[4]) || (/\b(last|final|both)\b/.test(p) || owed === 1 ? owed : null) } : null; }); if (!terms.length || terms.some((t) => !t?.nth)) return unclear;
  const t = terms.length === 1 ? terms[0] : terms.filter((x) => x.nth === mine).length === 1 ? terms.find((x) => x.nth === mine) : null; if (!t) return unclear;
  const up = c.posts.filter((p) => p.deal_id === deal.deal_id && p.posted).map((p) => p.posted).sort()[t.nth - 1]; return up && isDay(up) ? { from: up, to: addDays(up, t.n), says: `${t.n} days after video ${t.nth}, which went up on ${up}` } : null;
}
/** A due date that isn't what the deal says. Sooner is fine, as long as the thing it waits for has happened. */
export function wrongDue(c, y) {
  const by = dueBy(c, y); if (!by?.to || !isDay(y.due) || (y.due >= by.from && y.due <= by.to)) return null;
  return `The due date for ${y.pay_id} is ${y.due}, but ${y.deal_id} says ${by.says}. That's ${by.to} at the latest. Which one is right? Read the signed deal, then fix the sheet that's wrong.`;
}
/** The same question before the money goes. A video that went up without a yes has to be looked at first. */
export function readyToPay(c, y) {
  const no = payable(c, y); if (no) return no;
  // The amount is checked before anything else can say ready. One wrong row holds every unpaid row on that deal.
  const deal = c.deals.find((d) => d.deal_id === y.deal_id), rows = c.payouts.filter((p) => p.deal_id === y.deal_id), sum = rows.reduce((t, p) => t + (cents(p.amount) || 0), 0), fee = cents(deal.fee), line = cents(c.budget.find((b) => b.id === deal.budget_id)?.planned);
  if (deal.creator_id !== y.creator_id) return `${deal.deal_id} is somebody else's deal.`;
  if (rows.some((p) => p !== y && p.for.toLowerCase() === y.for.toLowerCase())) return `"${y.for}" is on the list twice for ${deal.deal_id}. Is this a copy?`;
  if (cents(y.amount) === null || sum !== fee) return `The payments for ${deal.deal_id} add up to ${usd(sum)}, and the deal is ${fee === null ? "blank" : usd(fee)}. Read the signed deal first.`;
  if (line !== fee) return `The deal is ${usd(fee)}, and the budget says ${line === null ? "nothing" : usd(line)}.`;
  const odd = SIGNING.test(y.for) ? null : c.posts.find((p) => p.deal_id === y.deal_id && p.posted && mayPost(c, p));
  return odd ? `${odd.post_id} went up without a yes. Look at it first.` : isDay(y.due) ? wrongDue(c, y) : `There's no due date for ${y.pay_id}. Read the signed deal, then write the day.`;
}
/** What counts as knowing where somebody's viewers are. A promise, a guess or "she said so" doesn't. */
const GUESS = /\?|\b(tb[cd]|to be|pending|unknown|waiting|guess\w*|probably|maybe|think|not sure|should be|asked|check)\b/i, SEEN = /\b(screen ?shots?|screen|insights?|analytics|dashboard|stats|export|pdf|photos?|pictures?|recording|video call|report|media kit|studio)\b/i, HEARSAY = /\?|\b(sa(?:id|ys)|t(?:old|ells?)|her word|his word|their word|trust\w*|promis\w+|will|to come|coming|later|waiting|asked|pending|tb[cd]|to be|no|not|none|without|never)\b/i;
/** The newest decision about somebody. An older row stays in the sheet, and a new one counts. */
export const decisionOn = (c, id) => c.decisions.filter((d) => d.about === id).at(-1);

export function checkChain(c) {
  const problems = [], wrong = (k, r, t) => problems.push(`${SHEETS[k]}, row ${r.row}: ${t}`), ids = new Map(), happened = [];
  // Some of these are mistakes that can't be undone, like a late payment. They stay on the list, and they don't block the next campaign.
  const past = (k, r, t) => { wrong(k, r, t); happened.push(problems.at(-1)); };
  if (!c.sourcing.length) return { problems: [`${SHEETS.sourcing}: nobody is on the list yet. Add each person you're thinking about, with an id like C1.`], people: [] };
  for (const [k] of Object.entries(SHEETS)) { const seen = new Set(); for (const r of c[k]) { const v = r[KEY[k]]; if (seen.has(v)) wrong(k, r, `${v} is there twice.`); seen.add(v); for (const d of DATES) if (r[d] && !isDay(r[d])) wrong(k, r, `"${r[d]}" isn't a date. Write it like 2027-02-17.`); } }
  for (const r of c.sourcing) { if (!/^C\d+$/.test(r.creator_id)) wrong("sourcing", r, `"${r.creator_id}" should be a letter C and a number, like C7.`); ids.set(r.creator_id, r); if (!r.why) wrong("sourcing", r, `${r.creator} has no reason written down.`); }
  // 1. The same id, all the way through. An id that isn't on the first sheet can't be anywhere else.
  for (const k of ["scores", "outreach", "deals", "budget", "approvals", "codes", "posts", "payouts"]) for (const r of c[k]) {
    if (!r.creator_id) { if (k !== "budget" || r.group === "Creator fees") wrong(k, r, "has no creator_id."); continue; }
    if (!ids.has(r.creator_id)) wrong(k, r, `${r.creator_id} isn't in ${SHEETS.sourcing}.`);
    else if (r.creator && !ids.get(r.creator_id).creator.startsWith(r.creator)) wrong(k, r, `${r.creator_id} is ${ids.get(r.creator_id).creator}, but this row says ${r.creator}.`);
  }
  for (const r of c.sourcing) if (/^yes$/i.test(r.go_to_scoring) && !c.scores.some((s) => s.creator_id === r.creator_id)) wrong("sourcing", r, `${r.creator} was picked for scoring and has no score.`);
  // 2. Only hired people have deals, codes, posts and pay, and hired people have all of them.
  const yes = new Set(hired(c).map((r) => r.creator_id)), n = (k, id) => c[k].filter((r) => r.creator_id === id);
  for (const k of ["deals", "codes", "posts", "payouts"]) for (const r of c[k]) if (ids.has(r.creator_id) && !yes.has(r.creator_id)) wrong(k, r, `${nameOf(c, r.creator_id)} isn't marked Hire in ${SHEETS.scores}.`);
  for (const r of hired(c)) { const id = r.creator_id; if (!id) continue; if (!n("outreach", id).some((m) => /^yes$/i.test(m.answer))) wrong("scores", r, `${r.creator} is hired, and there's no yes in ${SHEETS.outreach}.`); for (const k of ["deals", "budget", "codes"]) if (n(k, id).length !== 1) wrong("scores", r, `${r.creator} needs one row in ${SHEETS[k]}. There are ${n(k, id).length}.`); }
  // 3. The money is the same number on every sheet.
  let fees = 0, paid = 0, line = 0;
  for (const d of c.deals) {
    const fee = cents(d.fee), b = c.budget.find((x) => x.id === d.budget_id), pays = c.payouts.filter((p) => p.deal_id === d.deal_id), sum = pays.reduce((t, p) => t + (cents(p.amount) || 0), 0), up = c.posts.filter((p) => p.deal_id === d.deal_id);
    if (fee === null) { wrong("deals", d, `"${d.fee}" isn't a fee.`); continue; } fees += fee;
    if (!b || b.creator_id !== d.creator_id) wrong("deals", d, `${d.budget_id || "(blank)"} isn't this creator's budget line.`); else { line += cents(b.planned) || 0; if (cents(b.planned) !== fee) wrong("deals", d, `the fee is ${usd(fee)}, but the budget line ${b.id} says ${usd(cents(b.planned))}.`); }
    const spent = cents(b?.actual); if (sum === fee && spent !== null && pays.every((p) => p.paid_on) && spent !== sum) wrong("deals", d, `${usd(sum)} was paid, but the budget line ${b.id} says ${usd(spent)} was spent.`);
    if (sum !== fee) wrong("deals", d, `the payouts add up to ${usd(sum)}, but the fee is ${usd(fee)}.`);
    if (up.length !== Number(d.videos_owed)) wrong("deals", d, `${d.videos_owed} videos are owed and ${up.length} are planned in ${SHEETS.posts}.`);
    if (d.signed_on) { const no = cannot(c, d.signed_by, "sign", d.creator_id); if (no) wrong("deals", d, `who signed it? ${no}.`); }
  }
  for (const y of c.payouts) {
    const day = wrongDue(c, y); if (day) wrong("payouts", y, day); if (cents(y.amount) === null) wrong("payouts", y, `"${y.amount}" isn't an amount.`); if (!c.deals.some((d) => d.deal_id === y.deal_id && d.creator_id === y.creator_id)) wrong("payouts", y, `${y.deal_id || "(blank)"} isn't this creator's deal.`);
    if (!y.paid_on) continue; paid += cents(y.amount) || 0;
    const who = cannot(c, y.paid_by, "pay", y.creator_id); if (who) wrong("payouts", y, `a person pays. Whose name goes here? ${who}.`); const no = payable(c, y); if (no) past("payouts", y, `it was paid too early. ${no}`); if (y.due && y.paid_on > y.due) past("payouts", y, `it was paid on ${y.paid_on}, after the due date. Tell the creator why.`);
  }
  // 4. Nothing went up without a yes, a working code and a label people can't miss.
  const seenCodes = new Set(), seenLinks = new Set();
  for (const k of c.codes) { const first = c.posts.filter((p) => p.creator_id === k.creator_id && p.posted).map((p) => p.posted).sort()[0], key = k.code.toUpperCase(); if (!k.code || seenCodes.has(key)) wrong("codes", k, `the code "${k.code}" isn't unique, so nobody can tell whose customer it was.`); seenCodes.add(key); if (!c.resultsHeader.includes(k.results_column)) wrong("codes", k, `${SHEETS.results} has no column called "${k.results_column}".`); const page = (k.link || "").toLowerCase().replace(/^https?:\/\/(www\.)?|\/$/g, "");
    if (!page) wrong("codes", k, `${k.code} has no link.`); else if (seenLinks.has(page)) wrong("codes", k, `the link ${k.link} is there twice, so two people's visitors get mixed up.`); seenLinks.add(page);
    if (first && (!k.tested_on || k.tested_on > first)) past("codes", k, `nobody tested ${k.code} before the first post on ${first}.`); else if (k.tested_on) { const no = cannot(c, k.tested_by, "check"); if (no) wrong("codes", k, `who tested ${k.code}? ${no}.`); } }
  const sources = c.resultsHeader.filter((h) => h.startsWith("from_") && !["from_ads", "from_email"].includes(h)); if (c.codes.length) for (const h of sources) if (!c.codes.some((k) => k.results_column === h)) problems.push(`${SHEETS.results}: the column ${h} belongs to nobody in ${SHEETS.codes}.`);
  for (const p of c.posts) {
    if (!c.deals.some((d) => d.deal_id === p.deal_id && d.creator_id === p.creator_id)) wrong("posts", p, `${p.deal_id || "(blank)"} isn't this creator's deal.`); if (!p.posted) continue;
    const no = mayPost(c, p); if (no) past("posts", p, `it went up without a yes. ${no}`); const a = c.approvals.find((x) => x.id === p.approval_id); if (a?.received > p.posted) past("posts", p, `it went up before ${a.id} came in.`);
    for (const d of disclosure(p, c)) past("posts", p, `${d}.`); const deal = c.deals.find((d) => d.deal_id === p.deal_id); if (deal && p.ads_until && p.ads_until !== addDays(p.posted, Number(deal.ad_days))) wrong("posts", p, `ads may run until ${addDays(p.posted, Number(deal.ad_days))}, not ${p.ads_until}.`);
  }
  // 5. The day 7 and day 30 readings come from the weekly count, not from memory.
  for (const r of c.readings) { const want = reading(c, r.about, Number(r.day)); if (!want) { if (r.check_ins) wrong("readings", r, "nothing has been posted yet, so there's no day to count from."); continue; } if (!r.check_ins) continue; for (const k of ["date", "counted_to", "check_ins"]) if (r[k] !== String(want[k])) wrong("readings", r, `${k} should be ${want[k]}, but the sheet says ${r[k] || "nothing"}.`); if (r.about === "ALL" && r.goal !== String(want.goal)) wrong("readings", r, `the goal that week was ${want.goal}, but the sheet says ${r.goal || "nothing"}.`); }
  // 6. Every hired creator gets a decision, with the cost worked out again.
  if (c.decisions.length) for (const id of yes) if (!n0(c, id)) problems.push(`${SHEETS.decisions}: ${nameOf(c, id)} has no decision.`);
  for (const d of c.decisions) { const got = creditTo(c, d.about), each = got ? (costOf(c, d.about) / got / 100).toFixed(2) : "none"; if (d.about !== "ADS" && !yes.has(d.about)) wrong("decisions", d, `${d.about} isn't somebody you hired.`); else if (d.cost_each !== each) wrong("decisions", d, `each check-in cost ${each}, but the sheet says ${d.cost_each || "nothing"}.`); if (!["Keep", "Reserve", "Stop", "Unsure"].includes(d.decision)) wrong("decisions", d, "say Keep, Reserve, Stop or Unsure."); if (!d.because) wrong("decisions", d, "why?"); if (d.decided_on) { const no = cannot(c, d.decided_by, "decide"); if (no) wrong("decisions", d, `a person decides. Whose name goes here? ${no}.`); } }
  // 7. What was known before the money moved, and who said so.
  const live = c.posts.some((p) => p.posted);
  for (const p of c.people) { if (!isPerson(p.name)) wrong("people", p, `"${p.name}" isn't a person's name.`); if (!p.who_they_are) wrong("people", p, `who is ${p.name}? Write it down, so anyone can tell this is a real person.`); if (isPerson(p.name) && machine(p)) wrong("people", p, `"${p.name}, ${p.who_they_are}" sounds like software, and only people go on this list. If it's a real person, say what they do in other words.`); }
  for (const a of c.approvals) if (!c.posts.some((p) => p.post_id === a.post_id && p.creator_id === a.creator_id)) wrong("approvals", a, `${a.id} has to say which of this creator's videos it's for. "${a.post_id}" isn't one in ${SHEETS.posts}.`);
  for (const r of hired(c)) {
    const s = ids.get(r.creator_id); if (!s) continue; const gap = [[!/\d\s?(%|percent\b)|\d+ (of|in|out of) (every )?\d/i.test(s.where_viewers_are || "") || /^check again/i.test(s.where_viewers_are) || GUESS.test(s.where_viewers_are), "where their viewers are, as a number you've seen"], [!SEEN.test(s.viewers_proof || "") || HEARSAY.test(s.viewers_proof), "the proof you saw, such as a screenshot of their numbers. Being told isn't proof"], [!/^\d+$/.test(s.usual_views || ""), "their usual views, the middle one of the last ten posts"], [!s.past_posts, "what you saw in three months of old posts, with any sudden jump in fans, empty comments and how paid posts did"], [!s.looked_on || cannot(c, s.looked_by, "check"), "who looked, and when"]].filter(([no]) => no).map(([, t]) => t);
    if (gap.length) wrong("sourcing", s, `${s.creator} is hired, and this is missing: ${gap.join("; ")}.`);
    const signed = c.deals.find((d) => d.creator_id === r.creator_id)?.signed_on; if (s.looked_on && signed && (s.looked_on > signed || addDays(s.looked_on, 60) < signed)) wrong("sourcing", s, `${s.creator} was looked at on ${s.looked_on} and signed on ${signed}. Look before you sign, and not months before.`);
  }
  if (live && !(c.stop.week && c.stop.under)) problems.push("00-numbers.csv: there's no stop line. Fill in check_week and check_under, so a weak week leads to what you agreed.");
  if (live && c.compare.filter((g) => Number(g.per_week) > 0 || (/^none$/i.test(g.per_week) && g.note)).length < 2) problems.push(`${SHEETS.compare}: there's only one thing to compare with. Look up the same weeks last year. If there's no record, write "none" and say why in the note.`);
  // 8. Two records of the same people. They're shown side by side, and both have to cover everybody.
  if (c.heard.length) { const all = c.results.reduce((t, r) => t + (Number(r.check_ins) || 0), 0), said = c.heard.reduce((t, r) => t + (Number(r.first_heard) || 0), 0); if (said !== all && !asOfPart(c)) problems.push(`${SHEETS.heard}: the answers add up to ${said}, but ${all} people came. Put the missing ones beside "Can't remember".`); for (const r of c.heard) if (r.results_column && !c.resultsHeader.includes(r.results_column)) wrong("heard", r, `${SHEETS.results} has no column called "${r.results_column}".`); }
  // 9. These sheets get passed around.
  for (const k of Object.keys(SHEETS)) for (const r of c[k]) for (const h of c[`${k}Header`]) { if (["fingerprint", "words_fingerprint", "link", "file"].includes(h)) continue; const p = privateIn(r[h]); if (p) wrong(k, r, `the ${h} column looks like it has ${p}. Take it out of this sheet.`); }
  return { problems, happened, people: hired(c).map((r) => r.creator_id), fees, paid, line };
}
const asOfPart = (c) => !!c.asOf && c.results.some((r) => r.date > c.asOf);
const n0 = (c, id) => c.decisions.some((d) => d.about === id);

/** ALL reads the last Saturday's count against its target. A creator's reading adds up their code from the first post. */
export function reading(c, about, day) {
  const first = c.posts.filter((p) => p.posted && (about === "ALL" || p.creator_id === about)).map((p) => p.posted).sort()[0]; if (!first) return null;
  const date = addDays(first, day), weeks = c.results.filter((r) => r.check_ins !== "" && r.date <= date), last = weeks.at(-1); if (!last) return null;
  return { date, counted_to: last.date, check_ins: about === "ALL" ? Number(last.check_ins) : creditTo(c, about, date), goal: about === "ALL" ? Number(last.target) : "" };
}
