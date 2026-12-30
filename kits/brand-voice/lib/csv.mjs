// Reads and writes CSV, the plain table format that every spreadsheet can open and save.
import fs from "node:fs";

export function parseRows(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("This CSV has a quote mark that never closes. Open it in a spreadsheet and save it as CSV again.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

export function parseCsv(text) {
  const [names = [], ...data] = parseRows(text).filter((r) => r.some((c) => c));
  return data.map((r) => Object.fromEntries(names.map((h, i) => [h, r[i] ?? ""])));
}

export function readCsv(file, needed = []) {
  if (!fs.existsSync(file)) throw new Error(`I can't find ${file}.`);
  const text = fs.readFileSync(file, "utf8");
  let rows, names;
  try { rows = parseCsv(text); names = parseRows(text).find((r) => r.some((c) => c)) || []; }
  catch (e) { throw new Error(`${file}: ${e.message}`); }
  for (const column of needed) if (!names.includes(column)) throw new Error(`${file} needs a column called "${column}". It has: ${names.join(", ") || "nothing"}.`);
  return rows;
}

// A cell that starts with = + - or @ can run as a formula when a spreadsheet opens it.
// Strangers write these cells, so put a quote mark in front to keep them as text.
export function toCsv(rows, columns) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${[columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n")}\n`;
}
