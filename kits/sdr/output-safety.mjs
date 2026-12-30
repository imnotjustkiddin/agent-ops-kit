// Kept in each standalone kit. Refuse a reset if any output has changed.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const manifest = ".generated-files.json";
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

// Record new outputs of individual commands without claiming pre-existing files.
export function trackOutput(root, include) {
  const file = path.join(root, manifest);
  const prior = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  const known = new Set(prior.map(([name]) => name));
  const old = new Set(snapshot(root, include).map(([name]) => name));
  return () => {
    const next = snapshot(root, include).filter(([name]) => known.has(name) || !old.has(name));
    const temp = fs.mkdtempSync(path.join(root, ".record-"));
    fs.writeFileSync(path.join(temp, manifest), JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(path.join(temp, manifest), file);
    fs.rmdirSync(temp);
  };
}
