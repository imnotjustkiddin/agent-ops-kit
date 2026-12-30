// Compares each draft with what was really sent, and turns repeated edits into rules.
// One edit is something to watch. Two of the same are a question. It's a rule once the owner says yes to those words. Newer beats older.
import { createHash } from "node:crypto";
import { lane, record, outcome } from "./spine.mjs";
import { checkDraft } from "./voice.mjs";
import { digits, factual, hardIn, privateIn } from "./person.mjs";
export { checkBank } from "./bank.mjs";

export const MARKS = { same: 95, light: 70 };
const straight = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const DAYS = /^(mon|tues|wednes|thurs|fri|satur|sun)day$/;
const norm = (w) => w.toLowerCase().replace(/^[^\p{L}\p{N}#$]+|[^\p{L}\p{N}%]+$/gu, "");
export const words = (s) => straight(s).split(" ").map((said) => ({ said, w: norm(said) })).filter((x) => x.w);
/** The text a rule is kept under. Days become [day], and any row of hashtags is one thing. */
export const shape = (s) => { const ws = words(s).map((x) => x.w); return ws.length && ws.every((w) => w.startsWith("#")) ? "(hashtags)" : ws.map((w) => (DAYS.test(w) ? "[day]" : w)).join(" "); };

// The longest run of words both have, in order. Everything else was cut or added.
export function diff(a, b) {
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i].w === b[j].w ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = []; let i = 0, j = 0;
  const put = (kind, x) => { const last = out.at(-1); if (last?.kind === kind) last.words.push(x); else out.push({ kind, words: [x] }); };
  while (i < n || j < m) {
    if (i < n && j < m && a[i].w === b[j].w) { put("keep", b[j]); i++; j++; }
    else if (i < n && (j === m || t[i + 1][j] >= t[i][j + 1])) put("cut", a[i++]);
    else put("add", b[j++]);
  }
  return out;
}
const kept = (d) => d.filter((x) => x.kind === "keep").reduce((n, x) => n + x.words.length, 0);
const alike = (a, b) => (a.length + b.length ? (200 * kept(diff(a, b))) / (a.length + b.length) : 100);
const sentencesOf = (s) => s.split(/\n+/).flatMap((l) => straight(l).split(/(?<=[.!?]["')]*)\s+/)).filter((x) => words(x).length);

/** How alike two texts are, the word it earns, and each edit in it. */
export function compare(draft, sent) {
  if (sent === null) return { grade: "not sent", score: null, exact: false, edits: [], wrote: [], back: [] };
  const a = words(draft), b = words(sent), score = alike(a, b), exact = straight(draft) === straight(sent), edits = [], wrote = [];
  // Pair up sentences first, so that a cut sentence is one edit and not six cut words.
  const left = sentencesOf(draft), right = sentencesOf(sent); let from = 0;
  const pairs = left.map((s) => {
    let best = -1, top = 60;
    for (let j = from; j < right.length; j++) { const n = alike(words(s), words(right[j])); if (n > top) { top = n; best = j; } }
    if (best >= 0) from = best + 1;
    return [s, best];
  });
  const add = (kind, text, extra = {}) => edits.push({ kind, text, key: `${kind}:${shape(text)}`, ...extra });
  for (const [s, j] of pairs) {
    if (j < 0) { add(/\d/.test(digits(s.replace(/#\S+/g, ""), false)) || privateIn(s).length ? "fact" : "cut", s.replace(/[.!?]+$/, "")); continue; }
    const d = diff(words(s), words(right[j]));
    d.forEach((x, i) => {
      if (x.kind === "keep" || (x.kind === "add" && d[i - 1]?.kind === "cut")) return;
      const text = x.words.map((y) => y.said).join(" ").replace(/[.,!?]+$/, ""), next = d[i + 1], swap = x.kind === "cut" && next?.kind === "add" ? next.words.map((y) => y.said).join(" ").replace(/[.,!?]+$/, "") : "";
      // A figure, a day, a name or a "not" says what's true. It isn't style.
      const first = i === 0 || (i === 1 && d[0].kind === "cut"), low = (t) => (first ? t.replace(/^\S/, (c) => c.toLowerCase()) : t); // a sentence starts with a capital anyway
      if (factual(low(text)) || factual(low(swap))) { add("fact", swap ? `${text} to ${swap}` : text); return; }
      if (x.words.length > 4) return; // too long to be a habit
      const before = (swap ? d[i + 2] : next)?.words[0]?.said.replace(/[.,!?]+$/, "") || "";
      if (swap) { if (next.words.length <= 4) add("swap", text, { to: swap, key: `swap:${shape(text)}>${shape(swap)}` }); } else add(x.kind, text, { before });
    });
  }
  const back = right.filter((s, j) => !pairs.some(([, k]) => k === j)).map((s) => s.replace(/[.!?]+$/, "")); // whole sentences you put in
  right.forEach((s, j) => { if (!pairs.some(([, k]) => k === j) && words(s).length > 2) wrote.push(s); });
  return { grade: score >= MARKS.same ? "same" : score >= MARKS.light ? "light edit" : "rewrite", score, exact, edits, wrote, back };
}

// "the" to "a" isn't a habit, and a rule against "the" would stop every draft. These are only ever watched, unless a person says so.
const SMALL = new Set("a an and are as at be but by can can't cannot do don't for from has have i i'll i'm if in into is isn't it it's its me my no not of off on or our out so than that the their them then there they this to too up us was we we'll we're were will with won't would you you'll you're your".split(" "));
const tiny = (e) => words(`${e.text} ${e.to || ""}`).every((x) => SMALL.has(x.w));
const against = (r) => { const [kind, text] = [r.key.slice(0, r.key.indexOf(":")), r.key.slice(r.key.indexOf(":") + 1)]; return kind === "cut" ? `add:${text}` : kind === "add" ? `cut:${text}` : `swap:${text.split(">").reverse().join(">")}`; };

/** Every rule, from every pair up to a date. The same history always gives the same page. */
export function learn(pairs, stated, asOf = "9999") {
  const seen = new Map(), events = [];
  for (const p of pairs) if (p.result.score !== null && p.sent_on <= asOf) for (const e of p.result.edits) if (e.kind !== "fact") events.push({ ...e, setting: p.setting, on: p.sent_on, from: p.id });
  for (const p of pairs) if (p.result.score !== null && p.sent_on <= asOf) for (const t of p.result.back || []) events.push({ kind: "add", text: t, key: `add:${shape(t)}`, setting: p.setting, on: p.sent_on, from: p.id, sentence: true });
  const facts = new Set(stated.filter((s) => s.kind === "fact" && s.on <= asOf).map((s) => `${s.setting}|${s.instead ? `swap:${shape(s.text)}>${shape(s.instead)}` : `cut:${shape(s.text)}`}`));
  const keyOf = (s) => (s.instead ? `swap:${shape(s.text)}>${shape(s.instead)}` : ""), agreed = stated.filter((s) => /^yes /.test(s.kind) && s.on <= asOf);
  const yesTo = (r) => agreed.find((s) => (s.setting === r.setting || s.setting === "all") && s.kind === `yes ${r.kind}` && (keyOf(s) || `${r.kind}:${shape(s.text)}`) === r.key);
  for (const s of stated) if (s.on <= asOf && s.kind !== "fact" && !/^yes /.test(s.kind)) events.push({ kind: s.instead ? "swap" : s.kind, text: s.text, to: s.instead, key: s.kind === "note" ? `note:${s.id}` : s.instead ? `swap:${shape(s.text)}>${shape(s.instead)}` : `${s.kind}:${shape(s.text)}`, setting: s.setting, on: s.on, from: s.id, said: s.by });
  events.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
  for (const e of events) {
    const id = `${e.setting}|${e.key}`, r = seen.get(id) || { ...e, sightings: [], first: e.on, state: "watching", n: 0 };
    if (r.sightings.includes(e.from)) continue; // the same letter can't count twice
    r.sightings.push(e.from); r.n++; r.last = e.on; r.said ||= e.said; r.sentence &&= !!e.sentence;
    const was = r.state;
    const twice = r.n >= 2 && !tiny(r) && !facts.has(id) && !facts.has(`all|${e.key}`);
    const yes = twice && !r.sentence && yesTo(r);
    if (e.said || yes) { r.state = "rule"; if (yes) r.agreed = yes.by; if (was !== "rule") r.since = yes && yes.on > e.on ? yes.on : e.on; }
    else if (twice && r.state !== "rule") r.state = r.sentence ? "watching" : "ask"; // it might be a fact, or private, or a one-off. The owner says which
    seen.set(id, r);
    if ((r.state !== "rule" && !twice) || r.kind === "note") continue;
    // A dropped rule needs two new sightings to come back. What a person says beats every older rule about the same words.
    const clash = (o) => o.key === against(r) || (e.said && r.kind === "add" && ["cut", "swap"].includes(o.kind) && shape(o.text) === shape(r.text)) || (e.said && r.kind === "cut" && o.kind === "swap" && shape(o.to) === shape(r.text));
    for (const o of seen.values()) if (o !== r && o.state !== "retired" && (o.setting === r.setting || (e.said && r.setting === "all")) && clash(o)) { o.state = o.sentence ? "watching" : "retired"; o.n = 0; o.retired = e.on; o.by = e.said ? `${e.said} (${e.from})` : r.sightings.join(" and "); }
  }
  const all = [...seen.values()].filter((r) => !(r.sentence && r.state !== "rule")), pick = (s) => all.filter((r) => r.state === s);
  return { rules: pick("rule"), watching: pick("watching"), retired: pick("retired"), ask: pick("ask") };
}

const said = (t) => t.split(" ").map((w) => (DAYS.test(norm(w)) ? w.replace(/\p{L}+/u, "[day]") : w)).join(" ");
const quote = (t) => (shape(t) === "(hashtags)" ? "hashtags" : `"${said(t)}"`);
export const wording = (r) => ({ cut: `Leave out ${quote(r.text)}.`, add: `Write "${r.text}${r.before ? ` ${r.before}` : ""}", not ${r.before ? `"${r.before}" alone` : "without it"}.`, swap: `Write "${r.to}", not "${r.text}".`, note: r.text })[r.kind];
/** The rules for one setting. A rule from that setting beats the opposite rule for everywhere. */
export const forSetting = (rules, setting) => rules.filter((r) => r.setting === setting || (r.setting === "all" && !rules.some((o) => o.setting === setting && r.kind !== "note" && o.key === against(r))));
/** Which rule a piece of text breaks, if any. Only "leave out" and "write this, not that" can be checked by a script. */
export function broken(text, rules, setting) {
  const flat = ` ${words(text).map((x) => (DAYS.test(x.w) ? "[day]" : x.w)).join(" ")} `;
  return forSetting(rules, setting).filter((r) => (r.kind === "cut" || r.kind === "swap") && (shape(r.text) === "(hashtags)" ? /(^|\s)#\p{L}/u.test(text) : flat.includes(` ${shape(r.text)} `)));
}

export const MOST = 15; // a page nobody finishes reading isn't a rule page
export function rulePage(name, learned) {
  const settings = [...new Set(learned.rules.map((r) => r.setting))].sort(), lines = [], shown = {};
  for (const s of settings) {
    const mine = learned.rules.filter((r) => r.setting === s).sort((a, b) => Number(!!b.said) - Number(!!a.said) || b.sightings.length - a.sightings.length || (a.last < b.last ? 1 : -1));
    shown[s] = mine.slice(0, MOST);
    lines.push(`## ${s === "all" ? "Everywhere" : `In ${/s$/.test(s) ? s : `${s}s`}`}`, "", ...shown[s].map((r) => `- ${wording(r)} (${r.said ? `${r.said} said so` : `seen in ${r.sightings.join(", ")}, and ${r.agreed} said yes`})`), "");
  }
  const rules = Object.values(shown).flat(), body = lines.join("\n");
  // The version changes when a rule changes, and not when an old rule is seen once more.
  const stamp = createHash("sha256").update(rules.map((r) => `${r.setting}|${wording(r)}`).sort().join("\n")).digest("hex").slice(0, 8);
  return { stamp, rules, text: `# How ${name} edits\n\nWritten by the kit from real edits. Don't change it by hand. To add or drop a rule, use history/stated.csv.\nPage version: ${stamp}\n\n${body}` };
}

export function scores(pairs) {
  const out = {};
  for (const p of pairs) {
    if (p.waiting || p.result.grade === "unread") continue; // we don't know, so it isn't a score
    const k = `${p.drafted_on.slice(0, 7)}|${p.setting}`, s = (out[k] ||= { month: p.drafted_on.slice(0, 7), setting: p.setting, same: 0, "light edit": 0, rewrite: 0, "not sent": 0, n: 0, sum: 0, graded: 0 });
    s[p.result.grade]++; s.n++; if (p.result.score !== null) { s.sum += p.result.score; s.graded++; }
  }
  return Object.values(out).map((s) => ({ ...s, average: s.graded ? Math.floor(s.sum / s.graded) : null })).sort((a, b) => a.setting.localeCompare(b.setting) || a.month.localeCompare(b.month));
}

export const HARD = "hard messages"; // complaints, apologies, health and the rest. These never earn less checking
/** One lane for each setting. "Same" here means not one word changed. 96% alike is still an edit. */
export function ladders(pairs, voice) {
  const lanes = {};
  for (const p of pairs) {
    if (p.waiting) continue; // approved, and nobody has had time to send it yet
    const unsafe = checkDraft(p.draft, voice, p.drafted_on).some((x) => x.claim), hard = !unsafe && hardIn(`${p.draft}\n${p.sent || ""}`).length > 0, name = hard ? HARD : p.setting;
    let l = lanes[name] || lane(name, { reserved: hard || voice.reserved.includes(p.setting) });
    l = record(l, { item: p.id, verdict: unsafe ? "unsafe" : p.result.score === null ? "skipped" : p.result.exact ? "same" : "edited", at: p.drafted_on });
    if (["yes", "no"].includes(p.worked)) l = outcome(l, { item: p.id, good: p.worked === "yes" });
    lanes[name] = l;
  }
  return lanes;
}
