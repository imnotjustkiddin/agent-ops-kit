// The only sender in this kit. It writes text files and has no network code.
// Campaign emails go to output/outbox. Answers to replies go to output/outbox-replies.
import fs from "node:fs";
import path from "node:path";
import { writeSafely } from "../../src/files.mjs";

export default ctx => {
  const box = path.join(ctx.outDir, ctx.box || "outbox"), at = key => path.join(box, `${key.replace(/[^\w.-]/g, "_")}.txt`);
  return {
    async send(m) {
      if (fs.existsSync(at(m.key))) return { provider_id: `dry-${m.key}` }; // Same key, same message, one file.
      writeSafely(at(m.key), `DRY RUN. This message was not sent.\nKey: ${m.key}\nWould go out: ${m.planned}\nFrom: ${m.from}\nTo: ${m.to}\nSubject: ${m.subject}\n${m.attached ? `Attached: ${m.attached}\n` : ""}\n${m.body}\n`);
      return { provider_id: `dry-${m.key}` };
    },
    async lookup(key) { return fs.existsSync(at(key)) ? { status: "sent", provider_id: `dry-${key}` } : { status: "not sent" }; },
    async list() { return fs.existsSync(box) ? fs.readdirSync(box).filter(f => f.endsWith(".txt")).map(f => f.slice(0, -4)) : []; },
  };
};
