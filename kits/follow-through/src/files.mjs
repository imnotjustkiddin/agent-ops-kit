// Reading and writing files. Everything that touches the disk goes through here.
import fs from "node:fs";
import path from "node:path";

export class InputError extends Error {}

export function readText(file) {
  try { return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"); }
  catch (e) { if (e.code === "ENOENT") throw new InputError(`Can't find ${file}.`); throw e; }
}
export function readJson(file) {
  const text = readText(file);
  try { return JSON.parse(text); } catch (e) { throw new InputError(`${path.basename(file)} is not valid JSON. ${e.message}`); }
}
export const listFiles = (dir, end) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(end)).sort().map(f => path.join(dir, f)) : [];

// Write to a second file, then swap. A crash leaves the old file or the new one, never half of one.
export function writeSafely(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n");
  fs.renameSync(temp, file);
}
