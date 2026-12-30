// Reading and writing. Every mistake a person can fix is an InputError with one plain sentence.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto";
export class InputError extends Error {}
export const ROOT = path.resolve(import.meta.dirname, "..");
export function readJson(file) {
  const name = path.relative(ROOT, file); let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { throw new InputError(`I can't find ${name}.`); }
  try { return JSON.parse(text); } catch (e) { throw new InputError(`${name} isn't valid JSON. ${e.message}`); }
}
export function write(file, text) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + ".tmp"; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); }
/** The off switch. A file or folder called STOP, in any letters and with any ending, anywhere in the kit or its output folder. Returns where it is. */
export function stopFile(...dirs) {
  const look = (dir, deep) => { let all; try { all = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
    for (const f of all) if (/^stop(?:$|[ .(_-])/i.test(f.name.trim())) return path.join(dir, f.name);
    for (const f of all) if (f.isDirectory() && deep < 8 && !/^(?:node_modules|\.git)$/.test(f.name)) { const hit = look(path.join(dir, f.name), deep + 1); if (hit) return hit; } return null; };
  for (const d of new Set(dirs.filter(Boolean))) { const hit = look(d, 0); if (hit) return hit; } return null;
}
export const words = t => String(t).trim().split(/\s+/).filter(Boolean);
export const plain = t => String(t).toLowerCase().replace(/[‘’]/g, "'").replace(/-/g, "").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
export const print = t => createHash("sha256").update(String(t)).digest("hex").slice(0, 12);
export const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
export const hours = (a, b) => (Date.parse(b) - Date.parse(a)) / 3600e3;
export const day = t => new Date(t).toISOString().slice(0, 10);
export const plus = (t, days, hour) => { const d = new Date(Date.parse(day(t) + "T00:00:00Z") + days * 864e5); if (hour != null) d.setUTCHours(hour); return d.toISOString().slice(0, 19) + "Z"; };
export const nice = t => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const checkDate = d => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "") || isNaN(Date.parse(d)) || day(d) !== d) throw new InputError(`"${d}" isn't a date. Write it like 2027-02-23.`); return d; };
