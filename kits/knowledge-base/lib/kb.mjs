// The working parts of the knowledge base checker. No packages, no network.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const KEY_FACTS = "key-facts.md";
export const QUESTIONS = "questions.md";
export const INDEX = "INDEX.md";
export const YES = "approvals.json";
const NOT_PAGES = new Set([KEY_FACTS, QUESTIONS, INDEX, "exam.md"]);
const STATUSES = ["current", "draft", "retired"];
const READERS = ["everyone", "managers"];
export const SHAPES = ["decisions", "register", "rules"];
export const CHECKED = ["verified", "stated", "unverified"];
const DAY = 86400000;

// ---------- Reading files ----------

// A page starts with a block between two lines of ---. Each line in it is "name: value".
export function readFrontMatter(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[0].trim() !== "---") return { meta: {}, lines, bodyStart: 0 };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end === -1) return { meta: {}, lines, bodyStart: 0, unclosed: true };
  const meta = {};
  for (const line of lines.slice(1, end)) {
    const m = line.match(/^([a-z_]+):\s*(.*)$/i);
    if (m) meta[m[1].toLowerCase()] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  if (meta.shape) meta.shape = meta.shape.toLowerCase();
  return { meta, lines, bodyStart: end + 1 };
}

export function loadFolder(folder) {
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    throw new Error(`I can't find a folder called "${folder}". Run this from the folder that holds kb.mjs.`);
  }
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) files.push(full);
    }
  };
  walk(folder);
  files.sort();
  let settings = {};
  const settingsFile = path.join(folder, "kb.json");
  if (fs.existsSync(settingsFile)) {
    try { settings = JSON.parse(fs.readFileSync(settingsFile, "utf8")); }
    catch (e) { throw new Error(`kb.json isn't valid JSON: ${e.message}. A missing comma or quote mark is the usual cause.`); }
  }
  const all = files.map((full) => {
    const file = path.relative(folder, full).split(path.sep).join("/");
    return { file, ...readFrontMatter(fs.readFileSync(full, "utf8")) };
  });
  let yes = {};
  const yesFile = path.join(folder, YES);
  if (fs.existsSync(yesFile)) {
    try { yes = JSON.parse(fs.readFileSync(yesFile, "utf8")); }
    catch (e) { throw new Error(`${YES} can't be read: ${e.message}. Restore it from a copy, or delete it and have each page read again.`); }
  }
  return {
    folder, settings, yes, all,
    pages: all.filter((p) => !NOT_PAGES.has(p.file)),
    keyFacts: all.find((p) => p.file === KEY_FACTS),
    questions: all.find((p) => p.file === QUESTIONS),
  };
}

// ---------- A yes belongs to exact words ----------

/** A person's name, and not a job, a group or a program. */
export const NOT_A_PERSON = /^\[|\bAI\b|\b([Aa]ssistant|[Aa]gent|[Bb]ot|Claude Code|ChatGPT|GPT|Gemini|Copilot|Codex|[Ss]ystem|[Ss]cript|[Ee]veryone|[Tt]eam|[Ss]taff|[Bb]oss|[Oo]wner)\b/;
export const canEnact = (kb) => (kb.settings.can_enact || []).filter((n) => n && !NOT_A_PERSON.test(n));
export const YES_DAYS = 7;   // a yes is about today. After this, somebody has to look again
/** The fingerprint of everything on a page that a reader is told: its words, its title, its owner, and who may read it. */
export const pageMark = (p) => createHash("sha256").update(JSON.stringify([p.meta.title, p.meta.owner, p.meta.who_can_read, p.meta.shape, p.meta.checked, p.lines.slice(p.bodyStart).join("\n").trim()])).digest("hex").slice(0, 16);
/** A rules page whose top holds a new yes: a name on the list and a date from this week, newer than the last yes on record. */
function newYes(kb, p, today) {
  const on = String(p.meta.enacted_on || ""), d = parseDate(on.slice(0, 10));
  return p.meta.shape === "rules" && canEnact(kb).includes(p.meta.enacted_by) && d && d <= today && (today - d) / DAY <= YES_DAYS && on > (kb.yes[p.file]?.rule || "");
}
/** Rules, and any page that doesn't clearly say it's something else. If the kit can't tell, it treats the page as rules. */
const mayRule = (p) => !["register", "decisions"].includes(p.meta.shape);
/** Why no named person's yes covers the words on this page now, or "" when one does. */
export function needsYes(kb, p, today) {
  const was = kb.yes[p.file];
  if ((was?.mark === pageMark(p) && !(p.meta.shape !== "rules" && mayRule(p))) || newYes(kb, p, today)) return "";
  if (mayRule(p) && p.meta.shape !== "rules") return `${p.file} doesn't say what kind of page it is, so there may be rules on it that nobody said yes to. It isn't used until its shape is ${SHAPES.join(", or ")}.`;
  if (p.meta.shape === "rules" || was?.rule) return was ? `${p.file} has changed since ${was.by} said yes to it on ${was.on}. It isn't used until they read it and write a new enacted_on date.` : `There's no record of anybody saying yes to the words on ${p.file}. It isn't used until somebody who can turn rules on reads it and writes their name and today's date at the top.`;
  return was ? `${p.file} has changed since ${was.by} read it on ${was.on}.` : `Nobody has said they've read ${p.file}.`;
}
export const isHeld = (kb, p, today) => (mayRule(p) || Boolean(kb.yes[p.file]?.rule) || carefulTopics(kb).some((t) => t.page === p.file)) && p.meta.status === "current" && Boolean(needsYes(kb, p, today));
export function saveYes(kb, p, by, today, rule = "") {
  kb.yes[p.file] = { mark: pageMark(p), by, on: today.toISOString().slice(0, 10), ...(rule ? { rule } : {}) };
  const f = path.join(kb.folder, YES); fs.writeFileSync(`${f}.new`, `${JSON.stringify(kb.yes, null, 1)}\n`); fs.renameSync(`${f}.new`, f);
}
/** Fingerprint each new yes the first time it's seen, so the words can't change under it afterwards. Returns the pages. */
export function recordYes(kb, today) {
  const fresh = kb.pages.filter((p) => p.meta.status === "current" && kb.yes[p.file]?.mark !== pageMark(p) && newYes(kb, p, today));
  for (const p of fresh) saveYes(kb, p, p.meta.enacted_by, parseDate(p.meta.enacted_on.slice(0, 10)), p.meta.enacted_on);
  return fresh;
}

// A real calendar date written 2026-12-24. Returns null for anything else, including 2026-02-31.
export function parseDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(+d) || d.toISOString().slice(0, 10) !== s ? null : d;
}

