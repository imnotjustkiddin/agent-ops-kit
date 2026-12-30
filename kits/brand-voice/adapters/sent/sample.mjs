// SAMPLE: looks for what was sent in history/sent, under the draft's own id. It connects to nothing.
import fs from "node:fs";
import path from "node:path";
export function sent(folder, id) {
  const f = path.join(folder, "history/sent", `${id}.md`);
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null; // null means it isn't there
}
