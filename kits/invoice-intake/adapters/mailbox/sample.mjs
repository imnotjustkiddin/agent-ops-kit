// SAMPLE: hands over the messages in sample/ as if they were an inbox. It connects to nothing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readCsv } from "../../lib/csv.mjs";
const inbox = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../sample");

export async function newMessages({ seen }) {
  return readCsv(path.join(inbox, "messages.csv")).filter((m) => !seen.has(m.id));
}
export async function attachment(name) { return fs.readFileSync(path.join(inbox, "attachments", path.basename(name))); }
