// SAMPLE: looks up a business address in data/enrichment.json. One record pretends to time out.
import { readJson } from "../../src/files.mjs";
export default ctx => {
  const table = readJson(ctx.file("enrichment.json"));
  return {
    async lookup(contact) {
      const hit = table[contact.id];
      if (hit?.simulate === "timeout") throw new Error("Timed out (simulated)");
      return hit || null;
    },
  };
};
