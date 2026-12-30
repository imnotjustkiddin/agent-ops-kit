// Each desk writes one line for each run, so somebody else can notice when a run is missing.
import fs from "node:fs";
import path from "node:path";
import { readCsv, toCsv } from "./csv.mjs";
import { writeSafely } from "./register.mjs";
const COLUMNS = ["at", "job", "state", "did", "needs", "failed"];
export const readRuns = (file) => (fs.existsSync(file) ? readCsv(file, COLUMNS) : []);
export function writeRun(file, r) {
  const row = { at: r.at, job: r.system, state: r.state, did: r.did.join("; "), needs: r.needs.length, failed: r.failed.join("; ") };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // The same job on the same day is one line, however often you press the up arrow.
  writeSafely(file, toCsv([...readRuns(file).filter((x) => !(x.at === row.at && x.job === row.job)), row], COLUMNS));
  return r;
}
