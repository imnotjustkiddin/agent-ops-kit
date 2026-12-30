// SAMPLE: busy times from data/calendar.json, and new bookings in output/calendar.json.
import fs from "node:fs";
import path from "node:path";
import { readJson, writeSafely } from "../../src/files.mjs";
export default ctx => {
  const file = path.join(ctx.outDir, "calendar.json"), made = () => fs.existsSync(file) ? readJson(file) : [];
  return {
    async list(rep) { return [...(readJson(ctx.file("calendar.json"))[rep] || []), ...made().filter(e => e.rep === rep)]; },
    async create(e) { const all = made(), old = all.find(x => x.key === e.key && x.start === e.start); if (old) return old; const row = { id: `cal-${all.length + 1}`, ...e }; writeSafely(file, [...all.filter(x => x.key !== e.key), row]); return row; },
    async get(id) { return made().find(e => e.id === id) || null; },
  };
};
