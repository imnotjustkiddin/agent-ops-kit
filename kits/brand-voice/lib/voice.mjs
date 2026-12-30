// Checks a draft against the word list, the claims list and the voice bank. No packages, no network.
import fs from "node:fs";
import path from "node:path";
import { checkBank, realName } from "./bank.mjs";
import { digits, daysIn, aboutSomebody, idle } from "./person.mjs";

const read = (folder, file) => {
  const full = path.join(folder, file);
  if (!fs.existsSync(full)) throw new Error(`I can't find ${full}. The voice folder needs do-and-dont.md, claims.md and voice-bank.md.`);
  return fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
};

// The rows of the table under a heading. Rows whose main cell is still a [BLANK] are skipped.
export function tableUnder(lines, heading, main = 0) {
  const start = lines.findIndex((l) => /^#+\s/.test(l) && l.replace(/^#+\s+/, "").trim().toLowerCase() === heading.toLowerCase());
  if (start === -1) throw new Error(`I can't find the heading "${heading}". Don't rename the headings in the voice files.`);
  const rows = [];
  for (const l of lines.slice(start + 1)) {
    if (/^#+\s/.test(l)) break;
    if (l.trim().startsWith("|")) rows.push(l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
  }
  return rows.slice(2).filter((r) => r[main] && !/^\[.*\]$/.test(r[main]));
}

export function readDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(+d) || d.toISOString().slice(0, 10) !== s ? null : s;
}

const split = (cell) => (cell || "").split(",").map((s) => s.trim()).filter(Boolean);

const json = (file) => {
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { throw new Error(`I can't read ${file}. ${/rules/.test(file) ? "Delete it and run: node run.mjs learn" : "Look for a missing comma or quote mark."}`); }
};

export function loadVoice(folder, today = "") {
  const words = read(folder, "do-and-dont.md");
  const claimLines = read(folder, "claims.md");
  const bank = read(folder, "voice-bank.md");
  const limits = Object.fromEntries(tableUnder(words, "Limits").map(([k, v]) => {
    if (!/^\d+$/.test(v)) throw new Error(`In do-and-dont.md, the limit for "${k}" has to be a whole number.`);
    return [k.toLowerCase(), Number(v)];
  }));
  const claims = tableUnder(claimLines, "Claims we can make", 1).map(([id, text, proof, until, about]) => {
    if (until && !/^no end$/i.test(until) && !readDay(until)) throw new Error(`In claims.md, ${id} has the date "${until}". Write it like 2026-12-24, or write "no end".`);
    if (!split(about).length || /^\[.*\]$/.test(about)) throw new Error(`In claims.md, ${id} has nothing in its last column. Add a word that shows up whenever the claim is used.`);
    if (!proof || /^\[.*\]$/.test(proof)) throw new Error(`In claims.md, ${id} has no proof. Say where the proof is, or move it to "Claims we never make".`);
    return { id, text, proof: proof || "", until: readDay(until), about: split(about) };
  });
  const settings = path.join(folder, "settings.json"), learned = path.join(folder, "rules.json");
  const set = json(settings) || {}, owner = realName(set.name), lines = tableUnder(bank, "Lines", 1).map((r) => r[1]);
  const ok = [owner, ...(set.names_ok || [])].filter(Boolean), one = claims.filter((c) => aboutSomebody(c.text, ok));
  return {
    refused: one, // a claim about one person is no claim. It would go on every page and into other people's mail
    owner, namesOk: [owner, ...(set.names_ok || [])].filter(Boolean),
    approvers: (set.approvers?.length ? set.approvers : [owner]).map(realName).filter(Boolean), // the only people whose yes counts
    pattern,
    banned: tableUnder(words, "Words we don't use").map(([phrase, why, instead]) => ({ phrase, why, instead })),
    longest: limits["words in a sentence"] ?? 25,
    exclamations: limits["exclamation marks in a draft"] ?? 0,
    claims: claims.filter((c) => !one.includes(c)),
    never: tableUnder(claimLines, "Claims we never make").map(([phrase, why, instead]) => ({ phrase, why, instead })),
    needProof: tableUnder(claimLines, "Words that need proof").flatMap(([list]) => split(list)),
    lines,
    usable: checkBank(lines, folder, today).filter((l) => l.ok).map((l) => l.line), // really said, and cleared to share
    sells: set.sells || [], // ordinary words for what's sold here, so a question about them isn't a strange one
    reserved: set.reserved || [], // settings a person always reads, however good the drafts get
    learned: json(learned), // written by node run.mjs learn
    pretendToday: set.pretend_today || null,
  };
}

const straight = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "bak*" matches bake and baking. "gluten free" also matches gluten-free.
export const pattern = (phrase) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(straight(phrase)).replace(/\\\*/g, "[\\p{L}\\p{N}'-]*").replace(/ /g, "[\\s-]+")}(?![\\p{L}\\p{N}])`, "iu");

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
// Finds figures in a sentence and writes each one in a single form, so $9 and $9.00 count as the same.
export function figures(text) {
  const found = [];
  let rest = digits(text);
  const take = (re, form) => { rest = rest.replace(re, (...m) => { found.push({ said: m[0].trim(), value: form(m) }); return " "; }); };
  const num = (s) => Number(s.replace(/,/g, ""));
  take(/([$£€])\s?(\d+(?:,\d{3})*(?:\.\d+)?)/g, (m) => m[1] + num(m[2]));
  take(/(\d+(?:,\d{3})*(?:\.\d+)?)\s?(?:%|percent\b)/gi, (m) => `${num(m[1])}%`);
  take(/\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/gi, (m) => `${Number(m[1])}${m[2] && m[2] !== "00" ? `:${m[2]}` : ""}${m[3].toLowerCase()}`);
  take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\b`, "gi"), (m) => `${Number(m[1])} ${m[2].toLowerCase()}`);
  take(new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi"), (m) => `${Number(m[2])} ${m[1].toLowerCase()}`);
  take(/#\s?1\b/g, () => "#1");
  take(/\b\d+(?:,\d{3})*(?:\.\d+)?/g, (m) => String(num(m[0])));
  return found;
}

/** The lines at the top, and the words below them. Everything that reads a draft uses this one, so no two parts can disagree about what was checked. */
export function parts(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/); if (lines[0].trim() !== "---") return { top: [], from: 0, lines };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---"), from = end < 0 ? lines.length : end + 1;
  return { top: lines.slice(1, end < 0 ? lines.length : end), from, lines };
}
/** With whole, nothing is tidied away first: no link, list number or mark. */
export function sentences(text, whole = false) {
  const out = [], { from, lines } = parts(text);
  let fenced = false;
  lines.forEach((raw, i) => {
    if (i < from) return;
    if (/^\s*(```|~~~)/.test(raw)) { fenced = !fenced; return; }
    if (fenced || !raw.trim()) return;
    const line = whole ? straight(raw).trim() : straight(raw).replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, "").replace(/^\s*(#+|[-*+]|\d+[.)]|>)\s+/, "").replace(/\*\*|__|[[\]]/g, "");
    for (const s of line.split(/(?<=[.!?])["')]*\s+/)) if (s.trim()) out.push({ text: s.trim(), line: i + 1 });
  });
  return out;
}

const SPECIAL = { "(long dash)": /[\u2014\u2013]/u, "(emoji)": /\p{Extended_Pictographic}/u, "(staged contrast)": /\b(?:it|this|that|we|they)(?:(?:'s| is|'re| are) (?:not|more than)| isn't| aren't)\b[^.!?]{1,60}[,;.] ?(?:it|this|that|we|they)(?:'s| is|'re| are)\b/iu };

export function checkDraft(text, voice, today) {
  const problems = [];
  const add = (level, line, what, fix, claim = false) => problems.push({ level, line, what, fix, claim });
  // A real line can be quoted. It can still hold an old price, so its figures are checked like any others.
  const bank = voice.usable.map((l) => straight(l).replace(/^"|"$/g, ""));
  const quotes = /"([^"\n]+)"/g;
  const all = sentences(straight(text).replace(quotes, (whole, inside) => (bank.includes(inside.trim()) ? (figures(inside).length ? whole : "") : whole)));

  for (const { text: s, line } of all) {
    const covered = (inClaim) => {
      const about = voice.claims.filter((c) => inClaim(c) && c.about.some((w) => pattern(w).test(s)));
      return { live: about.find((c) => !c.until || c.until >= today), old: about.find((c) => c.until && c.until < today) };
    };
    const judge = (label, inClaim) => {
      const { live, old } = covered(inClaim);
      if (live) return;
      if (old) add("stop", line, `"${label}" rests on claim ${old.id}, which ran out on ${old.until}.`, "Take it out, or check it again and give the claim a new date.", true);
      else add("stop", line, `No claim supports "${label}" here: "${s}"`, "Take it out. Or, if it's true and you have proof, add it to claims.md first.", true);
    };

    let bare = s.replace(/\b(?:best wishes|best regards|all the best|with best|at best|(?:is|are|works?|suits?|be) best|best (?:time|day|number|way|address|for you)|first thing|at first|first name|come first|if only|always (?:happy|glad|welcome))\b/gi, " ");
    for (const n of voice.never) if (pattern(n.phrase).test(s)) {
      add("stop", line, `Never say "${n.phrase}". ${n.why}`, n.instead ? `Instead: ${n.instead}` : "Take it out.", true);
      bare = bare.replace(new RegExp(pattern(n.phrase).source, "giu"), " ");
    }
    // A small bare number, or a word like "first", is as often harmless as not. No claim is about it, so a person reads the line. It isn't called wrong.
    const mild = (hit) => /^(?:\d{1,2}|first|only|always|everyone)$/i.test(hit) && !voice.claims.some((c) => c.about.some((w) => pattern(w).test(s)));
    for (const f of figures(bare)) if (!mild(f.said)) judge(f.said, (c) => figures(c.text).some((x) => x.value === f.value));
    const ours = voice.usable.some((l) => straight(l).split(/(?<=[.!?])\s+/).includes(s)); // the owner's own line, said out loud. A person still reads it
    if (!ours && !idle(s, false)) for (const w of voice.needProof) {
      const hit = bare.match(pattern(w));
      if (hit && !mild(hit[0])) judge(hit[0], (c) => pattern(w).test(straight(c.text)));
    }
    for (const b of voice.banned) {
      const hit = SPECIAL[b.phrase] ? SPECIAL[b.phrase].test(s) : pattern(b.phrase).test(s);
      if (hit) add("stop", line, `We don't use ${b.phrase.startsWith("(") ? `${b.phrase === "(emoji)" ? "an" : "a"} ${b.phrase.slice(1, -1)}` : `"${b.phrase}"`}. ${b.why}`, b.instead ? `Try: ${b.instead}` : "Cut it.");
    }
    // The wrong day next to a right date, or a day we're closed.
    const said = [...daysIn(s)];
    if (said.length) {
      const live = voice.claims.filter((c) => (!c.until || c.until >= today) && daysIn(c.text).size && c.about.some((w) => pattern(w).test(s)));
      const date = figures(s).filter((f) => /^\d+ [a-z]/.test(f.value)).map((f) => f.value), dated = live.filter((c) => figures(c.text).some((f) => date.includes(f.value))), hours = live.filter((c) => /\bopen\b/i.test(c.text));
      const shut = /\b(closed|shut)\b/i.test(s) !== /\bnot\b|n't\b/i.test(s), about = dated.length ? dated : /\b(open|closed|shut)\b/i.test(s) ? hours : live.filter((c) => !hours.includes(c));
      const has = (c, d) => daysIn(c.text).has(d), wrong = said.filter((d) => about.length && (shut && about === hours ? about.some((c) => has(c, d)) : !about.some((c) => has(c, d))));
      if (wrong.length) add("stop", line, `The day doesn't match claim ${about[0].id}: "${s}"`, `The claim says "${about[0].text}".`, true);
    }
    const count = s.split(/\s+/).length;
    if (count > voice.longest) add("look", line, `This sentence has ${count} words. The limit is ${voice.longest}.`, "Read it out loud and split it where you breathe.");
  }

  // Words inside quote marks have to match a real line in the voice bank, letter for letter.
  straight(text).split(/\r?\n/).forEach((l, i) => {
    for (const m of l.matchAll(quotes)) {
      if (m[1].trim().split(/\s+/).length >= 4 && !bank.includes(m[1].trim())) add("stop", i + 1, `This quote isn't in the voice bank: "${m[1]}"`, "Use the exact line, or take the quote marks off and don't say anyone said it.", true);
    }
  });

  const marks = all.reduce((n, s) => n + (s.text.match(/!/g) || []).length, 0);
  if (marks > voice.exclamations) add("stop", all.find((s) => s.text.includes("!")).line, `${marks} exclamation ${marks === 1 ? "mark" : "marks"}. The limit is ${voice.exclamations}.`, "Use a period.");
  return problems.sort((a, b) => a.line - b.line);
}
