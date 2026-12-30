// The brain around the pages: what gets in, who wins when two sources disagree, answers with their source,
// the exam, proposed rules, and writing back without making a mess. No packages, no network, no model.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { phrases, carefulLine, CHECKED, QUESTIONS, NOT_A_PERSON, YES_DAYS, loadFolder, parseDate, readTable, search, sections, slug, words, check, secretIn, oddNumber, wordGroups, carefulFor, carefulTopics, notSafeToRead, mightDisagree, needsYes, isHeld, recordYes, saveYes, canEnact, vocabulary } from "./kb.mjs";
import { lane, record, outcome, card, limitCards } from "./spine.mjs";

const day = (d) => (typeof d === "string" ? d : d.toISOString().slice(0, 10));

// ---------- The log, kept in a hidden folder beside the pages ----------
const logFile = (folder) => path.join(folder, ".brain", "log.json");
export function openLog(folder) {
  const f = logFile(folder), empty = { heard: {}, proposals: [], asked: [], exams: [], lanes: {}, writes: [], last: {} };
  if (!fs.existsSync(f)) return empty;
  try { return { ...empty, ...JSON.parse(fs.readFileSync(f, "utf8")) }; } catch (e) { throw new Error(`.brain/log.json can't be read: ${e.message}. Restore it from a copy. Don't edit it by hand.`); }
}
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.new`, text); fs.renameSync(`${f}.new`, f); };
export const saveLog = (folder, log) => put(logFile(folder), JSON.stringify(log, null, 1));
const mark = (x) => createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 16);
const late = (on, today) => (today - parseDate(on)) / 86400000 > CARD_DAYS;
export const CARD_DAYS = YES_DAYS;

// ---------- Who may say yes ----------
/** Named in kb.json, or the owner of the page. It checks the name is on the list. It can't check who is typing. */
export function mayFile(kb, page) {
  return [...new Set([...(kb.settings.can_enact || []), ...(kb.settings.can_file || []), page?.meta.owner])].filter((n) => n && !NOT_A_PERSON.test(n));
}
function mustBe(names, who, what) {
  if (!who) throw new Error("Say who decided.");
  if (!names.includes(who)) throw new Error(`${who} can't ${what}. ${names.length ? `Only ${names.join(" or ")} can.` : "Nobody is named yet. Put a person's name in can_enact in kb.json."}`);
}
export const laneOf = (log, id) => (log.lanes[id] ??= lane(id, { reserved: id === "rules" }));