export function todayFor(kb, override) {
  const given = override || kb.settings.pretend_today;
  if (given) {
    const d = parseDate(given);
    if (!d) throw new Error(`"${given}" isn't a date I can read. Write it like 2026-12-24.`);
    return d;
  }
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

// Rows of the first Markdown table in a file, as lists of cells, without the header.
export function readTable(page) {
  const rows = [];
  let inTable = false;
  for (let i = page.bodyStart; i < page.lines.length; i++) {
    const line = page.lines[i].trim();
    if (!line.startsWith("|")) { if (inTable) break; continue; }
    inTable = true;
    rows.push({ line: i + 1, cells: line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()) });
  }
  return rows.slice(2);
}

// Lines of a page that are text, with their line numbers. Code samples are skipped.
function textLines(page) {
  const out = [];
  let fenced = false;
  for (let i = page.bodyStart; i < page.lines.length; i++) {
    const text = page.lines[i];
    if (/^\s*(```|~~~)/.test(text)) { fenced = !fenced; continue; }
    if (!fenced) out.push({ text, line: i + 1 });
  }
  return out;
}

// The address a heading gets when you link to it: "Holiday orders" becomes #holiday-orders.
export const slug = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

export function sections(page) {
  const out = [];
  let current = { heading: page.meta.title || page.file, line: page.bodyStart + 1, text: [] };
  for (const { text, line } of textLines(page)) {
    const m = text.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (m) {
      if (current.text.some((t) => t.trim())) out.push(current);
      current = { heading: m[1], line, text: [] };
    } else current.text.push(text);
  }
  if (current.text.some((t) => t.trim())) out.push(current);
  return out.map((s) => ({ ...s, file: page.file, page, text: s.text.join("\n").trim() }));
}

// ---------- Key facts ----------

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const DAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const COUNT = `\\d[\\d,]*(?:\\.\\d+)?|${Object.keys(NUMBER_WORDS).join("|")}`;
const asNumber = (s) => Number(NUMBER_WORDS[s.toLowerCase()] ?? s.replace(/,/g, ""));

const KINDS = {
  money: (t) => [
    ...[...t.matchAll(/([$£€])\s?(\d[\d,]*(?:\.\d+)?)/g)].map((m) => m[1] + asNumber(m[2])),
    ...[...t.matchAll(new RegExp(`\\b(${COUNT})\\s+dollars?\\b(?:\\s+(?:and\\s+)?(${COUNT})\\b(?!\\s+[a-z]))?`, "gi"))].map((m) => `$${asNumber(m[1]) + (m[2] && asNumber(m[2]) < 100 ? asNumber(m[2]) / 100 : 0)}`),
  ],
  percent: (t) => [...t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(?:%|percent\b)/gi)].map((m) => `${asNumber(m[1])}%`),
  time: (t) => [...t.matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm)\b/gi)].map((m) => `${Number(m[1])}${m[2] && m[2] !== "00" ? `:${m[2]}` : ""}${m[3].toLowerCase()}`),
  date: (t) => [
    ...[...t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\b`, "gi"))].map((m) => `${Number(m[1])} ${m[2].toLowerCase()}`),
    ...[...t.matchAll(new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi"))].map((m) => `${Number(m[2])} ${m[1].toLowerCase()}`),
  ],
  weekday: (t) => [...t.matchAll(new RegExp(`\\b(${DAYS})s?\\b`, "gi"))].map((m) => m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()),
};

// Works out what sort of value a fact is, and returns a function that finds values of the same sort.
export function finderFor(value) {
  for (const [kind, find] of Object.entries(KINDS)) {
    const found = [...new Set(find(value))];
    if (found.length) return { kind, find, values: found };
  }
  const m = value.match(new RegExp(`^(${COUNT})\\s+([a-z]+)$`, "i"));
  if (m) {
    const unit = m[2].toLowerCase().replace(/s$/, "");
    const re = new RegExp(`\\b(${COUNT})[\\s-]+(?:[a-z]+\\s+)?${unit}s?\\b`, "gi");
    const find = (t) => [...t.matchAll(re)].map((x) => `${asNumber(x[1])} ${unit}`);
    return { kind: `number of ${unit}s`, find, values: find(value) };
  }
  return null;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const list = (cell) => (cell || "").split(",").map((s) => s.trim()).filter((s) => s && !/^(none|-)$/i.test(s));

const matching = (phrases) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${phrases.map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`, "iu");

export function readFacts(kb) {
  if (!kb.keyFacts) return [];
  return readTable(kb.keyFacts).filter((r) => r.cells[0]).map(({ line, cells }) => ({
    line, name: cells[0], value: cells[1] || "", phrases: list(cells[2]), home: cells[3] || "", alsoFine: list(cells[4]),
  }));
}

export function checkFacts(kb, add) {
  if (!kb.keyFacts) {
    add("look", KEY_FACTS, 1, "There's no key-facts.md, so I can't look for pages that disagree.", "Copy templates/key-facts.md into this folder.");
    return;
  }
  const known = readFacts(kb).filter((f) => finderFor(f.value) && f.phrases.length).map((f) => { const x = finderFor(f.value); return { matcher: matching(f.phrases), allowed: new Set([...x.values, ...f.alsoFine.flatMap((v) => x.find(v))]) }; });
  for (const fact of readFacts(kb)) {
    const where = [KEY_FACTS, fact.line];
    if (/^\[.*\]$|^$/.test(fact.value)) { add("look", ...where, `"${fact.name}" has no value yet.`, "Fill it in, or delete the row."); continue; }
    const finder = finderFor(fact.value);
    if (!finder) { add("look", ...where, `"${fact.name}" is written in words ("${fact.value}"), so I can't compare it by machine.`, "Read those pages yourself, or give it a price, time, date, weekday or counted number."); continue; }
    if (finder.values.length > 1) { add("stop", ...where, `"${fact.name}" holds more than one value (${finder.values.join(", ")}).`, "Give each value its own row."); continue; }
    if (!fact.phrases.length) { add("stop", ...where, `"${fact.name}" has no words to look for.`, 'Fill in the third column, for example "sourdough loaf".'); continue; }
    const allowed = new Set([...finder.values, ...fact.alsoFine.flatMap((v) => finder.find(v))]);
    const matcher = matching(fact.phrases);
    let homeSaysIt = false;
    for (const page of kb.pages) {
      if (page.meta.status === "retired") continue;
      for (const { text, line } of textLines(page)) {
        for (const sentence of text.replace(/\*\*|__|`/g, "").split(/(?<=[.!?])\s+/)) {
          if (!matcher.test(sentence)) continue;
          const found = [...new Set(finder.find(sentence))];
          if (!found.length) continue;
          if (page.file === fact.home && found.includes(finder.values[0])) homeSaysIt = true;
          const extra = found.find((v) => !allowed.has(v) && !known.some((k) => k.matcher.test(sentence) && k.allowed.has(v)));
          if (found.some((v) => allowed.has(v))) { if (extra) add("look", page.file, line, `This gives ${found.join(" and ")} for "${fact.name}", and key-facts.md only says ${fact.value}: "${sentence.trim()}"`, "Read it. If both numbers are right, say what each one is for."); }
          else {
            add("stop", page.file, line, `"${fact.name}" is ${fact.value} in key-facts.md, but this says ${found.join(" and ")}: "${sentence.trim()}"`, `Decide which is right. The page that owns this fact is ${fact.home || "not named"}.`);
          }
        }
      }
    }
    const home = kb.pages.find((p) => p.file === fact.home);
    if (!home) add("stop", ...where, `"${fact.name}" names "${fact.home}" as its home page, and that page isn't here.`, "Fix the file name in the fourth column.");
    else if (!homeSaysIt) add("stop", ...where, `${fact.home} is meant to state "${fact.name}", but I can't find ${fact.value} there next to: ${fact.phrases.join(", ")}.`, "Write the fact on that page, or change the words to look for.");
  }
}

// ---------- The check ----------

export const SECRETS = [
  [/\b(password|passcode|door code|alarm code|pin)\s*(is|:|=)\s*(?!\[|ask\b|in\b|kept\b|with\b|held\b|not\b|never\b)\S+/i, "what looks like a password or code"],
  [/\b(?:password|passcode|pin|(?:door|alarm|gate|safe|lock|entry|till|wi-?fi|access|security)\s+(?:code|combination|number|key))\b[^.\n]{0,20}\d/i, "what looks like a password or code"],
  [/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/, "what looks like a bank account number"],
  [/\b(?:account|sort code|routing)\b[^.\n]{0,25}\d{4,}|(?<![\d-])\d{2}-\d{2}-\d{2}(?![\d-])/i, "what looks like a bank or lock number"],
  [/\b(sk|pk|rk)[-_](live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}/, "what looks like an API key"],
  [/\bAKIA[0-9A-Z]{16}\b/, "what looks like a cloud access key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\b\d{3}-\d{2}-\d{4}\b/, "what looks like a US Social Security number"],
  [/\b(?:\d{4}[ -]){3}\d{4}\b/, "what looks like a card number"],
];

// Words people use near a way in, and what a code looks like when nobody calls it one. The first list can't be complete. That's
// why a page also needs a named person to read it before it goes in the upload.
const WAY_IN = /\b(?:pass\w*|pwd?|pin|log ?-?ins?|log in|combo\w*|combination|wi-?fi|safe|alarm|unlock\w*|punch|door|gate|locks?|locker|keypad|key|code|hash|star|bank|acct|account|sort\w*|card|user(?:name)?|till|back way|get in(?:to)?|gets you in)\b/i;
const SOMETHING = /\S*(?:[a-z][^\s/]*\d|\d[^\s/]*[a-z])\S*/gi;
/** A number this kit can't name, or a word mixed with digits. It takes out prices, dates, times, lengths and counts first. */
export function oddNumber(line, strict = false) {
  let t = line.replace(/\]\([^)]*\)|https?:\/\/\S+/g, " ").replace(/^\s*\d+[.)]\s/, " ").replace(/[$£€]\s?\d[\d,]*(?:\.\d+)?|\d[\d,.]*\s?(?:%|percent\b)/gi, " ").replace(/\d{4}-\d{2}-\d{2}/g, " ")
    .replace(/\b\d{1,2}(?:[:.]\d{2})?\s?(?:am|pm)\b|\b\d{1,2}:\d{2}\b/gi, " ").replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\b|\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, "gi"), " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)\b/gi, " ").replace(/\b(?:call|ring|dial|phone)\s+(?:911|999|112|000)\b/gi, " ").replace(/\b\d{1,3}\s?(?:kg|g|ml|l|cm|mm|m|in|ft|lb|oz|c|f|minutes?|hours?|days?|weeks?|months?|years?)\b/gi, " ").replace(new RegExp(`\\b(?:${COUNT})\\s+dollars?\\b`, "gi"), " ");
  t = t.replace(/\b(in|since|until|from|by|of) (?:19|20)\d\d\b/gi, " ");
  if (!strict) t = t.replace(/\b(?:19|20)\d\d\b/g, " ").replace(/\b\d[\d,]*\s+(?:[a-z]+\s)?[a-z]{3,}s\b/gi, " ");
  const mixed = (t.match(SOMETHING) || []).find((w) => w.length > 4), runs = t.match(/\d+/g) || [], spoken = t.match(/\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double)[\s,-]+){2,}(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/i);
  return mixed || runs.find((x) => x.length >= (strict ? 3 : 4)) || (runs.length >= 3 && runs.join(" ")) || spoken?.[0] || "";
}
/** What kind of private code this text seems to hold, or "". */
export const secretIn = (text) => SECRETS.find(([re]) => re.test(text))?.[1] || (String(text).split("\n").some((l) => WAY_IN.test(l) && oddNumber(l, true)) ? "a number or a code beside a word like key, safe, login or card" : "");

export function check(kb, today) {
  const problems = [];
  const add = (level, file, line, what, fix) => problems.push({ level, file, line, what, fix });
  const byFile = new Map(kb.all.map((p) => [p.file, p]));
  if (!kb.pages.length) add("stop", kb.folder, 1, "There are no pages in this folder.", "Copy a file from templates/ into it.");

  for (const page of kb.pages) {
    const { meta, file } = page;
    if (page.unclosed) { add("stop", file, 1, "The block at the top starts with --- but never ends.", "Add a second line of --- under the last setting."); continue; }
    if (!meta.title) add("stop", file, 1, "This page has no title.", "Add a line at the top: title: Our refund policy");
    if (!meta.owner || /^\[/.test(meta.owner)) add("stop", file, 1, "Nobody owns this page.", "Add a line at the top: owner: and one person's name.");
    if (!STATUSES.includes(meta.status)) add("stop", file, 1, `The status is "${meta.status || "missing"}".`, `Use one of: ${STATUSES.join(", ")}.`);
    if (!READERS.includes(meta.who_can_read)) add("stop", file, 1, `who_can_read is "${meta.who_can_read || "missing"}".`, `Use one of: ${READERS.join(", ")}.`);
    const updated = parseDate(meta.updated);
    const review = parseDate(meta.review_by);
    if (!updated) add("stop", file, 1, `The updated date is "${meta.updated || "missing"}".`, "Write it like 2026-12-24.");
    else if (updated > today) add("stop", file, 1, `The updated date, ${meta.updated}, is in the future.`, "Use the day someone last read and fixed the page.");
    if (meta.status !== "retired") {
      if (!review) add("stop", file, 1, `The review_by date is "${meta.review_by || "missing"}".`, "Write it like 2026-12-24.");
      else {
        const days = Math.round((review - today) / DAY);
        if (days < 0) add("stop", file, 1, `This page went stale ${-days} ${days === -1 ? "day" : "days"} ago.`, `Ask ${meta.owner || "the owner"} to read it, fix it, and set new updated and review_by dates.`);
        else if (days <= 14) add("look", file, 1, `This page needs a review in ${days} ${days === 1 ? "day" : "days"}.`, `Tell ${meta.owner || "the owner"}.`);
      }
      if (meta.status === "draft") add("look", file, 1, "This page is still a draft.", "Finish it, or keep it out of the assistant's files. The bundle command leaves drafts out.");
      if (meta.status === "current") {
        const blank = textLines(page).find((l) => /\[[A-Z][A-Z' ,/-]{2,}[^\]]*\](?!\()/.test(l.text));
        if (blank) add("stop", file, blank.line, "This page is marked current, but a blank from the template is still here.", "Fill in the words in [BRACKETS], or delete the line.");
      }
      const words = page.lines.slice(page.bodyStart).join(" ").split(/\s+/).filter(Boolean).length;
      if (words > 1500) add("look", file, 1, `This page is ${words} words long.`, "Split it, so that each page has one job.");
    }
  }

  for (const page of kb.pages) if (page.meta.status !== "retired" && !page.unclosed) checkShape(kb, page, add);
  for (const page of kb.pages) if (!page.unclosed && (page.meta.shape || carefulTopics(kb).some((t) => t.page === page.file)) && isHeld(kb, page, today)) add("stop", page.file, 1, needsYes(kb, page, today), page.meta.shape === "rules" ? "Show the page to the person who decides. They change the date by hand. Nobody else does it for them." : "A wrong answer from this page can hurt someone, or it may hold a rule. Until a named person has read it, it isn't read out.");

  for (const page of kb.all) {
    if (page.file === INDEX) continue;
    page.lines.forEach((text, i) => {
      const bad = secretIn(text);
      if (bad) add("secret", page.file, i + 1, `This line has ${bad}.`, "Remove it, change the password or key, and keep the new one in a password manager. If it's harmless, write it another way, or keep it off these pages.");
      else if (i >= page.bodyStart && !NOT_PAGES.has(page.file) && page.meta.status === "current" && needsYes(kb, page, today) && oddNumber(text)) add("look", page.file, i + 1, "This line has a number that isn't a price, a date, a time or a count.", "Is it a code, a phone number or somebody's address? If anybody could misuse it, take it out.");
    });
    for (const { text, line } of textLines(page)) {
      for (const m of text.replace(/`[^`]*`/g, "").matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
        const target = m[1];
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
        const [rawFile, heading] = target.split("#");
        let name = page.file;
        if (rawFile) {
          let decoded = rawFile;
          try { decoded = decodeURIComponent(rawFile); } catch { /* keep the text as typed */ }
          name = path.posix.normalize(path.posix.join(path.posix.dirname(page.file), decoded));
        }
        const goal = byFile.get(name);
        if (!goal) add("stop", page.file, line, `The link to "${target}" goes nowhere.`, `There's no file called ${name} here. Check the spelling, including capital letters.`);
        else if (heading && !textLines(goal).some((l) => /^#{1,6}\s/.test(l.text) && slug(l.text.replace(/^#+\s+/, "")) === heading.toLowerCase())) {
          add("stop", page.file, line, `The link to "${target}" finds the file but not the heading.`, `Open ${name} and copy the heading's words, lowercase, with dashes for spaces.`);
        } else if (goal.meta.who_can_read === "managers" && page.meta.who_can_read === "everyone" && kb.settings.readers !== "managers") {
          add("stop", page.file, line, "This page is for everyone, and it links to a page for managers.", "Take the link out. It tells everyone that the page is there.");
        } else if (goal.meta.status === "retired" && page.meta.status !== "retired") {
          add("look", page.file, line, `This links to ${name}, which is retired.`, "Link to the page that replaced it.");
        }
      }
    }
  }
  checkFacts(kb, add);
  checkCareful(kb, today, add);
  for (const p of kb.pages) if (p.meta.status === "current" && !p.unclosed && !carefulTopics(kb).some((t) => t.page === p.file)) for (const s of sections(p)) { const c = carefulLine(kb, p, `${s.heading}\n${s.text}`, today); if (c?.why) add("stop", p.file, s.line || 1, `"${s.heading}" touches ${c.topic}, and it isn't read out. ${c.why}.`, `Ask ${c.who} to check it against the real thing and read the page. Or take it out, and keep that topic on its own page.`); }
  const told = new Set(problems.map((p) => `${p.file} ${p.line}`));
  for (const [a, b] of mightDisagree(kb)) if (!told.has(`${a.file} ${a.line}`) && !told.has(`${b.file} ${b.line}`)) add("look", a.file, a.line, `This may disagree with ${b.file}, line ${b.line}: "${a.sentence}" and "${b.sentence}"`, "Read both. If they're about the same thing, fix one, and give the fact a row in key-facts.md.");
  return problems;
}

// ---------- Pages that may disagree ----------

const LENGTH = new RegExp(`\\b(${COUNT}|(?<=\\b(?:up to|within|after|for|in|takes?)\\s)an?)\\s+(day|week|month|hour|minute)s?\\b`, "gi"), COUNTED = new RegExp(`\\b(${COUNT})\\s+([a-z]{3,}s)\\b`, "gi"), SPAN = { week: [7, "day"], month: [30, "day"], hour: [60, "minute"] };
const span = (n, unit) => { const [by, to] = SPAN[unit] || [1, unit]; return `${n * by} ${to}`; };
const COMPARE = { money: (t) => [...KINDS.money(t), ...(/\b(?:is|are|comes?|for)\s+free\b/i.test(t) ? ["$0"] : [])], percent: KINDS.percent, time: KINDS.time, date: KINDS.date, length: (t) => [...t.matchAll(LENGTH)].map((m) => span(/^an?$/i.test(m[1]) ? 1 : asNumber(m[1]), m[2].toLowerCase())) };
const counts = (t) => [...t.matchAll(COUNTED), ...t.matchAll(/\b(one)\s+([a-z]{3,})\b/gi)].filter((m) => !/^(day|week|month|hour|minute|dollar)s$/i.test(m[2])).map((m) => ({ n: asNumber(m[1]), of: words(m[2])[0] }));
const NO = /\b(?:never|don['’]t|do not|doesn['’]t|not|no|won['’]t|can['’]t)\b/i;

const WEEK = DAYS.split("|");
/** The days a sentence says are open or closed. "Tuesday to Sunday" holds the days between. */
export function daysIn(t) {
  const found = [], low = t.toLowerCase(), m = low.match(new RegExp(`(${DAYS})s? (?:to|through) (${DAYS})`));
  if (m) for (let i = WEEK.indexOf(m[1]); ; i = (i + 1) % 7) { found.push(WEEK[i]); if (WEEK[i] === m[2]) break; }
  return [...new Set([...found, ...WEEK.filter((d) => low.includes(d))])];
}

/**
 * Pairs of sentences on two pages that may say different things. It looks for four signs: most of the same words with a
 * different price, time, date or length; a different count of the same thing; a day that's open on one and closed on the
 * other; and most of the same words with "never" or "don't" on one side only. It can't see a clash written in other words,
 * so a person still has to read for those.
 */
export function mightDisagree(kb) {
  const PLAIN = new Set(words("day week month hour minute dollar cost price charge every each per free never not"));
  const groups = [...EVERYDAY, ...(kb.settings.same_meaning || [])].map((g) => g.map((w) => words(w)[0])), one = (w) => groups.find((g) => g.includes(w))?.[0] || w, rows = [];
  for (const page of kb.pages.filter((p) => p.meta.status !== "retired" && !p.unclosed)) {
    let heading = page.meta.title || page.file;
    for (const { text, line } of textLines(page)) {
      const m = text.match(/^#{1,6}\s+(.+?)\s*#*$/); if (m) { heading = m[1]; continue; }
      for (const sentence of text.replace(/\*\*|__|`/g, "").split(/(?<=[.!?])\s+/)) for (const part of sentence.split(/[,;]\s+(?:and|but)\s+/)) {
        const w = new Set(words(phrases(part)).filter((x) => !/\d/.test(x) && !PLAIN.has(x) && !NUMBER_WORDS[x]).map(one)); if (!w.size) continue;
        const days = daysIn(part);
        rows.push({ file: page.file, page, line, heading, sentence: sentence.replace(/^\s*(?:[-*>]|\d+\.)\s+/, "").trim(), values: Object.entries(COMPARE).map(([kind, find]) => [kind, [...new Set(find(part))]]).filter(([, v]) => v.length), counts: counts(part), no: NO.test(part), words: w, shut: /\b(?:closed|shut)\b/i.test(part) ? days : [], open: /\bopen\b/i.test(part) ? days : [] });
      }
    }
  }
  const apart = (x, y) => x.some((v) => !y.includes(v)) && y.some((v) => !x.includes(v)), both = (x, y) => x.some((v) => y.includes(v)), out = [], told = new Set();
  rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => {
    if (a.file === b.file || (a.page.meta.shape === "decisions") !== (b.page.meta.shape === "decisions")) return;   // an old decision may differ from today
    const shared = [...a.words].filter((w) => b.words.has(w)).length, small = Math.min(a.words.size, b.words.size), big = Math.max(a.words.size, b.words.size), close = shared / small;
    const same = shared >= 3 ? close >= 0.5 : shared === 2 ? shared / big > 0.5 : shared === 1 && small === 1;
    const number = same && a.values.some(([kind, v]) => { const other = b.values.find(([k]) => k === kind); return other && apart(v, other[1]); });
    const count = a.counts.some((x) => b.counts.some((y) => x.of === y.of && x.n !== y.n));
    const key = `${a.file} ${a.line} ${a.sentence} ${b.file} ${b.line} ${b.sentence}`;
    if (!told.has(key) && (number || count || both(a.shut, b.open) || both(a.open, b.shut) || (shared >= 3 && close >= 0.7 && a.no !== b.no))) { told.add(key); out.push([a, b]); }
  }));
  return out;
}

// ---------- Topics where a wrong answer hurts someone ----------

/** The owner's list, from kb.json: which words, which page and heading to read out, and who decides. */
export const carefulTopics = (kb) => (kb.settings.careful || []).filter((t) => t.topic && !/^\[/.test(t.topic));
// A listed word counts at the start of any word, so "nut" covers "nutty", "nutless" and "nutfree". These few only look alike. Any other lookalike is held, which is the safe side.
const LOOKALIKE = /^(?:nutmeg|nutri|eggplant|illustrat|illumin|illeg)/;
const startsWith = (listed, found) => found === listed || (listed.length > 2 && found.startsWith(listed) && !LOOKALIKE.test(found));
export const carefulFor = (kb, question) => { const q = words(question); return carefulTopics(kb).filter((t) => (t.words || []).some((w) => { const k = words(String(w)); return k.length && k.every((x) => q.some((y) => startsWith(x, y))); })); };
/** Why a page can't be read out on one of these topics, or "" when it can. Late or unchecked means no. */
export function notSafeToRead(page, today) {
  if (!page || page.meta.status !== "current") return "There's no live page about it";
  if (page.meta.checked !== "verified") return "Nobody has checked the page about it against the real thing";
  const due = parseDate(page.meta.review_by);
  return !due || due < today ? `The page about it was due a review on ${page.meta.review_by || "a day nobody wrote down"}` : "";
}
// Lines that say something is safe for somebody, or what it's made of. They matter even when no word on the owner's list is there.
const CLAIM = /\b(?:safe|fine|ok|okay|suitable|good|all right) (?:for|to)\b[^.!?]*\b(?:any\w*|every\w*|people|person|those|some\w*|customers?|kids|children)\b|\bfree (?:from|of)\b(?! charge)|\b\w+-free\b|\b(?:contains?|ingredients?|made (?:with|from|of|using)|(?:has|have) no \w+ in)\b/i;
/**
 * Every path that reads words out asks this about the words themselves, whatever page they're on and whatever was asked. It
 * returns null when they touch no careful topic. Otherwise it says who decides, and why the words are held, or "" when the
 * person who decides has read these exact words and the page is checked and in date.
 */
export function carefulLine(kb, page, text, today) {
  const all = carefulTopics(kb); if (!all.length || !page) return null;
  text = `${page.meta.title || ""}\n${text}`;   // a page called "Nutless bakes" says it for every line on it
  const seen = words(text), inside = (t) => (t.words || []).some((w) => { const k = words(String(w)); return k.length === 1 && k[0].length > 2 && seen.some((x) => x.length > k[0].length + 2 && x.endsWith(k[0])); });   // "walnut" ends with one
  const topics = all.filter((t) => t.page === page.file || inside(t) || carefulFor(kb, text).includes(t)), on = topics.length ? topics : CLAIM.test(text) ? [{ ...all[0], topic: "what's in something, or who it's safe for" }] : [];
  if (!on.length) return null;
  const who = [...new Set(on.map((t) => t.who).filter(Boolean))], by = kb.yes[page.file]?.by;
  const why = needsYes(kb, page, today) || (by && who.length && !who.includes(by)) ? `${who.join(" or ") || "The person who decides"} hasn't read these exact words` : notSafeToRead(page, today);
  return { topic: on[0].topic, who: who.join(" or ") || page.meta.owner, why };
}
function checkCareful(kb, today, add) {
  for (const t of kb.settings.careful || []) {
    if (!t.topic || /^\[/.test(t.topic)) { add("look", "kb.json", 1, "The list of topics where a wrong answer hurts someone is still blank.", "Ask the owner which those are, such as allergies, safety, law or money. If there are none, make the list empty."); continue; }
    const page = kb.pages.find((p) => p.file === t.page);
    if (!page || !sections(page).some((s) => s.heading === t.heading)) add("stop", "kb.json", 1, `"${t.topic}" should be read from ${t.page} > ${t.heading}, and that isn't here.`, "Fix the page or the heading. Until then, questions about it go to a person.");
    else if (page.meta.checked !== "verified") add("stop", t.page, 1, `Nobody has checked this page against the real thing, and "${t.topic}" is a topic where a wrong answer hurts someone.`, `Ask ${t.who || page.meta.owner} to check it. Until then it isn't read out.`);
    if (!t.who || /^\[/.test(t.who)) add("stop", "kb.json", 1, `Nobody is named as the person who decides about "${t.topic}".`, "Add who: and one person's name.");
  }
}

// Three shapes, never mixed. A decision is dated and never edited. A register says how things are now and is
// overwritten. A rule is what people and agents must follow, and only a named person can turn one on.
function checkShape(kb, page, add) {
  const { meta, file } = page, heads = textLines(page).map((l) => ({ ...l, m: l.text.match(/^##\s+(.+?)\s*#*$/) })).filter((l) => l.m).map((l) => ({ line: l.line, text: l.m[1] }));
  const seen = new Map();
  for (const h of heads) { if (seen.has(slug(h.text))) add("stop", file, h.line, `There are two sections called "${h.text}".`, "Keep one and delete the other. A search may find either."); seen.set(slug(h.text), h); }
  if (!meta.shape) return add("look", file, 1, "This page doesn't say what shape it is, so it isn't used in answers or in the upload.", `Add a line at the top: shape: and one of ${SHAPES.join(", ")}.`);
  if (!SHAPES.includes(meta.shape)) return add("stop", file, 1, `The shape is "${meta.shape}".`, `Use one of: ${SHAPES.join(", ")}.`);
  if (!meta.source) add("look", file, 1, "This page doesn't say where it came from.", "Add a line at the top: source: and the person, paper or place.");
  if (!CHECKED.includes(meta.checked)) add(meta.checked ? "stop" : "look", file, 1, `checked is "${meta.checked || "missing"}".`, `Use one of: ${CHECKED.join(", ")}. Verified means someone looked at the thing itself.`);
  const dated = heads.filter((h) => /^\d{4}-\d{2}-\d{2}:/.test(h.text));
  if (meta.shape === "decisions") {
    for (const h of heads.filter((x) => !dated.includes(x))) add("stop", file, h.line, `"${h.text}" has no date, and this is a page of decisions.`, "Start the heading with the day it was decided, like 2026-12-24: No single rolls.");
    for (const sec of sections(page).filter((x) => dated.some((h) => h.text === x.heading))) for (const need of ["Why", "Decided by"]) if (!sec.text.includes(`**${need}:**`)) add("stop", file, sec.line, `"${sec.heading}" doesn't say ${need === "Why" ? "why" : "who decided"}.`, `Add a line: **${need}:**`);
  } else for (const h of dated) add("stop", file, h.line, `"${h.text}" is a dated decision on a ${meta.shape === "rules" ? "rules" : "register"} page.`, "Move it to the decisions page. Leave the result here.");
  if (meta.shape === "rules" && meta.status === "current") {
    if (meta.checked === "unverified") add("stop", file, 1, "This is a rule that nobody has confirmed.", "Ask the person who decides, or make it a draft.");
    const can = kb.settings.can_enact;
    if (can && !can.includes(meta.enacted_by)) add("stop", file, 1, `This rule was turned on by "${meta.enacted_by || "nobody"}".`, `Only ${can.join(" or ")} can turn a rule on.`);
    if (can && !/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(meta.enacted_on || "")) add("look", file, 1, "This rules page doesn't say when somebody said yes to it.", "Add a line at the top: enacted_on: and the date, like 2026-12-24.");
  }
}

export const blocked = (problems) => problems.some((p) => p.level !== "look");

// ---------- Index ----------

export function buildIndex(kb, today) {
  const cell = (s) => String(s || "").replace(/\|/g, "/");
  // Staff open the index, so it doesn't say that a managers' page exists. A managers' folder lists its own.
  const live = kb.pages.filter((p) => p.meta.status !== "retired" && (kb.settings.readers === "managers" || p.meta.who_can_read === "everyone"));
  const rows = live.map((p) => {
    const heads = sections(p).map((s) => s.heading).filter((h) => h !== p.meta.title);
    const stale = parseDate(p.meta.review_by) < today ? " (stale)" : "";
    return `| [${cell(p.meta.title || p.file)}](${encodeURI(p.file)}) | ${cell(heads.join(", "))} | ${cell(p.meta.owner)} | ${cell(p.meta.review_by)}${stale} | ${cell(p.meta.who_can_read)} |`;
  });
  return [
    "# Index", "", `Built ${today.toISOString().slice(0, 10)} by kb.mjs. Don't edit this file. Run the index command again after you change a page.`, "",
    "| Page | What it covers | Owner | Review by | Who can read it |", "| --- | --- | --- | --- | --- |", ...rows, "",
  ].join("\n");
}

// ---------- Search ----------

// Everyday words that mean the same in any business. A shop's own words go in same_meaning in kb.json.
const EVERYDAY = [["close", "shut"], ["price", "cost", "charge"], ["deliver", "ship", "post", "mail", "courier"], ["buy", "sell"], ["christmas", "xmas", "holiday"], ["last", "final", "latest", "deadline", "cutoff"], ["change", "alter", "swap", "edit"], ["write", "note"], ["unlock", "open"], ["purchase", "buy"], ["upset", "angry", "unhappy", "complain", "complaint"], ["collect", "pickup"]];
const ODD_FORMS = { paid: "pay", sold: "sell", bought: "buy", broke: "break", wrote: "write", written: "write", kept: "keep", got: "get", gave: "give", given: "give", preorder: "order" };
// Everyday phrases, turned into the word a page is more likely to use.
const PHRASES = [[/\bpick(?:ed|s|ing)?\s(?:\w+\s){0,3}?up\b/gi, "pickup"], [/\b(?:come|comes|bring|brought) back\b/gi, "return"], [/\bwithout (?:asking|calling|telling|checking with) \w+|\b(?:by myself|by yourself|on my own)\b/gi, "on your own"], [/\b(?:up front|upfront|in advance)\b/gi, "full"], [/\bnumber of\b/gi, "how many"], [/\bhow late\b/gi, "what time close"]];
export const phrases = (t) => PHRASES.reduce((x, [re, to]) => x.replace(re, to), t);
const STOP_WORDS = new Set("a an and are as at be been but by can could did do does for from get had has have how i if in into is it its me my no of on or our should so some that the their them there they this to up us was we were what when where which who why will with would you your am any about need tell please much many u t s d ll re ve don doesn didn won isn aren".split(" "));
const stem = (w) => {
  if (ODD_FORMS[w]) return ODD_FORMS[w];
  if (w.length > 6 && w.endsWith("ery")) return w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ment")) return w.slice(0, -4);
  if (w.length > 7 && w.endsWith("able")) return w.slice(0, -4);
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3).replace(/([^ls])\1$/, "$1");
  if (w.length > 6 && w.endsWith("eed")) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2).replace(/([^ls])\1$/, "$1");
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
const trimE = (w) => (w.length > 4 ? w.replace(/e$/, "") : w);
export const words = (text) => (text.toLowerCase().replace(/[’']s\b/g, "").replace(/n[’']t\b/g, "").match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP_WORDS.has(w)).map((w) => trimE(stem(w)));

/** The words in a question that matter, each with the words the owner says mean the same. */
export function wordGroups(kb, question) {
  const same = [...EVERYDAY, ...(kb.settings.same_meaning || [])].map((group) => group.map((w) => words(w)[0]).filter(Boolean));
  return [...new Set(words(question))].map((w) => [...new Set([w, ...same.filter((g) => g.includes(w)).flat()])]);
}

/** Every word on the pages this reader may open, for putting a slip of the keyboard right. */
export const vocabulary = (kb, readers = "everyone") => new Set([...kb.pages.filter((p) => p.meta.status === "current" && (readers === "managers" || p.meta.who_can_read === "everyone")).flatMap((p) => sections(p).flatMap((x) => `${p.meta.title} ${x.heading} ${x.text}`.toLowerCase().match(/\p{L}{4,}/gu) || [])), ...[...EVERYDAY, ...(kb.settings.same_meaning || []), ...(kb.settings.careful || []).map((t) => t.words || [])].flat().map((w) => String(w).toLowerCase())]);

export function search(kb, question, { limit = 3, readers = "everyone" } = {}) {
  const docs = kb.pages
    .filter((p) => p.meta.status === "current" && (readers === "managers" || p.meta.who_can_read === "everyone"))
    .flatMap(sections)
    .map((s) => {
      const head = words(`${s.page.meta.title || ""} ${s.heading}`);
      return { ...s, tokens: [...head, ...head, ...words(s.text)] };
    });
  if (!docs.length) return [];
  const asked = wordGroups(kb, question);
  if (!asked.length) return [];
  const average = docs.reduce((n, d) => n + d.tokens.length, 0) / docs.length;
  const weight = asked.map((group) => {
    const having = docs.filter((d) => group.some((w) => d.tokens.includes(w))).length;
    return Math.log(1 + (docs.length - having + 0.5) / (having + 0.5));
  });
  const total = weight.reduce((a, b) => a + b, 0);
  return docs.map((d) => {
    let score = 0;
    let covered = 0;
    asked.forEach((group, i) => {
      const count = d.tokens.filter((t) => group.includes(t)).length;
      if (!count) return;
      covered += weight[i];
      score += (weight[i] * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * d.tokens.length) / average));
    });
    return { ...d, score, covered: covered / total };
  })
    // Too few of the words that matter? (Rare words count for more.) Then say nothing rather than guess.
    .filter((d) => d.covered >= 0.4)
    .sort((a, b) => b.score * b.covered - a.score * a.covered)
    .slice(0, limit);
}

export function quiz(kb) {
  if (!kb.questions) throw new Error("There's no questions.md in this folder. Copy templates/questions.md into it.");
  return readTable(kb.questions).filter((r) => r.cells[0] && !r.cells[0].startsWith("[")).map(({ cells }) => {
    const [question, expected] = cells;
    const top = search(kb, question, { limit: 1 })[0];
    const got = top ? top.file : "nothing";
    return { question, expected, got, pass: got === expected };
  });
}

// ---------- One file to upload ----------

export function bundle(kb, today) {
  const topics = carefulTopics(kb), risky = new Set(topics.map((t) => t.page));
  const pages = kb.pages.filter((p) => p.meta.status === "current" && p.meta.who_can_read === "everyone" && !p.lines.some(secretIn) && !needsYes(kb, p, today) && !(risky.has(p.file) && notSafeToRead(p, today)) && !sections(p).some((s) => carefulLine(kb, p, `${s.heading}\n${s.text}`, today)?.why));
  const left = kb.pages.filter((p) => !pages.includes(p));
  const text = [
    `# Company knowledge base, copied on ${today.toISOString().slice(0, 10)}`, "",
    "Each page starts with a line that says FILE. Give that file name and the nearest heading when you use a fact.", "",
    ...topics.filter((t) => kb.pages.find((p) => p.file === t.page)?.meta.who_can_read !== "managers").flatMap((t) => [`On ${t.topic}: read out ${t.page} > ${t.heading} word for word, leave nothing out, and say that ${t.who} decides. If that page isn't in this file, don't answer. Send them to ${t.who}.`, ""]),
    ...pages.flatMap((p) => [
      `===== FILE: ${p.file} =====`,
      `Title: ${p.meta.title}. Owner: ${p.meta.owner}. Updated: ${p.meta.updated}. Review by: ${p.meta.review_by}.`, "",
      p.lines.slice(p.bodyStart).join("\n").trim(), "",
    ]),
  ].join("\n");
  return { text, pages, left };
}
