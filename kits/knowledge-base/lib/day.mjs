// One made-up day at Juniper Bakery, start to finish: Monday 4 January 2027.
// It works on a copy of example/, so the sample pages stay as they are.
import fs from "node:fs";
import path from "node:path";
import { loadFolder, parseDate } from "./kb.mjs";
import * as B from "./brain.mjs";

export const TODAY = "2027-01-04";
export function runDay(kit, out) {
  const folder = path.join(out, "pages"), today = parseDate(TODAY), read = (f) => JSON.parse(fs.readFileSync(path.join(kit, "day", f), "utf8")), again = fs.existsSync(folder);
  if (!again) fs.cpSync(path.join(kit, "example"), folder, { recursive: true });
  const log = B.openLog(folder), save = () => B.saveLog(folder, log);
  // During the day, people ask it things.
  const held = B.heldRules(loadFolder(folder), log, today), asked = read("asked.json").map((q) => ({ q, a: B.answer(loadFolder(folder), q, today, { held }) }));
  if (!again) for (const { q, a } of asked) B.noteAsked(log, q, a, today);
  // At closing, it goes through what it heard. Mara reads the list, then answers the cards.
  const heard = B.capture(folder, log, read("heard.json"), today);
  if (!again) for (const p of read("people.json")) { if (p.what === "read") B.markRead(folder, log, { who: p.who, ids: p.items }, today); else if (p.what === "questions") B.clearQuestions(folder, log, { who: p.who, questions: p.items }); else if (p.item.startsWith("rule-")) B.enact(folder, log, p.item, { who: p.who, yes: p.what === "yes" }, today); else B.answerCard(folder, log, p, today); }
  // Then the weekly exam. Mara rewrites the pages behind the misses, and it sits the exam again.
  if (!again) {
    B.writeExam(log, B.exam(loadFolder(folder), today), today, "before");
    for (const f of read("fixes.json")) B.writeAs(folder, log, { ...f, item: "exam fix" }, "Mara", today);
    B.writeExam(log, B.exam(loadFolder(folder), today), today, "after");
  }
  save();
  return { folder, log, heard, asked, again, today };
}
