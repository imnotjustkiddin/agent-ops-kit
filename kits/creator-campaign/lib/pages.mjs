// The parts of a written page that code can check: private details, the headline, and words bigger than the numbers.
import fs from "node:fs";
import path from "node:path";
import { privateIn, hide, checkedFacts, saysYes, wordsOf, partOf } from "./trust.mjs";
import { lastsUntil } from "./cut.mjs";
import { hired, usd, cents, dueBy, SHEETS } from "./chain.mjs";

/** The first line of any report. It comes from the sheets, so nobody can round it up. */
export function headline(c, sums) {
  const weeks = c.results.filter((r) => r.check_ins !== ""), last = weeks.at(-1), all = c.results.filter((r) => r.date || r.target);
  if (!last) return "Nothing counted yet";
  if (weeks.length < all.length) return `Week ${weeks.length} of ${all.length}. Not finished yet.`;
  const m = sums.m; return `${Number(last.check_ins) >= sums.n.goal ? "Goal met" : "Goal not met"}. ${m.net == null ? "Money not counted yet" : m.net >= 0 ? "Money back" : "Money not back yet"}.`;
}
/** These only catch the plainest overclaims. `toRead` is the real check, because it hands a person every line. */
const BIG = /\b(caus(?:ed|es|ing)|responsible for|deliver(?:ed|s)|due to|purely|entirely|solely|every (?:single )?one of them|result of|credit for|would(?:n't| not)? have (?:come|happened)|nobody would|without (?:a )?(?:doubt|question)|prove[sdn]?|proof that|viral|guarantee[sd]?|smashed|drove|drives?|thanks to|because of (?:the|our) (?:campaign|creators?|videos?)|all (?:of )?(?:it|them|the \w+) came from)\b/i, DOUBT = /\b(whether|can't (?:tell|say|prove|know)|cannot (?:tell|say|prove|know)|don't know)\b/i;
const MONEY = /[$£€]\s?\d[\d,.]*k?|\b\d[\d,.]*\s?(?:k|dollars?|bucks|usd|pounds?|quid|euros?|grand)\b|\b(?:hundred|thousand|grand)\b/gi, PAY = /\b(paid|pay|pays|paying|fees?|gets?|getting|earns?|rate|charg\w+|cost\w*)\b/i;

export function checkPages(c, sums) {
  const out = [], read = (f) => { const p = path.join(c.folder, f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; }, say = (f, t) => out.push(`${f}: ${isWeb(f) ? t.replace(/^line (\d+)/, (_, n) => `the line "${hide(words(c, f).split("\n")[n - 1].trim()).slice(0, 60)}"`) : t}`);
  const papers = goOut(c), briefs = papers.filter((f) => /brief/i.test(f)), prices = checkedFacts(c).flatMap((x) => x.fact.match(MONEY) || []).map((x) => x.replace(/[\s.,]+$/, ""));
  for (const f of new Set([...papers.filter((x) => !/^(05|06)/.test(path.basename(x))), "13-final-report.md"])) (papers.includes(f) ? words(c, f) : read(f)).split("\n").forEach((l, i) => { const p = privateIn(l); if (p) say(f, `line ${i + 1} looks like it has ${p}. Take it out. Other people will read this page.`); });
  for (const f of briefs) {
    const brief = words(c, f), named = c.scores.filter((r) => r.creator && brief.includes(r.creator)); if (named.length > 1) say(f, `it names ${named.map((r) => r.creator).join(" and ")}. A brief goes to one creator, so leave the others out.`);
    // Money in a brief is either a checked price or somebody's pay. Pay belongs in the agreement, so nobody has to guess whose it is.
    brief.split("\n").forEach((l, i) => { const m = (l.match(MONEY) || []).map((x) => x.replace(/[\s.,]+$/, "")).find((x) => !prices.includes(x)) || (PAY.test(l) && l.match(/\b\d{3,}\b|\b\d,\d{3}\b/)?.[0]); if (m) say(f, `line ${i + 1} has money in it ("${m}"). Pay belongs in the agreement, where only that creator sees it. If it's a price, put it in 07-facts.csv with its proof.`); });
  }
  for (const f of papers) for (const t of leaks(c, f, words(c, f))) say(f, t);
  const rep = read("13-final-report.md"), first = rep.match(/^## (.+)$/m)?.[1].trim();
  if (first && !/\[/.test(first) && !(c.asOf && c.results.some((r) => r.date > c.asOf))) { // a finished report is not judged by an earlier day
    const want = headline(c, sums); if (first !== want) say("13-final-report.md", `the headline says "${first}", but the sheets say "${want}"`);
    for (const s of rep.replace(/^[#>|\-\d.\s]+/gm, "").split(/(?<=[.!?])\s+|\n+/)) if (BIG.test(s) && !DOUBT.test(s)) say("13-final-report.md", `"${s.slice(0, 90)}" claims more than a count can show. Say what you counted.`);
  }
  return out;
}

/** The owner's own pages. Any other page in the folder is treated as one a creator will read, whatever it's called. On the outreach page, only the message itself goes out. */
const OWN = /^(01-audit|02-strategy|04-creator-comparison|08-disclosure-checklist|10-launch-checklist|11-measurement-plan|12-crisis-sheet|13-final-report)\.md$/;
const SHEET = new Set(["00-numbers.csv", ...Object.values(SHEETS)]), WORDS = /\.(md|txt|csv|html?)$/i, CUT = /\.(mp4|mov|m4v|webm|srt|vtt|sbv|ass|ssa|ttml|dfxp|scc|jpe?g|png|heic|webp|gif)$/i;
/** In `cuts`, the videos, pictures, captions and approved words have their own checks. Anything else in there is a page like any other. */
const isCut = (c, f) => /^cuts[\\/]/.test(f) && (CUT.test(f) || (/\.txt$/i.test(f) && !/brief|term|agreement|contract|deal|thank|outreach/i.test(path.basename(f))) || c.approvals.some((a) => a.file && path.basename(a.file) === path.basename(f)));
const inside = (c) => fs.readdirSync(c.folder, { recursive: true }).map(String).filter((f) => !/(^|[\\/])\./.test(f) && fs.statSync(path.join(c.folder, f), { throwIfNoEntry: false })?.isFile() && !OWN.test(f) && !SHEET.has(f) && !isCut(c, f) && !(f === "campaign.html" && /: the campaign on one page<\/title>/.test(fs.readFileSync(path.join(c.folder, f), "utf8")))).sort();
const opens = (c, f) => WORDS.test(f) && !fs.readFileSync(path.join(c.folder, f)).includes(0), goOut = (c) => inside(c).filter((f) => opens(c, f)), closed = (c) => inside(c).filter((f) => !opens(c, f));
const isWeb = (f) => /\.html?$/i.test(f), CODE = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", dollar: "$", pound: "\u00a3", euro: "\u20ac", rsquo: "\u2019", lsquo: "\u2018", comma: "," };
/** The words in a file, one line at a time. A web page loses its tags and keeps its headings and hidden labels. A sheet gets a gap between its boxes. */
function words(c, f) {
  const t = fs.readFileSync(path.join(c.folder, f), "utf8").replace(/^\uFEFF/, ""); if (/\.csv$/i.test(f)) return t.replace(/"(?:[^"]|"")*"|[,;\t]/g, (m) => (m.length > 1 ? m.slice(1, -1).replace(/\s+/g, " ") : " | "));
  if (!isWeb(f)) return t;
  return t.replace(/<style\b[\s\S]*?<\/style>|<script\b[\s\S]*?<\/script>/gi, " ").replace(/<!--|-->/g, "\n").replace(/\s+/g, (m) => (/\n/.test(m) ? "\n" : " ")).replace(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi, (_, end, tag, rest) => {
    const said = [...rest.matchAll(/\b(?:alt|title|content|value|placeholder|aria-label)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)].map((m) => `\n${m[1] ?? m[2] ?? m[3]}\n`).join(""); return said + (/^h[1-6]$/i.test(tag) ? (end ? "\n" : "\n# ") : /^(b|i|u|em|strong|span|a|small|mark|font|sup|sub|s|wbr)$/i.test(tag) ? "" : /^t[dh]$/i.test(tag) ? " | " : "\n");
  }).replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => { const k = d ? Number(d) : x ? parseInt(x, 16) : 0; return k ? (k === 160 ? " " : k < 0x110000 ? String.fromCodePoint(k) : m) : CODE[n?.toLowerCase()] ?? m; });
}

const EACH = "Each creator sees only their own, so take it out.", money = (t) => [...String(t).matchAll(/(?<![\d.,])[$£€]?\s?(\d[\d,]*(?:\.\d+)?)\s?(k\b)?/gi)].map((m) => { const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 100000 : 100); return Math.round(n); });
/** One creator's name or pay on a page that another creator reads. A term sheet belongs to the person in its title. A thank-you page has a part for each. */
function leaks(c, file, text) {
  const people = hired(c).map((r) => ({ name: r.creator, words: r.creator.split(" ").filter((w) => w.length > 2), sums: new Set([...c.deals.filter((d) => d.creator_id === r.creator_id).map((d) => cents(d.fee)), ...c.payouts.filter((p) => p.creator_id === r.creator_id).map((p) => cents(p.amount))].filter(Boolean)) }));
  const has = (l, p) => { const w = l.split(/[^\p{L}'’-]+/u).map((x) => x.replace(/['’]s$/, "")); return p.words.some((x) => w.includes(x)); }, sheet = !/thank-?you/i.test(file), mail = /outreach/i.test(file) && /\.(md|txt)$/i.test(file), out = []; let owner = people.find((p) => p.words.some((w) => path.basename(file).toLowerCase().split(/[^\p{L}]+/u).includes(w.toLowerCase()))) || null; const whole = !!owner;
  text.split("\n").forEach((l, i) => {
    const at = `line ${i + 1}`; if (mail) { const to = l.match(/^\W*To:\W*(.*)$/i); if (to) owner = people.find((p) => has(to[1], p)) || null; if (!/^>/.test(l)) return; }
    if (/^#/.test(l) && !(whole && !sheet)) { const p = people.filter((x) => has(l, x)); if (sheet) owner ??= p[0] || null; else owner = p.length === 1 ? p[0] : null; if (!sheet || p[0] === owner) return; }
    const sums = money(l), others = people.filter((p) => p !== owner), who = others.find((p) => has(l, p)), theirs = others.find((p) => sums.some((n) => p.sums.has(n) && !owner?.sums.has(n)));
    if (owner && who) out.push(`${at} is on ${owner.name}'s page and names ${who.name}. ${EACH}`); else if (owner && theirs) out.push(`${at} is on ${owner.name}'s page and has the same amount as ${theirs.name}'s pay. ${EACH}`);
    else if (!owner && (who || theirs) && (sums.some((n) => n >= 10000) || (l.match(MONEY) || []).length)) out.push(`${at} has ${(who || theirs).name}'s name or pay beside an amount. ${EACH}`);
  });
  return out;
}
/** First names in the brief that belong to somebody else on the casting list. It might be another Sam, so it's a question. */
function others(c) {
  return [...new Set(goOut(c).filter((f) => /brief/i.test(f)).flatMap((f) => othersIn(c, words(c, f))))];
}
function othersIn(c, t) {
  const full = c.sourcing.map((r) => r.creator).filter((n) => n && t.includes(n)), own = new Set(full.flatMap((n) => n.split(" ")));
  return [...new Set(c.scores.flatMap((r) => (r.creator || "").split(" ")).filter((w) => w.length > 2 && !own.has(w) && t.split(/[^\p{L}'-]+/u).some((x) => x.replace(/'s$/, "") === w)))];
}
/** Every line of a finished report except the headline. Code can't tell a fair sentence from a boast, so a person reads them all. */
export function toRead(c) {
  const p = path.join(c.folder, "13-final-report.md"), rows = fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n") : [], top = rows.findIndex((l) => /^## /.test(l)); if (top < 0 || /\[/.test(rows[top])) return [];
  return rows.flatMap((l, i) => (i !== top && /[\p{L}\p{N}]/u.test(l) ? [`report line ${i + 1}: ${l.trim()}`] : []));
}

/** What nobody should think this kit has checked. It prints every time, right next to PASS. */
export function notSeen(c) {
  const who = [...new Set([...c.approvals.filter((a) => a.decision).map((a) => a.reviewer), ...c.payouts.map((p) => p.paid_by), ...c.decisions.map((d) => d.decided_by), ...c.posts.map((p) => p.checked_by)].filter(Boolean))];
  return [
    ...(who.length ? [`The sheets say these people said yes, checked or paid: ${who.join(", ")}. I can't tell who typed that. Ask them.`] : []),
    ...c.approvals.filter((a) => saysYes(a) && a.reason).map((a) => `${a.reviewer} said yes to ${a.id} and wrote: "${hide(a.reason)}". Does that sound like a yes as it is?`),
    ...c.approvals.filter((a) => saysYes(a) && partOf(a) === "video" && wordsOf(c, a) === null).map((a) => `I have no captions for ${a.id}, so I can't tell if a price in it will still be right on the day. Save them beside the video, with the same name.`),
    ...c.posts.flatMap((p) => c.approvals.filter((a) => a.post_id === p.post_id && saysYes(a) && p.ads_until).flatMap((a) => lastsUntil(wordsOf(c, a) || "", checkedFacts(c), partOf(a)).filter((f) => f.good_until < p.ads_until).map((f) => `${p.post_id} may run as an ad until ${p.ads_until}, and ${f.id} in ${a.id} is only checked until ${f.good_until}.`))),
    ...(c.people.length ? [`These are the people on your list: ${c.people.map((p) => `${p.name} (${p.who_they_are || "nobody says who"})`).join(", ")}. I can't tell if they're real. Is any of them software?`] : []),
    ...closed(c).map((f) => `I can't read ${f}. If a creator will get it, look for anyone else's name or pay in it first.`),
    ...goOut(c).filter((f) => isWeb(f) && /<(script|img|svg|iframe|object|embed|picture|video|canvas)\b/i.test(fs.readFileSync(path.join(c.folder, f), "utf8"))).map((f) => `${f} has a picture or some code in it. I only read its words, so open it and look.`),
    ...c.payouts.filter((y) => y.due && dueBy(c, y)?.unclear).map((y) => `I can't work out the due date for ${y.pay_id} from "${hide(dueBy(c, y).unclear)}". Is ${y.due} what the signed deal says?`),
    ...(others(c).length ? [`The brief says ${others(c).join(", ")}. If that's another creator, take it out.`] : []),
    ...hired(c).map((r) => c.sourcing.find((s) => s.creator_id === r.creator_id)).filter((s) => s?.where_viewers_are).map((s) => `You hired ${s.creator} with this on where their viewers are: "${s.where_viewers_are}". I can't tell if that's enough. You can.`),
    ...(hired(c).length ? ["I haven't seen a live post, opened a link or looked at anyone's audience. A person did, or nobody did."] : []),
    ...(fs.existsSync(path.join(c.folder, "13-final-report.md")) ? [`The written pages aren't part of that pass. I match the report's headline, and look for a few big words and private details. The other ${toRead(c).length} lines of the report could say anything. A person still has to read them.`] : []),
  ];
}
