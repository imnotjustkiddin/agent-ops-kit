// Turns market notes into the rules the kit enforces. Only an approved row, with a source and a grade, can become a rule.
import { InputError } from "./files.mjs";
import { isDate } from "./clock.mjs";

export const NOTE_COLUMNS = ["id", "finding", "field", "value", "source", "link", "checked_on", "grade", "status", "approved_by"];
const LISTS = ["area", "industry", "never_industry", "do_not_say", "topics", "avoid_signals"];
const split = v => v.split("|").map(s => s.trim()).filter(Boolean);

export function compileProfile(shape, notes) {
  const values = {}, from = {}, unused = [];
  for (const n of notes) {
    if (n.status !== "approved") { unused.push({ id: n.id, why: n.status === "proposed" ? "Waiting for a person" : `Marked "${n.status}"` }); continue; }
    if (!n.approved_by) throw new InputError(`market-notes.csv: ${n.id} says approved, but not by whom.`);
    if (!n.source || !/^https:\/\//.test(n.link) || !isDate(n.checked_on)) throw new InputError(`market-notes.csv: ${n.id} can't be a rule without a source, a link and the date you checked it.`);
    if (!["A", "B", "C"].includes(n.grade)) throw new InputError(`market-notes.csv: ${n.id} is approved with no evidence behind it (grade "${n.grade}"). Grade it A, B or C, or leave it as proposed.`);
    if (from[n.field]) {
      if (!LISTS.includes(n.field)) throw new InputError(`market-notes.csv: ${from[n.field].id} and ${n.id} both set "${n.field}". Keep one.`);
      values[n.field] = [...new Set([...values[n.field], ...split(n.value)])];
    } else { values[n.field] = LISTS.includes(n.field) ? split(n.value) : n.value; from[n.field] = { id: n.id, grade: n.grade, source: n.source, link: n.link }; }
  }
  const need = ref => {
    if (values[ref.from] === undefined) throw new InputError(`The profile needs "${ref.from}", and no approved row in market-notes.csv gives it.`);
    return values[ref.from];
  };
  const rules = shape.rules.map(({ values: v, range, days, ...r }) => {
    const ref = v || range || days, note = (need(ref), from[ref.from]);
    if (v) return { ...r, values: need(v), note };
    if (days) return { ...r, max_age_days: Number(need(days)), note };
    const m = /^(\d+)-(\d+)$/.exec(need(range));
    if (!m) throw new InputError(`market-notes.csv: ${note.id} must look like 40-400.`);
    return { ...r, min: Number(m[1]), max: Number(m[2]), note };
  });
  const words = Object.fromEntries(shape.words.map(k => [k, need({ from: k })]));
  return { ...shape, rules, words: undefined, ...words, never: { ...shape.never, industries: need(shape.never.industries) }, avoid_signals: values.avoid_signals || [], provenance: from, unused };
}
