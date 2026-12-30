// SAMPLE: old emails and call notes for one made-up customer, and a simple reader.
// The reader looks for plain phrases: "We decided to", "because", "It worked". Real mail is messier, and a model reads it better.
import path from "node:path";
import { readJsonLines } from "../../src/files.mjs";
export default ctx => ({
  async list(account) { return readJsonLines(ctx.file(path.join("history", `${String(account).replace(/[^a-z0-9-]/g, "")}.jsonl`))); },
  async read(entries) {
    const by = {}; for (const e of entries) (by[e.thread] ||= []).push(e);
    return Object.entries(by).map(([thread, es]) => {
      const note = es.map(e => e.text).join("\n"), d = /(We (?:decided|agreed) to [^.]+?)(?:,? because ([^.]+))?\./.exec(note), o = /(It (worked|didn't work)\.(?: [^.\n]+\.)?)/.exec(note);
      return { id: `${thread.replace(/ /g, "-")}`, thread, at: es[0].at, situation: es[0].text, decision: d?.[1] || "", reason: d?.[2] || "", outcome: o?.[1] || "", worked: o ? o[2] === "worked" : null, who: es.at(-1).who, sources: es.map(e => e.id) };
    });
  },
});
