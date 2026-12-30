// SAMPLE: the weekly count comes from the sheet that somebody filled in from the door list. It connects to nothing.
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../../lib/sheets.mjs";
export function weeklyCounts(folder) { return parseCsv(fs.readFileSync(path.join(folder, "11-weekly-results.csv"), "utf8")); }
