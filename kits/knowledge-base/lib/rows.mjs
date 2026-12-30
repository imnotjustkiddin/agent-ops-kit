// Reads the answers some other assistant gave. A CSV from any spreadsheet, or a table copied from a chat.
import fs from "node:fs";

function csv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (quoted) throw new Error("The answers file has a quote mark that never closes. Save it from a spreadsheet as CSV again.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** A Map of question to its row. */
export function readRows(file, need) {
  if (!fs.existsSync(file)) throw new Error(`I can't find ${file}.`);
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  const all = text.startsWith("|") ? text.split("\n").filter((l) => l.startsWith("|") && !/^\|[\s:|-]+$/.test(l)).map((l) => l.replace(/^\||\|$/g, "").split("|")) : csv(text);
  const [head = [], ...rows] = all.map((r) => r.map((c) => c.trim())), names = head.map((x) => x.toLowerCase());
  for (const n of need) if (!names.includes(n)) throw new Error(`${file} needs a column called "${n}". It has: ${names.join(", ")}.`);
  return new Map(rows.filter((r) => r.some(Boolean)).map((r) => { const o = Object.fromEntries(names.map((n, i) => [n, r[i] ?? ""])); return [o.question, { text: o.answer, source: o.source }]; }));
}
