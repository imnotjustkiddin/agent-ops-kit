// Pretends to publish. It writes a text file into output/outbox and nothing leaves your computer.
import fs from "node:fs"; import path from "node:path"; import { write } from "../../src/files.mjs";
export default ctx => {
  const file = id => path.join(ctx.out, "outbox", `${id}.txt`);
  return {
    live: false, labels: true,
    find: id => fs.existsSync(file(id)) ? { platform_id: "dry-" + id } : null,
    send(p) { write(file(p.post_id), `DRY RUN. This was not posted.\n\nplace: ${p.lane}\nwhen: ${p.due}\nsource_id: ${p.source_id}\nhook_id: ${p.hook_id}\nvideo: ${p.edit_id || "none"}\nlabels: ${(p.labels || []).join("; ") || "none"}\n\n${p.text}\n${p.slides ? "\n" + p.slides.map((s, i) => `Slide ${i + 1}: ${s.t} ${s.b}`).join("\n") + "\n" : ""}`); return { platform_id: "dry-" + p.post_id }; },
  };
};
