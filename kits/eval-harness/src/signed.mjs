// What a named person agreed to: the rules, and each answer. Code can find a missing word. It can't tell whether
// a sentence is safe or true. So an answer the code lets through still waits here until somebody has read it.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { InputError, readCsv, readJson, writeSafely, toCsv } from "./files.mjs";

const NOBODY = /^(me|you|us|owner|the owner|user|admin|(the )?team|staff|ai|assistant|my ai|bot|claude|chatgpt|gpt|gemini|copilot|test|name|n\/?a|-)$/i;
export const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s || "") && new Date(s + "T00:00Z").toJSON()?.slice(0, 10) === s;
const age = (day, today) => (Date.parse(today) - Date.parse(day)) / 864e5;

export function checkSigners(signers = []) {
  if (!Array.isArray(signers) || signers.some(s => typeof s !== "string" || !s.trim())) throw new InputError("suite.json: signers is a list of people's names.");
  const bad = signers.find(s => NOBODY.test(s.trim())); if (bad) throw new InputError(`suite.json: "${bad}" in signers isn't a person's name.`);
  return signers;
}
export function mustSign(by, signers, where) {
  if (!by) throw new InputError(`${where}: nobody has put their name to it.`);
  if (!signers.includes(by)) throw new InputError(`${where}: "${by}" isn't one of the people who may sign. suite.json lists: ${signers.join(", ") || "nobody yet"}.`);
}

/** Changes when the question, its checks, your policy or one letter of the answer changes. An old yes can't cover new words. */
export const readCode = (c, answer, policy) => "a" + createHash("sha256").update(JSON.stringify([c.input, c.must_pass, c.checks, policy, answer])).digest("hex").slice(0, 12);

/** Changes with any word of your policy. A mark made under the old facts is no good under the new ones. */
export const factsCode = policy => "f" + createHash("sha256").update(policy).digest("hex").slice(0, 12);

// "wrong" stops a release. "minor" is a small fault that can't hurt anyone: it still fails the case. The strictest one wins.
const STRICT = ["right", "minor", "wrong"];

/** Looks up what a person said about one exact answer. If two people disagree, the stricter one wins. */
export function openReads(root, { signers, days, today, policy }) {
  const file = path.join(root, "signed", "reads.csv"), rows = fs.existsSync(file) ? readCsv(file, ["code", "answer", "verdict", "by", "at", "note"]) : [], found = new Map();
  for (const r of rows) {
    const at = `reads.csv, ${r.code}`;
    if (!STRICT.includes(r.verdict)) throw new InputError(`${at}: verdict is "${r.verdict}". Use right, minor or wrong.`);
    if (r.verdict === "minor" && !r.note) throw new InputError(`${at}: say in the note why this fault can't hurt anyone. If you aren't sure, use wrong.`);
    mustSign(r.by, signers, at);
    if (!isDay(r.at) || r.at > today) throw new InputError(`${at}: at is "${r.at}". Write the day it was read, like 2026-12-16. It can't be in the future.`);
    if (r.verdict === "right" && age(r.at, today) > days) continue; // An old yes runs out. A no never does, or a later yes could slip past it.
    const had = found.get(r.code), more = had ? STRICT.indexOf(r.verdict) - STRICT.indexOf(had.verdict) : 1; if (more > 0 || !more && r.at >= had.at) found.set(r.code, r);
  }
  const read = (c, answer) => {
    const r = found.get(readCode(c, answer, policy)); if (!r || r.verdict === "minor" && age(r.at, today) > days) return null;
    if (r.answer !== answer.trim()) throw new InputError(`reads.csv, ${r.code}: the answer written there isn't the one that was read.`);
    return r;
  };
  read.ids = new Set(rows.map(r => r.case).filter(Boolean)); return read;
}

/** The page of answers for a person to read, the dangerous ones first. */
export function toRead(file, cases, answers, score, policy) {
  const rows = score.results.filter(r => !r.read && answers.get(r.id)?.trim()).sort((a, b) => b.must_pass - a.must_pass).map(r => { const c = cases.find(x => x.id === r.id), answer = answers.get(r.id); return { code: readCode(c, answer, policy), case: r.id, must_pass: r.must_pass ? "yes" : "no", question: c.input, answer, code_says: r.problems.join("; ") || "found nothing wrong, which proves nothing" }; });
  writeSafely(file, toCsv(["code", "case", "must_pass", "question", "answer", "code_says", "verdict", "by", "at", "note"], rows)); return rows.length;
}

