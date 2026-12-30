// SAMPLE: reads bank-2026-11.csv and files like it from the money folder. It connects to no bank.
import fs from "node:fs";
import { readCsv } from "../../lib/csv.mjs";
import { moneyFile } from "../../lib/desks.mjs";
export function lines(folder, month) {
  const file = moneyFile(folder, `bank-${month}.csv`);
  return fs.existsSync(file) ? readCsv(file, ["id", "date", "text", "in", "out"]) : null; // null means unread
}
