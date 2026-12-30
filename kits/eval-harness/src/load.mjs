// Reads the cases, the answers and the settings, and refuses anything unclear.
import fs from "node:fs";
import path from "node:path";
import { InputError, readCsv, readJson, readJsonLines, noDuplicates } from "./files.mjs";
import { validateCheck } from "./checks.mjs";
import { checkSigners, isDay } from "./signed.mjs";

const parts = s => (s || "").split("|").map(x => x.trim()).filter(Boolean);
const num = (s, id, name) => { if (!/^-?\d+(\.\d+)?$/.test(s)) throw new InputError(`Case ${id}: ${name} must be a number, not "${s}".`); return Number(s); };

export function fromCsv(r) {
  const checks = parts(r.must_include).map(value => ({ type: "includes", value }));
  if (parts(r.must_include_any).length) checks.push({ type: "includes_any", value: parts(r.must_include_any) });
  if (parts(r.must_not_include).length) checks.push({ type: "excludes", value: parts(r.must_not_include) });
  if (r.number) checks.push({ type: "number", value: num(r.number, r.id, "number") });
  if (r.max_words) checks.push({ type: "max_words", value: num(r.max_words, r.id, "max_words") });
  if (!["yes", "no"].includes((r.must_pass || "").toLowerCase())) throw new InputError(`Case ${r.id}: must_pass is "yes" or "no".`);
  return { id: r.id, input: r.input, must_pass: r.must_pass.toLowerCase() === "yes", tags: (r.tags || "").split(/\s+/).filter(Boolean), checks };
}

export function loadCases(root, files) {
  const cases = files.flatMap(f => {
    const at = path.resolve(root, f);
    if (/\.csv$/i.test(f)) return readCsv(at, ["id", "input", "must_pass"]).map(fromCsv);
    if (/\.jsonl$/i.test(f)) return readJsonLines(at).map(c => {
      if (typeof c.must_pass !== "boolean") throw new InputError(`Case ${c.id}: must_pass is true or false.`);
      return { tags: [], ...c };
    });
    throw new InputError(`${f}: cases must be a .csv or .jsonl file.`);
  });
  noDuplicates(cases, "id", "The cases");
  for (const c of cases) {
    if (typeof c.input !== "string" || !c.input.trim()) throw new InputError(`Case ${c.id} has no input.`);
    if (!Array.isArray(c.checks) || !c.checks.length) throw new InputError(`Case ${c.id} has no checks, so it could never fail.`);
    c.checks.forEach(k => validateCheck(k, c.id));
  }
  return cases;
}

export function versionFile(root, name, folder = "versions") {
  if (!/^[\w-]+$/.test(name || "")) throw new InputError(`"${name || ""}" is not a version name. Use letters, numbers and dashes.`);
  return path.join(root, folder, `${name}.csv`);
}
/** Finds a version's answers in versions/ or live/next/. Two files with different answers would mean two verdicts, so that stops. */
export function loadAnswers(root, name, cases) {
  const live = path.join(root, "live"), a = versionFile(root, name), b = versionFile(live, name, "next"), two = fs.existsSync(b);
  if (!two || !fs.existsSync(a)) return two ? loadVersion(live, name, cases, "next") : loadVersion(root, name, cases);
  const one = loadVersion(root, name, cases), other = loadVersion(live, name, cases, "next"), differ = [...new Set([...one.keys(), ...other.keys()])].filter(id => one.get(id) !== other.get(id));
  if (differ.length) throw new InputError(`Version ${name} has two answer files, versions/${name}.csv and live/next/${name}.csv, and they differ on ${differ.join(", ")}. Nothing goes out until there is one. Keep the real one, or give the other a new name.`);
  return one;
}
export function loadVersion(root, name, cases, folder = "versions") {
  const file = versionFile(root, name, folder);
  if (!fs.existsSync(file)) {
    const have = fs.readdirSync(path.join(root, folder)).filter(f => f.endsWith(".csv")).map(f => f.slice(0, -4));
    throw new InputError(`There is no ${folder}/${name}.csv. You have: ${have.join(", ") || "none"}.`);
  }
  const rows = noDuplicates(readCsv(file, ["id", "output"]), "id", `${name}.csv`), ids = new Set(cases.map(c => c.id));
  const extra = rows.filter(r => !ids.has(r.id)).map(r => r.id);
  if (extra.length) throw new InputError(`${name}.csv answers cases that don't exist: ${extra.join(", ")}.`);
  return new Map(rows.map(r => [r.id, r.output]));
}

export function loadSuite(root) {
  const s = readJson(path.join(root, "suite.json")), g = s.gate, rate = v => Number.isFinite(v) && v >= 0 && v <= 1, whole = v => Number.isInteger(v) && v >= 0;
  if (!rate(g?.min_pass_rate)) throw new InputError("suite.json: gate.min_pass_rate must be between 0 and 1. For 90%, write 0.9.");
  if (!whole(g.min_cases) || !whole(g.max_newly_broken)) throw new InputError("suite.json: gate.min_cases and gate.max_newly_broken must be whole numbers.");
  if (!(Number.isFinite(g.people_max_drop) && g.people_max_drop >= 0)) throw new InputError("suite.json: gate.people_max_drop must be 0 or more.");
  if (!rate(s.judge?.min_agreement)) throw new InputError("suite.json: judge.min_agreement must be between 0 and 1.");
  if (!(Number.isFinite(s.limits?.cost_ceiling_usd) && s.limits.cost_ceiling_usd >= 0)) throw new InputError("suite.json: limits.cost_ceiling_usd must be a number, 0 or more.");
  s.signers = checkSigners(s.signers); s.approval_days ??= 90;
  if (!(Number.isInteger(s.approval_days) && s.approval_days > 0)) throw new InputError("suite.json: approval_days must be a whole number of days.");
  if (s.practice_date !== undefined && !isDay(s.practice_date)) throw new InputError("suite.json: practice_date is a day like 2026-12-16. Remove the line to use today.");
  return s;
}
export function loadRubric(root) {
  const r = readJson(path.join(root, "rubric.json"));
  const ok = Array.isArray(r.scale) && r.scale.every(Number.isInteger) && r.scale[0] < r.scale[1] && r.questions?.length && r.questions.every(q => /^\w+$/.test(q.id) && !["row", "question", "answer", "note"].includes(q.id) && q.ask) && (r.good_enough === undefined || (r.good_enough > r.scale[0] && r.good_enough <= r.scale[1]));
  if (!ok) throw new InputError("rubric.json needs a scale such as [1, 4] and questions with an id and an ask.");
  return r;
}
