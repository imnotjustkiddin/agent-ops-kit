// The made-up log in live/. One row for each message the helper answered.
import path from "node:path";
import fs from "node:fs";
import { readCsv, readJson } from "../files.mjs";
export default function load(root) {
  const f = n => path.join(root, "live", n);
  const maybe = (n, cols) => fs.existsSync(f(n)) ? readCsv(f(n), cols) : [];
  return { ...readJson(f("lanes.json")), log: readCsv(f("log.csv"), ["id", "at", "lane", "kind", "version", "input", "draft", "verdict", "final", "reason", "outcome", "outcome_at"]), signatures: readCsv(f("signatures.csv"), ["lane", "step", "at", "by"]), confirmed: readCsv(f("confirmed.csv"), ["id", "must_pass", "by"]), plants: maybe("plants.csv", ["id", "at", "lane", "reader", "wrong", "caught"]), repeats: maybe("../signed/repeats.csv", ["lane", "question", "answer", "facts", "by", "at"]), sent: maybe("sent.csv", ["id", "text"]), caught: maybe("caught.csv", ["id", "by", "at"]) };
}
