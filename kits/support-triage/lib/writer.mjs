// Writes a reply from the article sections it was handed. That is all it gets: no inbox, no orders, no tools.
//
// The kit's own writer copies the article's words into the frame in reply-drafts/from-article.md.
// week/recorded-drafts.json holds a few replies written the way a model writes them, mistakes included, so you
// can watch the check catch them. To use a real model, see lib/connect-here.mjs.
import fs from "node:fs";
import path from "node:path";
import { fill } from "./drafts.mjs";

export const frame = (kit) => fs.readFileSync(path.join(kit, "reply-drafts", "from-article.md"), "utf8");

export function writeReply({ kit, message, sections, recorded }) {
  const answer = recorded || [...new Set(sections.map((s) => s.text))].join("\n\n");
  return fill(frame(kit), message).replace("{{answer}}", () => answer);
}
