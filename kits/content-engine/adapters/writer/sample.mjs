// Finished drafts from a file. No AI model is used. The first try at four of them is wrong on purpose, so you can see the gate work.
import path from "node:path"; import { readJson, InputError } from "../../src/files.mjs";
export default ctx => {
  const all = () => readJson(path.join(ctx.data, "drafts.json"));
  const find = id => { const d = all()[id]; if (!d) throw new InputError(`There's no sample draft for ${id}. Write one in data/drafts.json, or connect a real writer.`); return d; };
  return {
    card: ({ proof, attempt }) => { const d = find(proof.proof_id); return structuredClone(d[Math.min(attempt, d.length) - 1]); },
    versions: ({ card }) => structuredClone(find(card.proof_id).at(-1).v),
  };
};
