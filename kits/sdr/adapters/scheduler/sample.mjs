// SAMPLE: a post queue kept in output/queue.json. A post counts as live once its slot has passed.
import fs from "node:fs";
import path from "node:path";
import { readJson, writeSafely } from "../../src/files.mjs";
export default ctx => {
  const file = path.join(ctx.outDir, "queue.json"), db = () => fs.existsSync(file) ? readJson(file) : [];
  return {
    async queue(p) {
      const all = db(), old = all.find(x => x.key === p.key); if (old) return old;
      const row = { id: `queue-${p.key}`, ...p }; writeSafely(file, [...all, row]); return row;
    },
    async status({ now }) { return db().map(p => p.slot <= now ? { key: p.key, status: "live", at: p.slot, url: `https://network.example/posts/${p.rep}-${p.key.toLowerCase()}` } : { key: p.key, status: "queued" }); },
  };
};
