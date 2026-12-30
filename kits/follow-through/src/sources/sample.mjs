// Reads the made-up week in sample/. It returns everything; run.mjs only looks at what had arrived by the time of the run.
import path from "node:path";
import { readJson, readText, listFiles, InputError } from "../files.mjs";
import { parseTranscript } from "../find.mjs";
import { checkReading } from "../reading.mjs";
import { checkPeople } from "../people.mjs";
import { checkTime } from "../time.mjs";

export default function load(dir) {
  const j = f => { const v = readJson(path.join(dir, f)); if (f !== "calendar.json" ? !Array.isArray(v) : !Array.isArray(v?.events) || !Array.isArray(v?.free)) throw new InputError(f === "calendar.json" ? "calendar.json needs two lists, events and free." : `${f} should be a list that starts with [ and ends with ].`); return v; }, inbox = j("inbox.json"), name = f => path.basename(f);
  const read = (place, ref, file) => ({ place, ref, ...parseTranscript(readText(file), name(file)) });
  const transcripts = [
    ...listFiles(path.join(dir, "recorder"), ".txt").map(f => read("recorder", name(f), f)),
    ...listFiles(path.join(dir, "notes"), ".txt").map(f => read("notes folder", name(f), f)),
    // Some recorders email a copy. That copy is the same call.
    ...inbox.filter(m => m.transcript).map(m => ({ ...read("inbox", m.id, path.join(dir, "inbox", m.transcript)), saved: m.at, from: m.from }))
  ];
  const cal = j("calendar.json"), all = { transcripts, calendar: cal.events, free: cal.free, readings: listFiles(path.join(dir, "readings"), ".json").map(f => checkReading(readJson(f), name(f))), people: checkPeople(j("people.json")), inbox: inbox.filter(m => !m.transcript), sent: j("sent.json"), drafts: j("drafts.json"), tasks: j("tasks.json"), claims: j("claims.json"), decisions: j("decisions.json") };
  for (const [k, need] of Object.entries({ inbox: ["id", "at", "from", "subject", "text"], sent: ["id", "at", "to", "subject", "text"], drafts: ["id", "at", "to", "text"], tasks: ["id", "title"], claims: ["call", "owner"], decisions: ["at", "card", "answer"] })) for (const [i, x] of all[k].entries()) {
    const gap = need.find(f => f === "to" ? !Array.isArray(x?.to) : typeof x?.[f] !== "string"); if (gap) throw new InputError(`${k}.json: item ${i + 1} needs ${gap === "to" ? '"to" as a list of addresses' : `"${gap}" in quotes`}.`);
    if (["inbox", "sent"].includes(k)) { x.attachments ??= []; if (!Array.isArray(x.attachments)) throw new InputError(`${k}.json: item ${i + 1} needs "attachments" as a list.`); }
  }
  cal.events.forEach((e, i) => { if (!Array.isArray(e.invited) || typeof e.minutes !== "number" || !e.id || !e.title) throw new InputError(`calendar.json: event ${i + 1} needs an id, a title, minutes as a number and a list called "invited".`); });
  cal.events.forEach(e => checkTime(e.start, `calendar.json, ${e.id}`));
  for (const k of ["inbox", "sent", "drafts", "decisions"]) { const seen = new Set(); all[k].forEach(m => { checkTime(m.at, `${k}.json, ${m.id || m.card}`); if (m.id && seen.has(m.id)) throw new InputError(`${k}.json: ${m.id} appears twice.`); seen.add(m.id); }); }
  return all;
}