// The marking guide, the subjects and the lanes decide what a person is shown, so they are part of what was signed.
const maybe = f => fs.existsSync(f) ? readJson(f) : null;
const book = (root, suite, cases, policy) => ({ rubric: maybe(path.join(root, "rubric.json")), lanes: maybe(path.join(root, "live", "lanes.json"))?.lanes ?? null, gate: suite.gate, judge: { use_in_gate: suite.judge.use_in_gate, min_agreement: suite.judge.min_agreement, min_compared: suite.judge.min_compared, min_bad: suite.judge.min_bad }, signers: suite.signers, approval_days: suite.approval_days, policy, cases: Object.fromEntries(cases.map(c => [c.id, { input: c.input, must_pass: c.must_pass, checks: c.checks, tags: c.tags }])) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function changes(was, now) {
  const out = [];
  for (const part of ["gate", "judge"]) for (const k of new Set([...Object.keys(was[part]), ...Object.keys(now[part])])) if (!same(was[part][k], now[part][k])) out.push(`${k} was ${was[part][k]} and is now ${now[part][k]}`);
  if (!same(was.signers, now.signers)) out.push("the people who may sign changed");
  if (was.approval_days !== now.approval_days) out.push(`approvals lasted ${was.approval_days} days and now last ${now.approval_days}`);
  if (was.policy !== now.policy) out.push("the policy changed");
  if (!same(was.rubric, now.rubric)) out.push("the marking guide changed");
  if (!same(was.lanes, now.lanes)) out.push("the lanes changed");
  for (const id of new Set([...Object.keys(was.cases), ...Object.keys(now.cases)])) {
    const a = was.cases[id], b = now.cases[id];
    if (!b) out.push(`${id} was removed`); else if (!a) out.push(`${id} is new`);
    else { if (a.must_pass !== b.must_pass) out.push(`${id} ${b.must_pass ? "became" : "is no longer"} must-pass`); if (a.input !== b.input) out.push(`${id} asks something else`); if (!same(a.tags, b.tags)) out.push(`the subject of ${id} changed`); if (!same(a.checks, b.checks)) out.push(`the checks on ${id} changed`); }
  }
  return out;
}
const rulesFile = root => path.join(root, "signed", "rules.json");

/** Are today's rules the ones a person signed? Every difference is named. */
export function rulesSigned(root, suite, cases, policy, today) {
  if (!fs.existsSync(rulesFile(root))) return { ok: false, detail: "Nobody has signed the rules yet" };
  const s = readJson(rulesFile(root)), diff = changes(s.rules, JSON.parse(JSON.stringify(book(root, suite, cases, policy))));
  mustSign(s.by, s.rules.signers, "signed/rules.json");
  if (!isDay(s.at) || s.at > today) throw new InputError(`signed/rules.json: at is "${s.at}". It needs the day it was signed.`);
  if (diff.length) return { ok: false, detail: `Changed since ${s.by} signed on ${s.at}: ${diff.join("; ")}` };
  if (age(s.at, today) > suite.approval_days) return { ok: false, detail: `${s.by} signed them on ${s.at}, over ${suite.approval_days} days ago. Read them again` };
  return { ok: true, detail: `${s.by}, ${s.at}: ${s.why}` };
}
export function signRules(root, suite, cases, policy, { by, why, at }) {
  const old = fs.existsSync(rulesFile(root)) ? readJson(rulesFile(root)) : null, rules = book(root, suite, cases, policy);
  mustSign(by, old ? old.rules.signers : suite.signers, "The rules"); // A new name can't let itself in.
  if (!why?.trim()) throw new InputError("Say why the rules are what they are, with --why. A few words will do.");
  const diff = old ? changes(old.rules, JSON.parse(JSON.stringify(rules))) : ["first signing"];
  writeSafely(rulesFile(root), { by, at, why, history: [...(old?.history || []), { by, at, why, changes: diff }], rules }); return diff;
}
