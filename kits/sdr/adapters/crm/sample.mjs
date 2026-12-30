// SAMPLE: a CRM kept in output/crm.json, started from a copy of data/crm.json.
import fs from "node:fs";
import path from "node:path";
import { readJson, writeSafely } from "../../src/files.mjs";
import { normal } from "../../src/suppress.mjs";
import { sameName } from "../../src/facts.mjs";

export default ctx => {
  const file = path.join(ctx.outDir, "crm.json");
  const db = fs.existsSync(file) ? readJson(file) : readJson(ctx.file("crm.json"));
  const get = email => db.records.find(r => normal(r.email) === normal(email));
  const save = () => writeSafely(file, db);
  return {
    async find(email) { return get(email) || null; },
    async company(domain, name) { return db.records.filter(r => normal(r.email).endsWith(`@${normal(domain)}`) || normal(r.domain) === normal(domain) || sameName(r.company, name)); },
    async all() { return db.records; },
    async upsert(r) {
      const old = get(r.email);
      if (!old) db.records.push({ owner: ctx.campaign.sender.owner, status: "in sequence", notes: "", activities: [], ...r });
      // Fill gaps and tag the campaign. Never replace something a person typed.
      else for (const [k, v] of Object.entries(r)) if (!old[k] || k === "campaign") old[k] = v;
      save();
    },
    async addActivity(email, activity) {
      const r = get(email);
      if (!r) throw new Error(`${email} is not in the CRM`);
      if (r.activities.some(a => a.key === activity.key)) return;
      r.activities.push(activity); save();
    },
  };
};
