// Kept in each standalone kit. Refuse a reset if any output has changed.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

// Older manifests could have recorded manual edits as generated files.
const manifest = ".generated-files-v2.json";
function snapshot(root, include) {
  const files = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name), rel = path.relative(root, file);
      if (rel === manifest || !include(rel)) continue;
      const stat = fs.lstatSync(file);
      if (stat.isDirectory()) { files.push([rel, null]); walk(file); }
      else if (stat.isFile()) files.push([rel, createHash("sha256").update(fs.readFileSync(file)).digest("hex")]);
      else throw new Error("Refusing link or special file: " + file);
    }
  }
  walk(root);
  return files;
}

export function resetOutput(root, { include = () => true, record = true } = {}) {
  const index = path.join(root, manifest);
  if (fs.lstatSync(root, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Refusing linked output");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const current = snapshot(root, include);
  const stat = fs.lstatSync(index, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) throw new Error("Invalid output manifest");
  const saved = stat ? JSON.parse(fs.readFileSync(index, "utf8")) : [];
  if (JSON.stringify(saved) !== JSON.stringify(current))
    throw new Error("Unrecognized or edited output in " + root + ". Choose a fresh folder.");
  // Only use observed paths, never path strings supplied by a manifest.
  for (const [rel, hash] of current.reverse()) {
    const file = path.join(root, rel);
    if (hash === null) fs.rmdirSync(file);
    else fs.unlinkSync(file);
  }
  if (stat) fs.unlinkSync(index);
  if (record) process.once("exit", code => {
    if (code === 0) fs.writeFileSync(index, JSON.stringify(snapshot(root, include)), { flag: "wx", mode: 0o600 });
  });
}

// The CLI runs one command under the output lock. Only writes through
// writeSafely can add or refresh entries. Observing a file never claims it.
let beforeWrite;
export function checkWrite(file, bytes) {
  beforeWrite?.(file, bytes);
}

export function trackOutput(root, include) {
  const file = path.join(root, manifest);
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) throw new Error("Invalid output manifest");
  const known = new Map(stat ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
  const old = new Map(snapshot(root, include));
  beforeWrite = (target, bytes) => {
    const rel = path.relative(root, target);
    if (!include(rel)) return;
    if (old.has(rel) && old.get(rel) !== known.get(rel))
      throw new Error("Refusing to overwrite unrecognized or edited output: " + rel);
    known.set(rel, createHash("sha256").update(bytes).digest("hex"));
    old.delete(rel);
    for (let dir = path.dirname(rel); dir !== "."; dir = path.dirname(dir)) {
      if (!old.has(dir)) known.set(dir, null);
    }
  };
  return () => {
    beforeWrite = undefined;
    const next = snapshot(root, include).filter(([name]) => known.has(name))
      .map(([name]) => [name, known.get(name)]);
    const temp = fs.mkdtempSync(path.join(root, ".record-"));
    fs.writeFileSync(path.join(temp, manifest), JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(path.join(temp, manifest), file);
    fs.rmdirSync(temp);
  };
}
