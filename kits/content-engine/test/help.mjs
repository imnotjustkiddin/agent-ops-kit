import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
export const ROOT = path.resolve(import.meta.dirname, "..");
export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "content-engine-"));
export const run = (out, ...a) => { const r = spawnSync(process.execPath, ["run.mjs", ...a, "--out", out], { cwd: ROOT, encoding: "utf8" }); return { code: r.status, text: r.stdout + r.stderr }; };
export const json = (...p) => JSON.parse(fs.readFileSync(path.join(...p), "utf8"));
export const config = n => json(ROOT, "config", n + ".json");
