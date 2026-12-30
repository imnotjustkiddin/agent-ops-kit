// Reading, writing and locking. Everything that touches the disk goes through here.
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
export const readOr = (file, other) => fs.existsSync(file) ? readJson(file) : other;
export const listFiles = (dir, end) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(end)).sort() : [];
/** Every file under a folder, with forward slashes, so names match on every computer. */
export const walk = (dir, at = "") => !fs.existsSync(path.join(dir, at)) ? [] : fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(dir, at + d.name + "/") : [at + d.name]).sort();

// Write to a second file, then swap. A crash leaves the old file or the new one, never half of one.
export function writeSafely(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n");
  fs.renameSync(temp, file);
}

export function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

/**
 * Take a lock file, or return null if somebody else has it. "wx" means "make this file, and fail if it exists",
 * so two programs can't both succeed. A lock left by a program that died, or held far too long, is taken over.
 */
export function tryLock(file, more = {}, { leaseMinutes = Infinity } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const mine = JSON.stringify({ pid: process.pid, token: `${process.pid}-${Math.random().toString(36).slice(2)}`, ...more });
  const holds = () => { try { return fs.readFileSync(file, "utf8") === mine; } catch { return false; } };
  const release = () => { if (holds()) fs.rmSync(file, { force: true }); };
  for (let i = 0; i < 2; i++) {
    try { fs.writeFileSync(file, mine, { flag: "wx" }); return { release, holds }; }
    catch (e) { if (e.code !== "EEXIST") throw e; }
    let old, minutes;
    try { old = fs.readFileSync(file, "utf8"); minutes = (Date.now() - fs.statSync(file).mtimeMs) / 60000; } catch { continue; } // It was let go while we looked.
    let pid = null;
    try { pid = JSON.parse(old).pid; } catch { if (minutes < 0.2) return null; } // Half written. Its owner is still making it.
    if (alive(pid) && minutes < leaseMinutes) return null;
    // Move the dead lock aside, then look again, so that of two programs only one removes it.
    const aside = `${file}.${process.pid}.old`;
    try { fs.renameSync(file, aside); } catch { continue; }
    const same = fs.readFileSync(aside, "utf8") === old;
    if (!same) { try { fs.linkSync(aside, file); } catch { /* somebody already has a newer one */ } }
    fs.rmSync(aside, { force: true });
    if (!same) return null;
  }
  return null;
}

/** Wait for a lock, do something short, let go. For small files that several workers change. */
export function withLock(file, work, seconds = 20) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const lock = tryLock(file);
    if (lock) { try { return work(); } finally { lock.release(); } }
    if (Date.now() > until) throw new InputError(`Another program is using ${path.basename(file, ".lock")}. Wait for it to finish, then try again.`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
  }
}
