// SAMPLE: the LinkedIn side. Tasks go into output/linkedin-tasks.json for a person. Who accepted comes from data/network-results.json.
import fs from "node:fs";
import path from "node:path";
import { readJson, writeSafely } from "../../src/files.mjs";
export default ctx => {
  const file = path.join(ctx.outDir, "linkedin-tasks.json"), db = () => fs.existsSync(file) ? readJson(file) : [];
  return {
    async task(t) { const all = db(), old = all.find(x => x.key === t.key); if (old) return old; const row = { id: `task-${all.length + 1}`, ...t }; writeSafely(file, [...all, row]); return row; },
    async results({ until }) { return Object.fromEntries(Object.entries(readJson(ctx.file("network-results.json"))).filter(([, r]) => r.accepted <= until)); },
  };
};