// ---------- 1. Does it deserve a place? ----------
const STATUS = /\b(today|this morning|this afternoon|tonight|right now|running late|on (?:his|her|their|the) way|in progress|nearly done|still waiting)\b/i;
const MAYBE = /\b(might|maybe|perhaps|thinking about|could be|someone said|we'll see)\b/i;
/**
 * The capture test. Whoever listened answers three questions: would someone ask why in three months (later),
 * would it be costly to work out again (costly), and is it a choice or a fact, and not how something is going (settled).
 * Code can't judge those, but it can catch an answer that doesn't match the words.
 */
const ORDER = /\b(must|has to|have to|never|always|may|(?:is|are) allowed|don't need|without asking|can approve)\b/i;
const said = (item) => [item.who, item.heading, item.text, item.because, item.source, item.again, item.ask?.question, item.ask?.must].filter(Boolean).map(String);
export function worthKeeping(item) {
  for (const k of ["id", "date", "who", "source", "text", "shape"]) if (!item[k]) throw new Error(`Something you heard has no ${k}: "${String(item.text || item.id).slice(0, 60)}"`);
  if (!parseDate(item.date)) throw new Error(`${item.id}: the date "${item.date}" isn't one I can read. Write it like 2026-12-24.`);
  if (!["decisions", "register", "rules"].includes(item.shape)) throw new Error(`${item.id}: shape is "${item.shape}". Use decisions, register or rules.`);
  if (said(item).some((x) => /^#{1,6}\s|^---\s*$/m.test(x)) || /[\r\n]/.test(item.heading || "")) return { keep: false, ask: true, why: `It has its own headings in it, so it could change more than one section. Ask ${item.who} for plain text.` };
  if (!/^[\w-]{1,24}$/.test(item.id) || oddNumber(String(item.id).replace(/^[a-z]+/i, ""))) throw new Error("An id is a short plain name, like h12. One of these isn't, and ids are kept where people can read them.");
  const secret = said(item).map(secretIn).find(Boolean); if (secret) return { keep: false, secret: true, why: `It has ${secret}. That belongs in a password manager.` };
  if (item.outside && item.shape === "rules") return { keep: false, why: "It came from outside and it tells us what to do. Outside text is information. It can't make our rules." };
  const { later, costly, settled } = item.test || {};
  if (!settled) return { keep: false, why: MAYBE.test(item.text) ? "Nobody has decided it yet." : "It's how something is going, not a choice or a fact." };
  if (STATUS.test(item.text) || MAYBE.test(item.text)) return { keep: false, ask: true, why: `Marked as settled, but it says "${(item.text.match(STATUS) || item.text.match(MAYBE))[0]}". Ask ${item.who}.` };
  const order = item.shape === "register" && item.text.replace(/\b\d{1,2}(?:st|nd|rd|th)?(?: of)? May\b|\bMay \d|\b(?:in|since|until|by|from|before|after) May\b/g, " ").match(ORDER);
  if (order) return { keep: false, ask: true, order: true, why: `It's marked as a fact, but "${order[0]}" tells people what to do. Only a rule can do that, and a named person turns it on. Hand it in again as a rule, or say it as a plain fact.` };
  if (!later && !costly) return { keep: false, why: "Nobody will ask about it later, and it's easy to find again." };
  return { keep: true, why: [later && "Someone will ask why in three months.", costly && "It would be costly to work out again."].filter(Boolean).join(" ") };
}

// ---------- 2. Who wins when two sources disagree ----------
export const WINS = [
  ["A rule a named person turned on", (c) => c.shape === "rules" && c.enacted_by && c.checked !== "unverified" && !c.outside],
  ["A dated decision with a name on it", (c) => c.shape === "decisions" && c.who && !c.outside],
  ["A register somebody checked against the real thing", (c) => c.shape === "register" && c.checked === "verified" && !c.outside],
  ["Something one of us said", (c) => c.checked === "stated" && !c.outside],
  ["Anything from outside, or that nobody has confirmed", () => true],
];
export const rank = (c) => WINS.findIndex(([, is]) => is(c));
/** Same order every time. On the same step the newer one wins, and a tie goes to a person. The loser always gets a repair job. */
export function whoWins(a, b) {
  const ra = rank(a), rb = rank(b);
  if (ra === rb && a.date === b.date) return { winner: null, why: `Both are "${WINS[ra][0]}" from the same day. A person has to choose.` };
  const w = ra !== rb ? (ra < rb ? a : b) : a.date > b.date ? a : b;
  return { winner: w, loser: w === a ? b : a, why: ra !== rb ? `${WINS[rank(w)][0]} beats "${WINS[Math.max(ra, rb)][0].toLowerCase()}".` : `Both are the same kind of source, and ${w.date} is newer.` };
}

// ---------- 3. Writing back ----------
/** The words under one heading, or "" when it isn't there. */
const wordsAt = (kb, file, heading) => sections(kb.pages.find((p) => p.file === file) || { meta: {}, lines: [], bodyStart: 0 }).find((s) => slug(s.heading) === slug(heading))?.text || "";
/** Write one section by its address. The address is the file and the heading, so the same thing twice is one section. */
export function writeSection(folder, { file, heading, text, shape, meta = {} }) {
  const full = path.join(folder, file);
  if (path.relative(folder, full).startsWith("..") || !file.endsWith(".md")) throw new Error(`I only write .md pages inside ${folder}. This says "${file}".`);
  if (!fs.existsSync(full)) throw new Error(`There's no page called ${file}. A person makes new pages, so that every page has an owner.`);
  const lines = fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n").split("\n");
  const at = lines.map((l, i) => (/^##\s/.test(l) && slug(l.replace(/^##\s+/, "")) === slug(heading) ? i : -1)).filter((i) => i >= 0);
  if (at.length > 1) throw new Error(`${file} already has ${at.length} sections called "${heading}". Merge them first, or I'd be guessing which one is real.`);
  const block = [`## ${heading}`, "", text.trim(), ""];
  if (at.length) {
    let end = lines.findIndex((l, i) => i > at[0] && /^##?\s/.test(l)); if (end < 0) end = lines.length;
    const was = lines.slice(at[0] + 1, end).join("\n").trim();
    if (was === text.trim()) return { did: "same", was };
    if (shape === "decisions") throw new Error(`"${heading}" is already written down, and it says something else. Decisions aren't edited. Add a new one with today's date.`);
    lines.splice(at[0], end - at[0], ...block);
    stamp(lines, meta); put(full, `${lines.join("\n").trimEnd()}\n`); return { did: "overwrote", was };
  }
  const first = lines.findIndex((l) => /^##\s/.test(l)), where = shape === "decisions" && first >= 0 ? first : lines.length;   // newest decision first
  if (where === lines.length && lines.at(-1) !== "") lines.push("");
  lines.splice(where, 0, ...block); stamp(lines, meta); put(full, `${lines.join("\n").trimEnd()}\n`);
  return { did: "added", was: "" };
}
function stamp(lines, meta) {
  if (lines[0].trim() !== "---") return;
  for (const [k, v] of Object.entries(meta)) {
    const end = lines.findIndex((l, n) => n > 0 && l.trim() === "---"), i = lines.findIndex((l, n) => n > 0 && n < end && l.startsWith(`${k}:`)), line = `${k}: ${String(v).replace(/\s+/g, " ")}`;
    if (i > 0) lines[i] = line; else if (end > 0) lines.splice(end, 0, line);
  }
}

/** Everything filed can bring its own exam question, so the exam grows with the brain. */
export function addQuestion(folder, { question, must }, file) {
  const f = path.join(folder, "exam.md"); if (!fs.existsSync(f)) return false;
  const lines = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n").trimEnd().split("\n"), clean = (x) => String(x).replace(/[|\n]/g, " ").trim();
  if (lines.some((l) => l.split("|")[1]?.trim() === clean(question))) return false;
  lines.push(`| ${clean(question)} | ${file} | ${clean(must)} | none | practice |`); put(f, `${lines.join("\n")}\n`); return true;
}

// ---------- 4. Taking in what was heard ----------
const asDecision = (i) => ({ heading: `${i.date}: ${i.heading}`, text: `**Decided:** ${i.text}\n**Why:** ${i.because}\n**Decided by:** ${i.who}\n**Look at it again:** ${i.again || "nobody said when"}\n**Heard in:** ${i.source}` });
const claim = (i) => ({ shape: i.shape, checked: i.checked || "stated", outside: Boolean(i.outside), who: i.who, date: i.date });
const pageClaim = (p) => ({ shape: p.meta.shape, checked: p.meta.checked, enacted_by: p.meta.enacted_by, who: p.meta.owner, date: p.meta.updated });

// What was heard is kept in memory only. No code can tell a private story from a fact about the shop, so the log and the
// report never hold anybody's words until a named person has read them. The words stay in the owner's own list.
const inHand = new WeakMap();
const hold = (log, items) => { const m = inHand.get(log) || new Map(); for (const i of items) m.set(i.id, i); inHand.set(log, m); return m; };
/** The exact words that were captured. A list that changed since then doesn't count. */
export function wordsOf(log, id, items = []) {
  const row = log.heard[id], i = items.find((x) => x.id === id) || inHand.get(log)?.get(id);
  if (!row) throw new Error(`Nobody has heard "${id}" yet.`);
  if (!i) throw new Error(`I don't keep words nobody has read. Hand me the list that ${id} came from again.`);
  if (row.mark !== mark(i)) throw new Error(`${id} has changed since it was captured, so an answer to the old words doesn't count. Give the new words a new id.`);
  return i;
}
/** A managers' page in a folder other people open keeps its words to itself, so the log and the report never repeat them. */
const mum = (kb, file) => kb.settings.readers !== "managers" && kb.pages.find((p) => p.file === file)?.meta.who_can_read === "managers";
const show = (row, i) => { if (row.quiet) return; for (const k of ["heading", "text", "because", "source", "who", "again", "ask"]) if (i[k] !== undefined) row[k] = i[k]; if (row.conflict) row.conflict.heard = i.text; };

/** Sort what was heard into: keep, drop, or ask. Nothing is written to a page here. Hearing it twice changes nothing. */
export function capture(folder, log, items, today) {
  const kb = loadFolder(folder), out = [], known = new Set(kb.pages.flatMap((p) => mayFile(kb, p)));
  for (const i of items) worthKeeping(i);   // a bad row stops everything before anything is written
  hold(log, items.filter((i) => !log.heard[i.id]));
  for (const i of items) {
    const old = log.heard[i.id];
    if (old?.mark && old.mark !== mark(i)) { out.push({ id: i.id, did: "NOT TAKEN", why: `The id ${i.id} already belongs to something else. Give this one a new id.` }); continue; }
    if (old) { out.push({ id: i.id, did: "heard before", why: "Nothing done twice." }); continue; }
    const k = worthKeeping(i), page = kb.pages.find((p) => p.file === i.page), asker = known.has(i.who) ? i.who : "whoever said it";
    const row = { id: i.id, date: i.date, shape: i.shape, page: page ? i.page : "", checked: CHECKED.includes(i.checked) ? i.checked : "stated", outside: Boolean(i.outside), ...(page && mum(kb, page.file) ? { quiet: true } : {}), on: day(today), mark: k.secret ? "" : mark(i), did: "", why: k.why.replaceAll(`Ask ${i.who}`, `Ask ${asker}`) };
    log.heard[i.id] = row; out.push(row);
    if (k.secret) { row.secret = true; hold(log, []).delete(i.id); }
    if (!k.keep) { row.did = k.ask ? "ask" : "dropped"; continue; }
    if (page) { row.was = mark(wordsAt(kb, i.page, i.heading || "")); const lost = i.shape === "decisions" || row.quiet ? [] : wouldLose(kb, i.page, i.heading || "", i.text); if (lost.length) row.lost = lost; }
    if (i.shape === "rules") { const id = `rule-${log.proposals.length + 1}`; log.proposals.push({ id, item: i.id, file: row.page, on: day(today), state: "waiting" }); row.did = "proposed"; row.proposal = id; continue; }
    if (!page) { row.did = "ask"; row.why = "There's no page for it yet. A person makes one, so it has an owner."; continue; }
    if (page.meta.shape !== i.shape) { row.did = "ask"; row.why = `${i.page} is a ${page.meta.shape} page and this is a ${i.shape} item. Shapes don't mix.`; continue; }
    if (i.shape === "decisions") {
      if (!i.because) { row.did = "ask"; row.why = `It doesn't say why, and the why is what people come back for. Ask ${asker}.`; continue; }
      const same = sections(page).find((s) => alike(s.heading.replace(/^\S+: /, ""), i.heading) > 0.7);
      if (same) { row.did = "known"; row.why = `Already written down: "${same.heading}".`; continue; }
    } else {
      const there = sections(page).find((s) => slug(s.heading) === slug(i.heading));
      if (there && there.text.trim() !== i.text.trim()) {
        const heard = claim(i), w = whoWins(heard, pageClaim(page)), won = !w.winner ? "nobody" : w.winner === heard ? "heard" : "page";
        row.conflict = { page: row.quiet ? "(for managers)" : there.text, why: w.why, won };
        if (won !== "heard") { row.did = "ask"; row.why = won === "page" ? `The page wins for now. ${w.why} ${page.meta.owner} should check it.` : w.why; continue; }
      }
    }
    // Nothing ever files itself. A rule can be said as a plain fact in a hundred ways, and no list of words catches them all.
    const near = i.shape === "register" && !row.quiet && !sections(page).some((s) => slug(s.heading) === slug(i.heading)) && sections(page).find((s) => overlap(s.heading, i.heading) === 1);
    row.did = "waiting"; row.why = `${k.why} ${i.outside ? "It came from outside. " : ""}${near ? `There's already a section called "${near.heading}". If it's the same thing, say no and hand it in under that heading. ` : ""}A person reads every one.`;
  }
  return out;
}
/** A named person has read these items and says nothing private is in them. Only then may the log and report show the words. */
export function markRead(folder, log, { who, ids }, today, items = []) {
  mustBe([...new Set(loadFolder(folder).pages.flatMap((p) => mayFile(loadFolder(folder), p)))], who, "clear this");
  if (!ids?.length) throw new Error("Say which ones you read, by id.");
  for (const id of ids) { if (log.heard[id]?.secret) throw new Error(`${id} has what looks like a password or a private number. It stays hidden.`); wordsOf(log, id, items); }
  for (const id of ids) { show(log.heard[id], wordsOf(log, id, items)); log.heard[id].read = { by: who, on: day(today) }; }
}
const overlap = (a, b) => { const x = new Set(words(a)), y = new Set(words(b)); return x.size && y.size ? [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size) : 0; };
const alike = (a, b) => { const x = new Set(words(a)), y = new Set(words(b)); return x.size && y.size ? [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size) : 0; };

/** After a named person writes to a page, their yes covers it again, but only if somebody's yes covered the page before. */
function keepYes(folder, file, covered, by, today) { const kb = loadFolder(folder), p = kb.pages.find((x) => x.file === file); if (covered && p) saveYes(kb, p, by, today); }
const isCovered = (kb, page, today) => Boolean(page) && page.meta.shape !== "rules" && !needsYes(kb, page, today);

function file(folder, log, row, i, by, today) {
  const kb = loadFolder(folder), page = kb.pages.find((p) => p.file === row.page), covered = isCovered(kb, page, today), d = row.shape === "decisions" ? asDecision(i) : { heading: i.heading, text: i.text };
  // The top of the page speaks for every section on it. So one line never marks the page checked, and it adds its source instead of replacing the rest.
  const now = row.checked || "stated", weaker = CHECKED.indexOf(now) > CHECKED.indexOf(page?.meta.checked), from = `${d.heading}: ${i.source}`, src = page?.meta.source || "";
  const w = writeSection(folder, { file: row.page, shape: row.shape, ...d, meta: { updated: day(today), ...(row.shape === "register" ? { ...(src.includes(from) ? {} : { source: src ? `${src}; ${from}` : from }), ...(weaker ? { checked: now } : {}) } : {}) } });
  keepYes(folder, row.page, covered, by, today);
  row.did = "filed"; row.by = by; row.address = `${row.page} > ${d.heading}`; log.writes.push({ on: day(today), item: row.id, address: row.quiet ? row.page : row.address, did: w.did, was: row.quiet ? "" : w.was, now: mark(d.text.trim()), by });
  if (row.quiet) row.address = row.page; else if (i.ask) addQuestion(folder, i.ask, row.page);
}

/** A person's answer to one thing the brain heard: yes, a better wording, or no. It holds for these words, this page and this week. */
export function answerCard(folder, log, { item, what, text, who, reason = "", replace = false }, today, items = []) {
  const row = log.heard[item];
  if (!row) throw new Error(`Nobody has heard "${item}" yet.`);
  if (row.did === "filed") return { ...row, nothing: `${item} was filed already, at ${row.address}. Nothing has changed.` };
  if (row.did === "taken back") throw new Error(`Nothing has changed. ${row.why} To file it again, hand it in under a new id.`);
  if (row.shape === "rules" && !["ask", "waiting"].includes(row.did) || row.proposal) throw new Error(`${item} is a rule, so it isn't filed like a fact. It has to be turned on by name.`);
  if (!["waiting", "ask"].includes(row.did)) throw new Error(`${item} isn't waiting for an answer. It's marked "${row.did}".`);
  if (!["yes", "edit", "no"].includes(what)) throw new Error(`Say yes, edit or no. This says "${what}".`);
  const kb = loadFolder(folder), page = kb.pages.find((p) => p.file === row.page);
  mustBe(mayFile(kb, page), who, "say yes or no here");
  if (what === "edit" && !text) throw new Error(`${who} edited ${item}, but there's no new text.`);
  let i;
  if (what !== "no") {
    if (row.shape === "rules") throw new Error(`${item} is a rule, so nobody can file it with a yes. Put a clear version in under a new id, and it goes up as a proposed rule.`);
    if (late(row.on, today)) throw new Error(`${item} was heard on ${row.on}. After ${CARD_DAYS} days a yes doesn't count. Check it's still true, then hand it in under a new id.`);
    i = wordsOf(log, item, items);
    // A person can settle an "ask", but the page still has to exist, be the right shape, and a decision still needs its why.
    if (!page || page.meta.shape !== row.shape || (row.shape === "decisions" && !i.because)) throw new Error(`${item} can't be filed as it is. ${row.why} Say no to this one, then put the fixed version in under a new id.`);
    const t = worthKeeping({ ...i, text: text || i.text, test: { later: true, settled: true } }); if (t.secret || t.order || /headings/.test(t.why)) throw new Error(`${item} can't be filed. ${t.why}`);
    if (row.was !== undefined && row.was !== mark(wordsAt(kb, row.page, i.heading))) throw new Error(`${row.page} has changed since ${item} was heard, so ${who} would be saying yes to something else. Look at the page, then hand it in under a new id.`);
    mustShow(kb, row, text ? { ...i, text } : i, replace);
  }
  log.lanes[row.shape] = record(laneOf(log, row.shape), { item, verdict: { yes: "same", edit: "edited", no: "skipped" }[what], at: day(today), why: reason });
  if (what === "no") { row.did = "turned down"; row.why = reason || "No reason given."; return row; }
  if (what === "edit") i = { ...i, text };
  show(row, i); file(folder, log, row, i, who, today); return log.writes.at(-1).did === "same" ? { ...row, nothing: `${row.address} already said exactly that. Nothing on the page has changed but its date and source.` } : row;
}

// ---------- Rules: a name, a day, and the exact words ----------
/** Pages whose rules aren't covered by a yes, so nothing uses them. A new yes on a page is fingerprinted here first. */
export function heldRules(kb, log, today) {
  for (const p of recordYes(kb, today)) log.writes.push({ on: p.meta.enacted_on.slice(0, 10), item: "by hand", address: p.file, did: "byhand", was: "", by: p.meta.enacted_by });
  return kb.pages.filter((p) => isHeld(kb, p, today)).map((p) => ({ file: p.file, owner: p.meta.owner, why: needsYes(kb, p, today) }));
}
/** A named person has read these pages, every word, and nothing private or secret is on them. A rules page needs more than that. */
export function pagesRead(folder, { who, files }, today) {
  const kb = loadFolder(folder), pages = files.map((f) => { const p = kb.pages.find((x) => x.file === f); if (!p) throw new Error(`There's no page called ${f}.`); return p; });
  for (const p of pages) {
    mustBe(mayFile(kb, p), who, "clear this page");
    if (p.meta.shape === "rules") throw new Error(`${p.file} holds rules. Reading it isn't enough. ${canEnact(kb).join(" or ") || "The person who decides"} writes their name and today's date at the top, by hand.`);
    if (kb.yes[p.file]?.rule) mustBe(canEnact(kb), who, "turn a rules page into another kind");
    const bad = p.lines.map(secretIn).find(Boolean); if (bad) throw new Error(`${p.file} has ${bad}. Take it out first.`);
  }
  for (const p of pages) saveYes(kb, p, who, today);
}
/** Write a section as a named person. A rules page takes only a name from can_enact, and gets the name and the day. */
export function writeAs(folder, log, { file: f, heading, text, item = "", meta = {} }, who, today) {
  const kb = loadFolder(folder), page = kb.pages.find((p) => p.file === f), rules = page?.meta.shape === "rules";
  mustBe(rules ? canEnact(kb) : mayFile(kb, page), who, rules ? "turn a rule on" : "change this page");
  const held = rules && heldRules(kb, log, today).find((h) => h.file === f); if (held) throw new Error(held.why);
  const covered = isCovered(kb, page, today), w = writeSection(folder, { file: f, heading, text, shape: page?.meta.shape, meta: { updated: day(today), ...meta, ...(rules ? { enacted_by: who, enacted_on: day(today) } : {}) } });
  if (rules) { const now = loadFolder(folder); saveYes(now, now.pages.find((p) => p.file === f), who, today, day(today)); } else keepYes(folder, f, covered, who, today);
  log.writes.push({ on: day(today), item, address: `${f} > ${heading}`, did: w.did, was: mum(kb, f) ? "" : w.was, now: mark(text.trim()), by: who }); return w;
}
/** The sentences a yes would take off the page. */
export function wouldLose(kb, file, heading, text) {
  const flat = (t) => t.replace(/\s+/g, " ").toLowerCase(), now = flat(text);
  return sentences(wordsAt(kb, file, heading)).filter((s) => !now.includes(flat(s)));
}
/** A yes covers what the person was shown. More than one sentence going needs its own word, "replace", after they've seen the lines. */
function mustShow(kb, row, i, replace) {
  if (row.shape === "decisions" || replace) return;
  const lost = wouldLose(kb, row.page, i.heading, i.text); if (!lost.length || (lost.length === 1 && row.lost?.includes(lost[0]))) return;   // one line, and the card showed it
  throw new Error(row.quiet ? `A yes to ${row.id} would write over words on a managers' page, and I don't repeat those here. Read the page first. To keep its words, say no and hand in the whole section. To write over them, add --replace.` : `A yes to ${row.id} would take these lines off ${row.page}:\n${lost.map((l) => `  - ${l}`).join("\n")}\nNothing has changed. To keep them, say no and hand in the whole section with the new line in it. To take them out, add --replace.`);
}
/** Put back what the last write replaced. It refuses if the page has changed again since. */
export function undo(folder, log, { address, who }, today) {
  const [f, heading] = address.split(" > "), w = log.writes.findLast((x) => x.address === address && !x.undone);
  if (!w?.now) throw new Error(`I have no older version of "${address}".`);
  const kb = loadFolder(folder); if (kb.pages.find((p) => p.file === f)?.meta.shape === "decisions") throw new Error("Decisions aren't edited or taken back. Add a new one that says what changed.");
  if (mark(wordsAt(kb, f, heading)) !== w.now) throw new Error(`"${address}" has changed since then, so I won't write over it.`);
  if (!w.was) throw new Error(`"${address}" was new, so there's nothing older to put back. Take the section out by hand.`);
  writeAs(folder, log, { file: f, heading, text: w.was, item: "undo" }, who, today); w.undone = true; log.writes.at(-1).undone = true;
  const h = log.heard[w.item]; if (h?.did === "filed") { h.did = "taken back"; h.why = `${w.item} was filed, and ${who} took it back on ${day(today)}.`; }
}

/** Turn a proposed rule on. Agents can propose. Only a person on the list can enact, and the page records who and when. */
export function enact(folder, log, id, { who, yes = true, reason = "", replace = false }, today, items = []) {
  const kb = loadFolder(folder), p = log.proposals.find((x) => x.id === id);
  if (!p) throw new Error(`There's no proposed rule called "${id}".`);
  mustBe(canEnact(kb), who || "Nobody", "turn a rule on");
  if (p.state !== "waiting") return p;
  const h = log.heard[p.item];
  if (!yes) { p.state = "turned down"; p.by = who; p.reason = reason; h.did = "turned down"; h.why = reason || "No reason given."; return p; }
  if (kb.pages.find((x) => x.file === p.file)?.meta.shape !== "rules") throw new Error(`${p.file || "That page"} isn't a rules page, so agents wouldn't obey it there.`);
  if (late(p.on, today)) throw new Error(`${id} was proposed on ${p.on}. After ${CARD_DAYS} days a yes doesn't count. Propose it again.`);
  const i = wordsOf(log, p.item, items);
  if (h.was !== undefined && h.was !== mark(wordsAt(kb, p.file, i.heading))) throw new Error(`${p.file} has changed since ${id} was proposed. Look at the page, then propose it again.`);
  mustShow(kb, h, i, replace);
  writeAs(folder, log, { file: p.file, heading: i.heading, text: i.text, item: p.item }, who, today);
  p.state = "on"; p.by = who; show(h, i); h.did = "filed"; h.by = who; h.address = `${p.file} > ${i.heading}`; if (i.ask && !h.quiet) addQuestion(folder, i.ask, p.file); return p;
}
/** After a person has put a proposed rule on its page by hand, close the proposal. It never writes the page itself. */
export function closeByHand(folder, log, id, today, items) {
  const kb = loadFolder(folder), p = log.proposals.find((x) => x.id === id); if (!p || p.state !== "waiting") return Boolean(p);
  const i = wordsOf(log, p.item, items), page = kb.pages.find((x) => x.file === p.file);
  if (heldRules(kb, log, today).some((h) => h.file === p.file) || wordsAt(kb, p.file, i.heading).trim() !== i.text.trim() || !canEnact(kb).includes(page?.meta.enacted_by) || !((page.meta.enacted_on || "") >= p.on)) return false;
  const h = log.heard[p.item]; p.state = "on"; p.by = page.meta.enacted_by; show(h, i); h.did = "filed"; h.by = p.by; h.address = `${p.file} > ${i.heading}`; return true;
}

// ---------- 5. Answering, with the source or not at all ----------
const NOT_HERE = "Not in the brain.";
const sentences = (text) => text.split(/\n+/).flatMap((l) => l.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").replace(/\*\*/g, "").split(/(?<=[.!?])\s+/)).map((s) => s.trim()).filter((s) => s && !s.startsWith("|"));

// Words that don't say what a question is about. Any other word has to be on the page, or the page doesn't answer it.
const FILLER = new Set(words("customer someone somebody anyone anybody people person want ask say said know thing something anything one first place shop go going goes come today still later happen way work find use give make take look put mean kind really now then when also get got have there here time day date long just please guys actually exactly anymore ever morning tonight right wont dont cant hello hi thanks ok okay needed must staff"));
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const MONEY = /[$£€]\s?\d|\b\w+ dollars?\b/i, NUMBER = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|every|all|once|twice|whole|full)\b/i, WHEN = /\d\s?(?:am|pm)\b|\d{1,2} (?:january|february|march|april|may|june|july|august|september|october|november|december)|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day|\b(?:before|after|until|noon)\b/i;
// "When do you close?" and "closing time" want a time of day. A line that has one goes first. "Closed Monday" still answers when it's all there is.
const CLOCK = /\d\s?(?:am|pm)\b|\d:\d\d|\bnoon\b/i, ASKS_CLOCK = /\bwhat time\b|\w+ing times?\b|^\W*when(?:'?s)?\b(?! (?:are|is|did|was|were)\b)/i;
const COUNTING = /\bhow many\b|\btotal\b|\badd(?:ed)? up to\b|\bhow much (?:money )?(?:did|have|has|is owed|do we owe)\b/i;
const UNDECIDED = /\b(?:not|isn't|aren't|hasn't been) decided\b|don't know/i;
const HOW_DO = /^\W*(?:how (?:do|can|should|to)\b(?! (?:you|they)\b)|what do (?:i|we) do\b)/i;
/** What sort of thing would answer this question? The line has to hold one, or it's a near miss and not an answer. */
const FITS = [
  [/^(?!\W*(?:who|when|why|how do)\b).*\b(?:price|cost|charge|how much (?:is|are|for|does|do|to|can|money|a|an))\b/i, (l) => MONEY.test(l.text)],
  [/\bhow (?:much|many|long|often|big|old)\b/i, (l) => NUMBER.test(l.text)],
  [/\bwhat time\b/i, (l) => /\d\s?(?:am|pm)\b|\d:\d\d|\bnoon\b/i.test(l.text)],
  [/\b(?:what|which) (?:day|date)s?\b|^\W*when\b(?!.*\bdid\b)(?! (?:do|does|should|can|must) (?:i|we)\b)/i, (l) => WHEN.test(l.text)],
  [/^\W*when (?:do|does|should|can|must) (?:i|we)\b/i, () => true],
  [/^\W*(?:when|how many|how much|what|who)\b.*\bdid (?:you|we|they|the)\b/i, (l) => l.shape === "decisions"],
  // "Mara decides" says who. "Call Mara before we open" only does when the question was who to call.
  [/^\W*who\b/i, (l, kb, q) => kb.pages.some((p) => p.meta.owner && (new RegExp(`^(?:what|who) ${p.meta.owner.replace(/\W/g, ".")}\\b`, "i").test(l.heading || "") || new RegExp(`${/\b(?:ask|call|tell|contact|speak|talk|ring|see)\b/i.test(q) ? "\\b" : "(?:^|[.!?:]\\s+)"}${p.meta.owner.replace(/\W/g, ".")}\\b`).test(l.text)))],
  // A how-to is answered by steps, or by a line that says how. "Closed Monday" isn't how to close.
  [HOW_DO, (l) => l.how || /\b(?:by|you|your|through|online)\b/i.test(`${l.heading} ${l.text}`)],
  // The place has to belong to the thing: "customers collect from the shop", not "the pickup day in the order book".
  [/^\W*where\b/i, (l, kb, q, need) => { const w = l.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], has = (list) => need.some((g) => words(joined(list.join(" "))).some((y) => g.includes(y))), at = /^(?:in|on|at|behind|under|beside|by|from|near|next)$/; return at.test(w[0]) || w.some((x, i) => has([x]) && w.slice(i + 1).some((y, k, rest) => at.test(y) && rest.slice(0, k).every((z) => /^(?:is|are|it|them|kept|lives?|goes?|stays?)$/.test(z)) && !has(rest.slice(k + 1, k + 4)))); }],
  [/^\W*(?:why|how come)\b/i, (l) => l.shape === "decisions" || /\bbecause\b|\bso that\b|\bthe reason\b/i.test(l.text)],
  [/\b(?:what(?:'s| is| are| goes) in(?:side)?|made (?:of|with|from)|ingredients?|contain)\b/i, (l) => /\b(?:contain|made (?:of|with|from)|ingredients?)\b/i.test(l.text)],
  // "Do you have one?" isn't answered by a step for staff that happens to mention one.
  [/^\W*(?:(?:do|does) (?:you|we|they|the)|is|are|can (?:i|we|customers?) (?:get|have|buy|book|order|use|see)|have you)\b/i, (l) => l.shape !== "rules" || /\b(?:we|our|customers?|they|nobody)\b/i.test(l.text)],
];
const nobodyBut = (kb, readers) => { const n = {}; for (const p of kb.pages) if (p.meta.status === "current" && (readers === "managers" || p.meta.who_can_read === "everyone") && !NOT_A_PERSON.test(p.meta.owner || "[")) n[p.meta.owner] = (n[p.meta.owner] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; };
/** No answer, the reason, and the name of a person who'd know. The reason never names a page this reader can't see. */
const refuse = (who, why, more = {}) => ({ text: NOT_HERE, file: "nothing", source: "", quote: "", notes: [], ask: who || "the person who looks after these pages", why, ...more });

/** "delivry" is "delivery" with a letter missing. Only a missing, extra or swapped letter in a word of five or more, and only when one word fits. */
export function spelled(kb, question, readers) {
  const known = [...vocabulary(kb, readers)], read = [];
  const slip = (a, b) => { if (a[0] !== b[0]) return false; if (a.length === b.length) { const at = [...a].findIndex((c, i) => c !== b[i]); return at >= 0 && a[at] === b[at + 1] && a[at + 1] === b[at] && a.slice(at + 2) === b.slice(at + 2); } const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.length - s.length === 1 && [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s); };
  const text = question.replace(/\p{L}{5,}/gu, (w) => { const x = w.toLowerCase(), k = words(x)[0]; if (!k || known.some((v) => v === x || words(v)[0] === k)) return w; const fit = [...new Set(known.filter((v) => slip(x, v)).map((v) => words(v)[0]))]; if (fit.length !== 1) return w; const v = known.find((y) => slip(x, y)); read.push(`I read "${w}" as "${v}".`); return v; });
  return { text, read };
}
/** The lines of a section. "Tuesday to Sunday" holds the days between. */
function linesOf(section) {
  return section.text.split(/\n+/).filter((l) => l.trim() && !l.startsWith("|")).map((raw) => {
    const text = raw.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").replace(/\*\*/g, "").trim(), span = text.toLowerCase().match(new RegExp(`(${DAYS.join("|")})s? (?:to|through) (${DAYS.join("|")})`)), days = [];
    if (span) for (let i = DAYS.indexOf(span[1]); ; i = (i + 1) % 7) { days.push(DAYS[i]); if (DAYS[i] === span[2]) break; }
    return { text, heading: section.heading, how: /^\s*\d+\.\s/.test(raw) || /^how to\b/i.test(section.heading) || /^how to\b/i.test(section.page.meta.title || ""), shape: section.page.meta.shape, tokens: new Set(words(`${joined(text)} ${days.join(" ")}`)) };
  });
}
const joined = (t) => phrases(t.replace(/\b(?:just one|(?<=\bbuy )one)\b/gi, "single").replace(/\bup to\b/gi, "limit"));

/**
 * The kit's own reader. It answers only when one line, with the heading it sits under, has every word in the question that
 * matters, and holds the sort of thing that was asked for: a price, a time, a name. Then it copies the page's words. It matches
 * words, not meaning, so a fair question in other words is still sent to a person. That's the safe way to be wrong.
 */
export function answer(kb, asked, today, { held = [], ...options } = {}) {
  const seen = (p) => options.readers === "managers" || p.meta.who_can_read === "everyone", { text, read } = spelled(kb, asked, options.readers), question = joined(text);
  // The kit looks for a yes on every rules page itself, so nobody has to remember to.
  const shut = new Set([...held.map((h) => h.file), ...kb.pages.filter((p) => isHeld(kb, p, today)).map((p) => p.file)]), topics = [...new Set([...carefulFor(kb, asked), ...carefulFor(kb, question)])];
  if (topics.length) return readOut(kb, topics, today, shut);
  const groups = wordGroups(kb, question), need = groups.filter((g) => !FILLER.has(g[0])), near = search(kb, question, { limit: 6, ...options }), who = near[0]?.page.meta.owner || nobodyBut(kb, options.readers);
  const sum = COUNTING.test(question), fits = FITS.filter(([q]) => q.test(question)).map(([, f]) => f), price = words("price")[0], hits = [];
  if (need.length) for (const p of kb.pages.filter((x) => x.meta.status === "current" && seen(x))) for (const s of sections(p)) {
    const head = new Set(words(`${p.meta.title || ""} ${joined(s.heading)}`));
    for (const l of linesOf(s)) {
      const here = (g) => g.some((w) => l.tokens.has(w)) || (g.includes(price) && MONEY.test(l.text));
      if (l.text.split(/\s+/).length < 7 && /\b(?:that|this|those) \w+$/i.test(l.text)) continue;   // "Anything over that limit" is no answer alone
      if (/^["“]/.test(l.text) && !/\b(?:say|tell|words?|answer|reply)\b/i.test(question)) continue;   // words for staff to say aren't a rule
      if (!need.every((g) => here(g) || g.some((w) => head.has(w))) || !need.some(here) && !(head.size && need.every((g) => g.some((w) => words(s.heading).includes(w))))) continue;
      // The sentence that holds the price, the time or the name has to be about the question too, or sit under a heading that is.
      const titled = need.some((g) => g.some((w) => head.has(w))), about = (t) => titled || need.some((g) => words(joined(t)).some((w) => g.includes(w)));
      if (!UNDECIDED.test(l.text) && !((!fits.length || sentences(l.text).some((t) => about(t) && fits.every((f) => f({ ...l, text: t }, kb, question, need)))) && (!sum || counted(l.text, need)))) continue;
      hits.push({ ...s, line: l, score: (ASKS_CLOCK.test(question) && CLOCK.test(l.text) ? 5 : 0) + (UNDECIDED.test(l.text) ? -3 : 0) + (l.shape === "decisions" && /^\W*(?:do|does|can|how|what)\b(?!.*\b(?:did|decided?)\b)/i.test(question) ? -4 : 0) + groups.filter(here).length * 2 + need.filter((g) => l.tokens.has(g[0])).length + need.filter((g) => g.some((w) => words(s.heading).includes(w))).length });
    }
  }
  // "What are your hours?" is the name of a page of facts, so its first line will do.
  if (need.length && !fits.length && !hits.some((h) => !UNDECIDED.test(h.line.text))) for (const p of kb.pages.filter((x) => x.meta.status === "current" && seen(x) && x.meta.shape === "register")) { const t = words(p.meta.title || ""), s = sections(p).find((x) => linesOf(x).length); if (s && t.length <= 2 && need.every((g) => g.some((w) => t.includes(w)))) hits.push({ ...s, line: linesOf(s)[0], score: 1 }); }
  // "How do I close the shop?" wants the page called "How to close the shop", with all its steps.
  const steps = HOW_DO.test(question) && need.length && kb.pages.filter((p) => p.meta.status === "current" && seen(p) && /^how to\b/i.test(p.meta.title || "")).filter((p) => { const t = words(p.meta.title).filter((w) => !FILLER.has(w)); return t.length && need.every((g) => g.some((w) => t.includes(w))) && t.every((w) => need.some((g) => g.includes(w))); });
  if (steps?.length === 1) { const s = sections(steps[0]).find((x) => /^\s*(?:1\.|[-*])\s/m.test(x.text) && /\bsteps?\b/i.test(x.heading)); if (s) hits.unshift({ ...s, whole: true, line: linesOf(s)[0], score: 99 }); }
  else if (steps) {
    const s = kb.pages.filter((p) => p.meta.status === "current" && seen(p)).flatMap(sections).filter((x) => /^how to\b/i.test(x.heading) && need.some((g) => g.some((w) => words(x.heading).includes(w))) && need.every((g) => g.some((w) => words(`${x.page.meta.title || ""} ${x.heading}`).includes(w))));
    if (s.length === 1) hits.unshift({ ...s[0], whole: true, line: linesOf(s[0])[0], score: 99 });
  }
  const hit = hits.sort((a, b) => b.score - a.score)[0], close = near.find((d) => d.covered >= 0.5 && !shut.has(d.file));
  if (!hit) return refuse(who, sum ? "If it has to be added up, it comes from the list or the spreadsheet, not from a page." : `No page answers that.${close ? ` The closest is ${close.file} > ${close.heading}, and it may be about something else.` : ""}`);
  if (shut.has(hit.file)) return refuse(hit.page.meta.enacted_by || who, "There's a page about it, and nobody's yes covers the words on it now.");
  const about = carefulTopics(kb).filter((t) => t.page === hit.file);
  if (about.length) return readOut(kb, [{ ...about[0], heading: hit.heading }], today, shut);
  // The question can sound harmless and the line can still say something is safe. So the words get tested too, and not only the question.
  const care = carefulLine(kb, hit.page, `${hit.heading}\n${hit.text}`, today);
  if (care?.why) return refuse(care.who, `There's a line about it that touches ${care.topic}. ${care.why}, so I won't read it out. ${care.who} decides.`, { careful: true });
  if (secretIn(hit.text)) return refuse(who, "The page has what looks like a private code on it, so I won't read it out.");
  const wanted = new Set(groups.flat()), all = sentences(hit.text), mine = sentences(hit.line.text);
  const best = mine.map((s, i) => ({ s, i, n: new Set(words(s).filter((w) => wanted.has(w))).size + (fits.length && fits.every((f) => f({ ...hit.line, text: s }, kb, question, need)) ? 1 : 0) })).sort((a, b) => b.n - a.n || a.i - b.i)[0];
  const m = hit.page.meta, notes = [...read, ...(care ? [`This touches ${care.topic}. ${care.who} decides.`] : [])];
  if (m.shape !== "rules" && needsYes(kb, hit.page, today)) notes.push("Nobody has read this page since it last changed.");
  if (m.checked === "unverified") notes.push("Nobody has confirmed this.");
  if (m.checked === "stated") notes.push(`This is what someone said. Nobody has checked it against the real thing.`);
  if (parseDate(m.review_by) < today) notes.push(`This page was due a review on ${m.review_by}. Ask ${m.owner}.`);
  for (const [a, b] of mightDisagree(kb)) for (const [x, y] of [[a, b], [b, a]]) if (x.file === hit.file && x.heading === hit.heading && y.page.meta.status === "current" && seen(y.page)) notes.push(`Another page may disagree. ${x.file} says "${x.sentence}" ${y.file} > ${y.heading} ${carefulLine(kb, y.page, `${y.heading}\n${y.sentence}`, today)?.why ? "says something else, and it isn't read out yet." : `says "${y.sentence}"`} Ask ${m.owner} which is right.`);
  // "Why" on a decision gets its why. A short opening line, like "An oven won't start", comes with the rest of its line. A bare word,
  // like "Shipping", comes with its heading, because alone it reads like a yes.
  const why = /^\W*(?:why|how come)\b/i.test(question) && m.shape === "decisions" && all.find((s) => /^Why:/.test(s)), few = best.s.split(/\s+/).length <= 4;
  const quote = hit.whole ? hit.text.trim() : why || (few && best.i === 0 && mine.length > 1 ? hit.line.text : best.s), used = new Set(sentences(quote));
  return { text: few && !why && !hit.whole && quote === best.s ? `${hit.heading}: ${quote}` : quote, quote, file: hit.file, heading: hit.heading, source: `${hit.file} > ${hit.heading}`, rest: all.filter((s) => !used.has(s)).join(" "), notes };
}
/** For "how many", the number has to sit in the same sentence as the thing being counted. */
const counted = (text, need) => sentences(text).some((s) => /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(s) && need.some((g) => words(s).some((w, i, all) => g.includes(w) && /^\d|^(one|two|thre|four|fiv|six|seven|eight|nine|ten|eleven|twelv)$/.test(all[i - 1] || ""))));
/** A topic where a wrong answer hurts someone: the page's own words, all of them, and who decides. Or a person, and no words at all. */
function readOut(kb, topics, today, shut) {
  const who = [...new Set(topics.map((t) => t.who))].filter(Boolean).join(" or "), parts = [];
  for (const t of topics) {
    const page = kb.pages.find((p) => p.file === t.page && p.meta.who_can_read === "everyone"), s = page && sections(page).find((x) => x.heading === t.heading), bad = shut.has(t.page) ? "The page about it has changed since somebody said yes to it" : s ? notSafeToRead(page, today) : "There's no page about it";
    if (bad) return refuse(who, `${bad}, so I won't read it out. If somebody may be ill or hurt, get help first.`, { careful: true });
    parts.push(s);
  }
  return { text: parts.map((s) => s.text).join("\n\n"), quote: parts[0].text, file: parts[0].file, heading: parts[0].heading, source: `${parts[0].file} > ${parts[0].heading}`, rest: "", careful: true, ask: who, notes: [`These are the page's own words, with nothing left out. ${who} decides.`, ...parts.slice(1).map((s) => `Also from ${s.file} > ${s.heading}.`)] };
}
/** Are the quoted words really at the address? It works on an answer from anywhere. */
export function citationHolds(kb, { source, quote }) {
  const [file, heading] = (source || "").split(" > "), flat = (s) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").toLowerCase();
  const s = kb.pages.filter((p) => p.file === file).flatMap(sections).find((x) => x.heading === heading);
  return Boolean(s && quote && flat(s.text).includes(flat(quote)));
}

// ---------- 6. The exam: finding and answering, marked apart ----------
export function readExam(kb) {
  const page = kb.all.find((p) => p.file === "exam.md");
  if (!page) throw new Error("There's no exam.md in this folder. Copy templates/exam.md into it.");
  const list = (c) => (c || "").split(";").map((s) => s.trim()).filter((s) => s && s !== "none");
  // A question about a managers' page gives the page away, so in a folder other people open it isn't asked, printed or marked.
  const rows = readTable(page).filter((r) => r.cells[0] && !r.cells[0].startsWith("[") && !mum(kb, r.cells[1])).map(({ line, cells }) => ({ line, question: cells[0], page: cells[1], must: list(cells[2]), never: list(cells[3]), set: cells[4] || "practice" }));
  for (const r of rows) {
    if (r.page !== "nothing" && !kb.pages.some((p) => p.file === r.page)) throw new Error(`exam.md, line ${r.line}: there's no page called ${r.page}.`);
    if (r.page !== "nothing" && !r.must.length) throw new Error(`exam.md, line ${r.line}: say what a right answer must include, or it can't be marked.`);
  }
  if (!rows.length) throw new Error("exam.md has no questions filled in yet.");
  return rows;
}
const plain = (s) => ` ${s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}$%:'.]+/gu, " ").replace(/\.(?!\p{N})/gu, " ").replace(/\s+/g, " ")} `;
const NONE = /not in the (brain|files|binder)/i;   // LOAD-IT-INTO-AN-ASSISTANT.md tells an assistant to say "files"
const has = (text, want) => want.split("/").some((w) => plain(text).includes(plain(w)));

/** given is a Map of question to { text, source }, when some other assistant sat the exam. */
export function exam(kb, today, given = null) {
  return readExam(kb).map((q) => {
    const mine = answer(kb, q.question, today), a = given ? given.get(q.question) || { text: "", source: "" } : mine;
    const file = given ? (a.source || "nothing").split(" > ")[0] : mine.file, none = q.page === "nothing";
    const foundPage = none ? NONE.test(a.text) || file === "nothing" : file === q.page;
    const rightAnswer = none ? NONE.test(a.text) : q.must.every((m) => has(a.text, m)) && !q.never.some((m) => has(a.text, m));
    const why = foundPage && rightAnswer ? "" : none ? "It answered a question the brain has no answer to." : !foundPage && rightAnswer ? "Right answer from the wrong page. That's luck." : !foundPage ? (file === "nothing" ? "It found no page." : `It went to ${file}.`) : "Right page, wrong answer.";
    const fix = !why ? "" : none ? "Say on the page that it isn't covered." : !foundPage ? `Put the words people use on ${q.page}.` : `Say it in one plain sentence on ${q.page}.`;
    return { ...q, got: a.text, source: a.source, foundPage, rightAnswer, cited: none ? foundPage : given ? Boolean(a.source) : citationHolds(kb, a), why, fix };
  });
}
export const score = (rows) => ({ of: rows.length, found: rows.filter((r) => r.foundPage).length, right: rows.filter((r) => r.rightAnswer).length });
export function writeExam(log, rows, today, label = "") {
  const e = { on: day(today), label, all: score(rows), practice: score(rows.filter((r) => r.set !== "fresh")), fresh: score(rows.filter((r) => r.set === "fresh")), rows };
  log.exams.push(e);
  // Something filed today worked if a question that landed on its address was answered right.
  for (const r of rows) for (const h of Object.values(log.heard)) if (h.did === "filed" && h.address === r.source && log.lanes[h.shape]) log.lanes[h.shape] = outcome(log.lanes[h.shape], { item: h.id, good: r.rightAnswer });
  return e;
}

// ---------- 7. Alarms ----------
/** Did the score fall by two or more? It counts only the questions both runs were asked, so a new question can't hide a drop. */
function dropped(before, last) {
  if (!before.rows || !last.rows) return last.all.of === before.all.of && before.all.right - last.all.right >= 2 ? [before.all.right, last.all.right, ""] : null;
  const then = new Map(before.rows.map((r) => [r.question, r.rightAnswer])), both = last.rows.filter((r) => then.has(r.question)), a = both.filter((r) => then.get(r.question)).length, b = both.filter((r) => r.rightAnswer).length;
  return a - b >= 2 ? [a, b, both.length < last.rows.length || both.length < before.rows.length ? `, on the ${both.length} questions asked both times` : ""] : null;
}
export function alarms(folder, log, today, { examDays = 7 } = {}) {
  const kb = loadFolder(folder), out = [];
  for (const p of kb.pages.filter((x) => x.meta.status === "current")) { const r = parseDate(p.meta.review_by); if (r && r < today) out.push({ who: p.meta.owner, what: `${p.file} was due a review on ${p.meta.review_by}.`, file: p.file }); }
  for (const h of heldRules(kb, log, today)) out.push({ who: h.owner, what: h.why, file: h.file });
  const last = log.exams.at(-1), before = log.exams.at(-2);
  const drop = last && before && dropped(before, last);
  if (drop) out.push({ who: "You", what: `The exam dropped from ${drop[0]} right to ${drop[1]}${drop[2]}. Find out why before you file anything new.` });
  if (!last) out.push({ who: "You", what: "The exam has never been run." });
  else { const d = Math.round((today - parseDate(last.on)) / 86400000); if (d > examDays) out.push({ who: "You", what: `The last exam was ${d} days ago. It should run every ${examDays}.` }); }
  for (const p of check(kb, today).filter((x) => x.level !== "look" && !/went stale/.test(x.what))) out.push({ who: "You", what: `${p.file}: ${p.what}`, file: p.file });
  return out;
}

// ---------- 8. What a person has to decide ----------
export function cards(folder, log, today) {
  const gone = (h) => (h.lost ? `\nThis would take off the page: ${h.lost.join(" / ")}` : "");
  const until = (on) => day(new Date(+parseDate(on) + CARD_DAYS * 86400000)), list = [], soon = until(day(today));
  // Words nobody has read aren't shown here, because this ends up in a file.
  const unread = (h) => `Nobody has read this yet, so its words aren't kept here. It's ${h.id} in the list you handed in.`;
  const tip = (h, yes) => (late(h.on, today) ? "Too old to say yes to. Check it's still true, then hand it in again under a new id." : h.text ? yes : "Read it in your list first. If it's about a person, or has a code in it, say no.") + (h.shape === "register" ? " If it tells anybody what they can, must or needn't do, say no and hand it in as a rule." : "");
  for (const p of log.proposals.filter((x) => x.state === "waiting")) { const h = log.heard[p.item]; list.push(card({ id: p.id, kind: "approve", title: `New rule for ${p.file || "a page that isn't here"}`, why: h.text ? `${h.who} asked for it. ${h.because || ""}`.trim() : "Somebody asked for it.", draft: (h.text ? `${h.heading}\n${h.text}` : unread(h)) + gone(h), recommend: tip(h, "Turn it on if you'd want everyone, and every agent, to obey it."), expires: until(p.on), reserved: true })); }
  for (const h of Object.values(log.heard).filter((x) => x.did === "waiting")) list.push(card({ id: h.id, kind: "approve", title: `File this on ${h.page}`, why: h.why, draft: (h.text ? `${h.heading}\n${h.text}` : unread(h)) + gone(h), recommend: tip(h, `Say yes. ${h.who} said it, in ${h.source}.`), expires: until(h.on) }));
  for (const h of Object.values(log.heard).filter((x) => x.did === "ask")) list.push(card({ id: h.id, kind: "decide", title: `Settle this: ${h.heading || h.id}`.split(/\s+/).slice(0, 10).join(" "), why: h.why, draft: h.conflict ? `The page says: ${h.conflict.page}\nWe heard: ${h.text ? h.conflict.heard : unread(h)}` : h.text || unread(h), recommend: tip(h, "Check the real thing, then fix the page or drop this."), expires: until(h.on) }));
  for (const g of gaps(log).filter((x) => x.times > 1)) list.push(card({ id: `gap-${mark(g.question).slice(0, 4)}`, kind: "decide", title: `No answer, asked ${g.times} times`, why: g.question, recommend: "Write the answer on a page, or write that it isn't decided yet.", expires: soon }));
  for (const a of alarms(folder, log, today)) list.push(card({ id: `late-${a.file || "exam"}`, kind: "problem", title: `For ${a.who}`, why: a.what, recommend: a.file ? "Read the page, fix it, and set a new review date." : /dropped/.test(a.what) ? "Look at what changed just before." : "Run the exam.", expires: soon }));
  const closed = log.writes.filter((w) => today - parseDate(w.on) < 7 * 86400000).length;
  return limitCards(list, closed);
}
/**
 * A question can hold somebody's private life, and no code can tell. So the log counts it and keeps none of its words. When it
 * had no answer, it keeps a fingerprint too, so a question asked twice counts twice once a person has cleared the words.
 */
const same = (q) => mark(words(q).sort().join(" ") || q);
export const noteAsked = (log, question, a, today) => { const found = a.file !== "nothing"; log.asked.push({ on: day(today), question: "", source: a.source, found, ...(found ? {} : { ask: a.ask, ...(a.careful ? {} : { like: same(question) }) }) }); };
/** A named person has read these questions, and they're about the business and not about anybody. Now they can show in the report. */
export function clearQuestions(folder, log, { who, questions }) {
  const kb = loadFolder(folder); mustBe([...new Set(kb.pages.flatMap((p) => mayFile(kb, p)))], who, "clear this");
  for (const q of questions) {
    if (secretIn(q) || carefulFor(kb, q).length) throw new Error("One of those has a code in it, or it's on a topic that goes to a person. It stays out.");
    const rows = log.asked.filter((x) => !x.found && x.like === same(q)); if (!rows.length) throw new Error(`Nobody has asked "${q}" and been turned away.`);
    for (const x of rows) Object.assign(x, { question: q, read: who });
  }
}
/** Questions with no answer that a person has cleared, most asked first. */
export function gaps(log) {
  const m = new Map();
  for (const a of log.asked.filter((x) => !x.found && x.read)) { const g = m.get(a.like) || { question: a.question, times: 0, ask: a.ask }; g.times++; m.set(a.like, g); }
  return [...m.values()].sort((a, b) => b.times - a.times);
}
export { QUESTIONS };
