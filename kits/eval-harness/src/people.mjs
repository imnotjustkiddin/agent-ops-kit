// Ratings by people. The sheet hides which version wrote each answer, so nobody can favour the new one.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { InputError, readCsv, toCsv, writeSafely, noDuplicates } from "./files.mjs";

const mark = (...x) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
// The row code depends on the case and the answer. If the answer changes, old ratings no longer match and are ignored.
// Two versions that gave the same answer share one row, so nobody rates the same words twice.
export const rowCode = (caseId, answer) => "r" + mark("row", caseId, answer).slice(0, 9);
const chosen = (cases, n) => [...cases].sort((a, b) => b.must_pass - a.must_pass || mark(a.id).localeCompare(mark(b.id))).slice(0, n);

export function makeSheet(outDir, cases, versions, rubric, sample) {
  const unique = new Map();
  for (const c of chosen(cases, sample)) for (const { answers } of versions) { const a = answers.get(c.id) || ""; unique.set(rowCode(c.id, a), { row: rowCode(c.id, a), question: c.input, answer: a || "(no answer)" }); }
  const rows = [...unique.values()];
  rows.sort((a, b) => a.row.localeCompare(b.row)); // The codes are random-looking, so this shuffles the versions together.
  const file = path.join(outDir, "rating-sheet.csv");
  writeSafely(file, toCsv(["row", "question", "answer", ...rubric.questions.map(q => q.id), "note"], rows));
  const guide = ["# How to rate", "", `Score each answer from ${rubric.scale[0]} to ${rubric.scale[1]}. Work alone. Don't discuss it until everyone has finished.${rubric.good_enough ? ` ${rubric.good_enough} or more is good enough to send.` : ""}`, "", ...rubric.questions.flatMap(q => [`## ${q.id}`, "", q.ask, "", ...Object.entries(q.anchors || {}).map(([k, v]) => `- ${k}: ${v}`), ""])];
  writeSafely(path.join(outDir, "rating-guide.md"), guide.join("\n"));
  return { file, rows: rows.length };
}

export function readRatings(dir, cases, versions, rubric) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.csv$/i.test(f)).sort() : [];
  const where = new Map();
  for (const c of cases) for (const v of versions) { const k = rowCode(c.id, v.answers.get(c.id) || ""); where.set(k, [...(where.get(k) || []), { caseId: c.id, version: v.name }]); }
  const [lo, hi] = rubric.scale, ratings = []; let unmatched = 0;
  for (const f of files) for (const r of noDuplicates(readCsv(path.join(dir, f), ["row", ...rubric.questions.map(q => q.id)]), "row", f)) {
    const at = where.get(r.row); if (!at) { unmatched++; continue; }
    for (const q of rubric.questions) {
      const raw = r[q.id]; if (raw === "") continue; // Not rated yet.
      if (!/^\d+$/.test(raw) || raw < lo || raw > hi) throw new InputError(`${f}, row ${r.row}: ${q.id} is "${raw}". Use a whole number from ${lo} to ${hi}.`);
      for (const place of at) ratings.push({ rater: f.slice(0, -4), row: r.row, ...place, question: q.id, value: Number(raw) });
    }
  }
  return { ratings, raters: files.length, unmatched };
}

export const mean = a => a.reduce((n, x) => n + x, 0) / a.length;

export function summarize({ ratings, raters, unmatched }, rubric, oldName, newName) {
  const get = (v, q) => ratings.filter(r => r.version === v && r.question === q).map(r => r.value);
  const questions = rubric.questions.map(q => ({ id: q.id, nOld: get(oldName, q.id).length, nNew: get(newName, q.id).length, old: 0, new: 0 }));
  const ready = questions.every(q => q.nOld && q.nNew);
  if (ready) for (const q of questions) { q.old = mean(get(oldName, q.id)); q.new = mean(get(newName, q.id)); }
  // How often do two people give the same answer exactly the same score?
  // An answer that both versions gave is counted once here.
  const once = new Map(ratings.map(r => [`${r.rater}|${r.row}|${r.question}`, { ...r, caseId: r.row, version: "" }]));
  let same = 0, pairs = 0;
  for (const g of Object.values(group([...once.values()]))) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { pairs++; if (g[i].value === g[j].value) same++; }
  return { ready, questions, raters, unmatched, pairs, same, agreement: pairs ? same / pairs : null, why: ready ? "" : "No ratings match these two versions yet. Make a sheet, fill it in and save it in ratings/" };
}
const key = r => `${r.caseId}|${r.version}|${r.question}`;
const group = list => { const o = {}; for (const r of list) (o[key(r)] ||= []).push(r); return o; };
export const peopleMeans = ratings => Object.fromEntries(Object.entries(group(ratings)).map(([k, g]) => [k, mean(g.map(r => r.value))]));
