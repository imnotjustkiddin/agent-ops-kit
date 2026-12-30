// Reading and writing files. Everything that touches the disk goes through here.
import { checkWrite } from "../output-safety.mjs";
import fs from "node:fs";
import path from "node:path";

export class InputError extends Error {}

// A small CSV reader. It handles quoted cells and reports the line where a file breaks.
export function parseCsv(text, name) {
  const rows = [];
  let row = [], cell = "", quoted = false, line = 1, rowLine = 1, quoteLine = 0;
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const endRow = () => {
    row.push(cell); cell = "";
    if (row.some(c => c.trim() !== "")) rows.push({ cells: row, line: rowLine });
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") line++;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") { quoted = true; quoteLine = line; }
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { endRow(); rowLine = line; }
    else cell += ch;
  }
  if (quoted) throw new InputError(`${name}: a quote mark opened on line ${quoteLine} is never closed.`);
  if (cell !== "" || row.length) endRow();
  if (!rows.length) throw new InputError(`${name} is empty.`);
  const head = rows.shift().cells.map(h => h.trim());
  return rows.map(r => {
    if (r.cells.length !== head.length)
      throw new InputError(`${name} line ${r.line}: expected ${head.length} cells, found ${r.cells.length}. A cell with a comma in it needs quote marks around it.`);
    return Object.fromEntries(head.map((h, i) => [h, r.cells[i].trim()]));
  });
}

export function readText(file) {
  try { return fs.readFileSync(file, "utf8"); }
  catch (e) {
    if (e.code === "ENOENT") throw new InputError(`Can't find ${file}.`);
    throw e;
  }
}

export function readCsv(file, columns) {
  const name = path.basename(file), text = readText(file), rows = parseCsv(text, name);
  const head = text.replace(/^\uFEFF/, "").split(/\r?\n/)[0].split(",").map(s => s.trim());
  const missing = columns.filter(c => !head.includes(c));
  if (missing.length) throw new InputError(`${name} is missing the column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
  return rows;
}

export function readJson(file) {
  const text = readText(file);
  try { return JSON.parse(text); }
  catch (e) { throw new InputError(`${path.basename(file)} is not valid JSON. ${e.message}`); }
}

export function readJsonLines(file) {
  return readText(file).split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim()).map(([l, n]) => {
    try { return JSON.parse(l); }
    catch { throw new InputError(`${path.basename(file)} line ${n} is not valid JSON.`); }
  });
}

export function noDuplicates(rows, field, name) {
  const seen = new Set();
  for (const r of rows) {
    if (!r[field]) throw new InputError(`${name}: a row has no ${field}.`);
    if (seen.has(r[field])) throw new InputError(`${name}: ${field} ${r[field]} appears twice.`);
    seen.add(r[field]);
  }
  return rows;
}

// Write to a second file, then swap. A crash leaves the old file or the new one, never half of one.
export function writeSafely(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  const bytes = typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n";
  checkWrite(file, bytes);
  fs.writeFileSync(temp, bytes, { flag: "wx", mode: 0o600 });
  fs.renameSync(temp, file);
}

// One run at a time. Two runs could both decide that a message has not gone out yet.
export function takeLock(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, "run.lock");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(file, String(process.pid), { flag: "wx" });
      return () => fs.rmSync(file, { force: true });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      const pid = Number(fs.readFileSync(file, "utf8"));
      let alive = false;
      if (pid) try { process.kill(pid, 0); alive = true; } catch (err) { alive = err.code === "EPERM"; }
      if (alive) throw new InputError(`Another run is in progress (process ${pid}). Wait for it to finish, then try again.`);
      fs.rmSync(file, { force: true });
    }
  }
  throw new InputError("Could not take the lock. Try again.");
}
