// The handoffs. Each file has one stage that writes it and a list of fields the next stages need.
// A row without its source_id is refused, because the last stage would have nothing to trace back to.
import path from "node:path"; import fs from "node:fs"; import { InputError, readJson, write } from "./files.mjs";
export const HANDOFFS = {
  signals: { by: "find", fields: ["source_id", "cycle", "kind", "text", "found_at"] },
  scored: { by: "find", fields: ["source_id", "account", "views", "median", "times", "band", "read_at", "age_hours", "point_hours"] },
  teardowns: { by: "find", fields: ["source_id", "account", "pattern", "seconds", "words_per_second", "cuts_per_10s", "spoken_hook", "caption_hook"] },
  patterns: { by: "find", fields: ["pattern_id", "status", "winners", "accounts"] },
  tests: { by: "write", fields: ["test_id", "cycle", "lane", "variable", "arms"] },
  cards: { by: "write", fields: ["card_id", "cycle", "source_id", "proof_id", "pattern_id", "rule_ids", "hooks", "body", "promise", "audience", "about", "status", "mode"] },
  edits: { by: "edit", fields: ["edit_id", "card_id", "source_id", "hook_id", "pieces", "captions", "cutaways", "seconds", "checks"] },
  posts: { by: "plan", fields: ["post_id", "card_id", "source_id", "proof_id", "pattern_id", "rule_ids", "lane", "hook_id", "hook_kind", "mode", "text", "about", "status"] },
  snapshots: { by: "read", fields: ["post_id", "source_id", "lane", "hours", "taken_at", "late", "numbers"] },
  trials: { by: "read", fields: ["card_id", "source_id", "test_id", "winner", "clear", "counts", "why"] },
  scoreboard: { by: "learn", fields: ["cycle", "lane", "posts", "ready", "verdict", "source_ids"] },
  learned: { by: "learn", fields: ["change_id", "cycle", "rule_id", "why", "source_ids", "status"] },
  rules: { by: "learn", fields: ["id", "check", "value", "says", "from", "status"] },
  proof_wanted: { by: "write", fields: ["cycle", "question", "asked", "source_ids"] },
  yeses: { by: "approve", fields: ["what", "id", "by", "at"] },
  ladder: { by: "approve", fields: ["id", "step", "streak"] },
  runs: { by: "every stage", fields: ["system", "at", "state"] },
};
export function store(dir) {
  const file = n => path.join(dir, `${n}.json`), known = n => { if (!HANDOFFS[n]) throw Error(`No handoff called ${n}.`); };
  return {
    dir, file,
    has: n => fs.existsSync(file(n)),
    read(n) { known(n); return fs.existsSync(file(n)) ? readJson(file(n)) : []; },
    save(n, rows) {
      known(n);
      rows.forEach((r, i) => { for (const f of HANDOFFS[n].fields) if (r[f] === undefined || r[f] === "") throw new InputError(`${n}.json, row ${i + 1}: "${f}" is missing. A later step needs it.`); });
      write(file(n), "[\n" + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]\n"); return rows;
    },
  };
}
