// The practice recording for each batch, as words with times.
import path from "node:path"; import fs from "node:fs"; import { readJson, InputError } from "../../src/files.mjs";
export default ctx => ({ take: cycle => { const f = path.join(ctx.data, `takes/cycle-${cycle}.words.json`); if (!fs.existsSync(f)) return null; const t = readJson(f); if (!Array.isArray(t.words) || t.words.some(w => !Array.isArray(w) || typeof w[0] !== "string" || !(w[2] >= w[1]))) throw new InputError(`takes/cycle-${cycle}.words.json needs "words", each one written as ["word", start, end].`); return t; } });
