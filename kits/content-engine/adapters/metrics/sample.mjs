// Made-up results. Every number is invented.
import fs from "node:fs"; import path from "node:path"; import { readJson, InputError } from "../../src/files.mjs";
export default ctx => {
  let all; const has = f => fs.existsSync(path.join(ctx.data, f)); const list = f => { const v = readJson(path.join(ctx.data, f)); if (!Array.isArray(v)) throw new InputError(`${f} should be a list.`); return v; }; const book = () => all ||= readJson(path.join(ctx.data, "results.json"));
  return {
    read: (p, hours) => book()[`${p.proof_id}/${p.lane}${p.letter ? "/" + p.letter : ""}`]?.[hours] || null,
    usual: () => readJson(path.join(ctx.data, "own-history.json")),
    comments: () => list("own-comments.json"), // [{ id, on: "PR-02/tiktok", text }]
    asks: () => list("customer-asks.json"),
    enquiries: () => has("enquiries.json") ? list("enquiries.json") : null, // no file means nobody wrote it down, and that isn't zero
    minutes: () => has("my-time.json") ? readJson(path.join(ctx.data, "my-time.json")) : null,
  };
};
