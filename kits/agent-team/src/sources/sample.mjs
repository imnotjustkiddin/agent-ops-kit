// SAMPLE SOURCES. Three made-up places that tickets come from, in three kinds of file.
// Each one is turned into the same shape, so nothing later has to know where a ticket came from.
// trusted means "written by somebody who works here". It's set by where the ticket came from, never by what it says.
import path from "node:path";
import { listFiles, readJson, readText } from "../files.mjs";

/** Split one line of a spreadsheet file, minding the quotes. */
function cells(line) {
  const out = [""]; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === "," && !quoted) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}
const table = text => { const [head, ...rows] = text.split("\n").filter(l => l.trim()).map(cells); return rows.map(r => Object.fromEntries((head || []).map((h, i) => [h.trim(), r[i]]))); };

/** Everything that has arrived by now, oldest first. */
export function fetchTickets(dir, now) {
  const email = listFiles(path.join(dir, "email"), ".json").map(f => readJson(path.join(dir, "email", f)))
    .map(m => ({ source: "email", ref: m.id, ...(m.reply_to ? { thread: m.reply_to } : {}), from: m.from, trusted: false, title: m.subject, text: m.body, received: m.sent }));
  const form = listFiles(dir, ".csv").flatMap(f => table(readText(path.join(dir, f))))
    .map(r => ({ source: "staff form", ref: r.id, from: r.name, trusted: true, title: r.title, text: r.what, received: r.sent }));
  const calendar = listFiles(dir, ".json").filter(f => f.startsWith("calendar")).flatMap(f => readJson(path.join(dir, f)))
    .map(c => ({ source: "calendar", ref: c.id, from: "the crew's calendar", trusted: true, title: c.title, text: c.note, received: c.due }));
  const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  return [...email, ...form, ...calendar].filter(x => !(String(x.received) > now)).sort((a, b) => order(a.received, b.received) || order(a.ref, b.ref));
}
