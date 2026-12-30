// Is a voice bank line something the owner said, and did the owner say it may be shared?
import fs from "node:fs";
import path from "node:path";
import { readCsv } from "./csv.mjs";
import { privateIn } from "./person.mjs";

const tidy = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const same = (a, b) => tidy(a || "").toLowerCase() === tidy(b || "").toLowerCase();
export const settingsOf = (folder) => {
  const f = path.join(folder, "settings.json"); if (!fs.existsSync(f)) return {};
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { throw new Error(`I can't read ${f}. Look for a missing comma or quote mark.`); }
};
export const realName = (n) => (typeof n === "string" && n.trim() && !/^\[/.test(n.trim()) ? n.trim() : "");

// A reply underneath, a line with > in front, and anything in quote marks may be somebody else talking.
const mineOnly = (t) => t.split(/^.*\bwrote:\s*$|^-+ ?original message.*$|^(?:from|sent): .*$/im)[0].split(/\r?\n/).filter((l) => !/^\s*>/.test(l)).join("\n").replace(/["“][^"”]*["”]/g, " ^ ");
/** The owner's own words, and nobody else's. Questions, notes and labels aren't in here. */
function ownWords(folder, owner) {
  const out = [], dir = path.join(folder, "writing"), talk = path.join(folder, "interview.md");
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => /\.(md|txt)$/.test(x)).sort() : []) {
    const raw = fs.readFileSync(path.join(dir, f), "utf8").replace(/^\uFEFF/, ""), top = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw), h = Object.fromEntries((top?.[1] || "").split(/\r?\n/).map((l) => l.split(/:\s*/)));
    const no = !h.by ? "doesn't say who wrote it" : !owner || !same(h.by, owner) ? `was written by ${h.by}, and this voice is ${owner || "nobody's yet"}` : !/^no$/i.test(h.ai || "") ? "doesn't say that no AI wrote it" : "";
    out.push({ file: `writing/${f}`, no, parts: mineOnly(raw.slice(top?.[0].length || 0)).split(/\r?\n\s*\r?\n/).map(tidy) });
  }
  if (fs.existsSync(talk)) {
    const all = fs.readFileSync(talk, "utf8").split(/\r?\n/), mine = [], rest = []; let bad = false;
    for (const l of all) { if (/\?\W*$/.test(l)) bad = /\b(hate\w*|never|nobody|no one|worst|wouldn't|don't|stop|avoid)\b/i.test(l); // the answer to "what do you hate?" is what not to copy
      const m = /^\**([^:*]{1,60})\**:\**\s*(.+)$/.exec(l.trim()); if (m && owner && same(m[1], owner) && !bad) mine.push(tidy(m[2])); else rest.push(l); }
    out.push({ file: "interview.md", no: "", parts: mine }, { file: "interview.md", no: `has it in a question, a note or an answer about words to avoid, not in an answer after "${owner || "the owner's name"}:"`, parts: [tidy(rest.join(" "))] });
  }
  return out;
}
// Whole sentences only. Half a sentence can say the opposite of the whole one.
const SHORT = /(?:^|\s)(?:\p{Lu}\p{L}{0,3}|[ap]\.m|e\.g|i\.e|etc|vs|approx|no)\.\s*$/u; // "St." doesn't end a sentence
const holds = (part, line) => {
  if (SHORT.test(line)) return false;
  for (let i = part.indexOf(line); i >= 0; i = part.indexOf(line, i + 1)) if (/(^|[.!?]["')]*\s)$/.test(part.slice(0, i)) && !SHORT.test(part.slice(0, i)) && (/[.!?]["')]*$/.test(line) ? /^(\s|$)/ : /^([.!](\s|$)|$)/).test(part.slice(i + line.length))) return true;
  return false;
};

const YEAR = 365; // a yes to share a line is asked for again after this many days
export function checkBank(lines, folder, today = "") {
  const set = settingsOf(folder), owner = realName(set.name), words = ownWords(folder, owner), f = path.join(folder, "history/shared.csv"), yes = fs.existsSync(f) ? readCsv(f, ["line", "by", "on"]) : [];
  return lines.map((l) => {
    const line = tidy(l).replace(/^"|"$/g, ""), hit = words.find((w) => !w.no && w.parts.some((p) => holds(p, line))), near = hit ? null : words.find((w) => w.parts.some((p) => p.includes(line)));
    const secret = privateIn(line, [owner, ...(set.names_ok || [])].filter(Boolean)), row = yes.find((r) => tidy(r.line) === line && same(r.by, owner) && /^\d{4}-\d{2}-\d{2}$/.test(r.on)), age = row && today ? (Date.parse(today) - Date.parse(row.on)) / 864e5 : 0;
    const why = !hit ? (near ? (near.no ? `${near.file} ${near.no}.` : `Only part of a sentence in ${near.file} says this. Use the whole sentence.`) : "I can't find it in anything the owner wrote or said.")
      : secret.length ? `It looks private: ${secret.join(", and ")}.` : !row ? `${owner} hasn't said that it may be shared.` : age < 0 || age > YEAR ? `${owner}'s yes to sharing it is from ${row.on}. Ask again.` : "";
    return { line: l, file: hit?.file || "", why, ok: !why };
  });
}

/** Everything on the voice bank page that isn't in the Lines table: habits, notes, a second table. A writer sees a row only if the owner cleared those exact words, and any quote in it is a cleared line. */
export function otherRows(folder, usable, today = "") {
  const set = settingsOf(folder), owner = realName(set.name), f = path.join(folder, "history/shared.csv"), yes = fs.existsSync(f) ? readCsv(f, ["line", "by", "on"]) : [], out = [];
  const lines = fs.readFileSync(path.join(folder, "voice-bank.md"), "utf8").split(/\r?\n/); let at = "", seen = false;
  lines.forEach((l, i) => {
    if (/^#+\s/.test(l)) { const name = l.replace(/^#+\s+/, "").trim().toLowerCase(); at = name === "lines" && !seen ? "lines" : "other"; seen ||= name === "lines"; return; }
    if (at === "lines" || !/^\s*([|]|[-*+]\s|\d+[.)]\s)/.test(l) || /^\s*\|[\s:|-]+$/.test(l) || /^\s*\|[\s:|-]+$/.test(lines[i + 1] || "") || /\[[A-Z][A-Z ,]+\]/.test(l)) return;
    const row = tidy(l.replace(/^\s*([-*+]|\d+[.)])\s+/, "").replace(/^\s*\||\|\s*$/g, "")), ok = yes.find((r) => tidy(r.line) === row && same(r.by, owner) && /^\d{4}-\d{2}-\d{2}$/.test(r.on)), age = ok && today ? (Date.parse(today) - Date.parse(ok.on)) / 864e5 : 0;
    const quote = [...row.matchAll(/"([^"]+)"/g)].map((m) => m[1]).find((q) => q.split(/\s+/).length > 2 && !usable.some((u) => tidy(u).includes(tidy(q)))), secret = privateIn(row.replace(/ \| /g, ". "), [owner, ...(set.names_ok || [])].filter(Boolean));
    out.push({ line: row, page: true, file: "", why: quote ? `It quotes words that aren't a cleared line: "${quote}".` : secret.length ? `It looks private: ${secret.join(", and ")}.` : !ok || age < 0 || age > YEAR ? `${owner || "The owner"} hasn't said yes to this row of the voice bank page.` : "" });
  });
  return out.map((r) => ({ ...r, ok: !r.why }));
}
