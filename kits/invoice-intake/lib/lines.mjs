// What the owner's own AI says each line is. Code can't tell a chat from a calm order, and a reader can. The reader can be
// wrong, or be talked into something by the page, so a reading alone never lets a line through. lib/words.mjs still has to agree.
import fs from "node:fs";
import path from "node:path";
import { readCsv } from "./csv.mjs";

export const KINDS = ["chat", "about this bill", "asks us to do something", "about money or where to pay", "unsure"];
/** What a whole paper is, when the page leaves it open. The reading is shown to a person, and it settles nothing. */
export const PAPERS = ["a bill", "not a bill"];
export const readLines = (folder) => { const f = path.join(folder, "lines.csv"); return fs.existsSync(f) ? readCsv(f, ["item", "line", "reads_as"]) : []; };
const exact = (s) => String(s || "").replace(/^'(?=[=+@-])/, "").trim();

const aPaper = (r) => PAPERS.includes(r.reads_as.trim().toLowerCase());
export function paperOf(lines, item, source) {
  const said = (lines || []).filter((r) => r.item === item && aPaper(r) && exact(r.line) && source.some((l) => exact(l) === exact(r.line)));
  return said.length && said.every((r) => r.reads_as.trim().toLowerCase() === said[0].reads_as.trim().toLowerCase()) ? { kind: said[0].reads_as.trim().toLowerCase(), line: exact(said[0].line) } : null;
}
/** What this exact line on this item was read as, or "" when nobody has read it. Two readings that disagree, or a word that isn't on the list, are "unsure". An order always wins. */
export function readingOf(lines, item, text) {
  const said = [...new Set((lines || []).filter((r) => r.item === item && exact(r.line) === exact(text) && !aPaper(r)).map((r) => r.reads_as.trim().toLowerCase()).filter(Boolean))];
  return !said.length ? "" : said.includes(KINDS[2]) ? KINDS[2] : said.length === 1 && KINDS.includes(said[0]) ? said[0] : "unsure";
}
export const harmless = (kind) => kind === KINDS[0] || kind === KINDS[1];
/** Readings that quote words this item doesn't have. They count for nothing. */
export const misquoted = (lines, items) => (lines || []).filter((r) => items.some((i) => i.item === r.item && i.texts && ![...i.texts, ...(aPaper(r) ? i.source || [] : [])].some((t) => exact(t) === exact(r.line))));
