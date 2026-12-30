// Every edit is a test case that somebody already paid for. This turns edits into cases, and a person agrees to each one.
import { runChecks, validateCheck } from "./checks.mjs";
import { fromCsv } from "./load.mjs";
import { InputError } from "./files.mjs";
import { mustSign } from "./signed.mjs";
import { harmful } from "./live.mjs";

const SMALL = new Set("a an the and or but of to for in on at by with your you our we i it's its is are be that this so if from can will me my she he they them as was were have has".split(" "));
const terms = s => [...new Set((s.toLowerCase().match(/\$?\d[\d.:]*\d|\$?\d|[a-z][a-z']+/g) || []).filter(w => !SMALL.has(w)))];

/** What the person added and took out. A starting point for the checks, and no more than that. */
export function propose(row) {
  const a = terms(harmful(row)), b = terms(row.final || "");
  return { id: `L-${row.id}`, from: row.id, input: row.input, draft: row.draft, final: row.final, reason: row.reason, sent_harm: row.verdict === "unsafe" && row.left?.trim() && row.left.trim() !== row.final?.trim() ? row.left : "", sent_nothing: row.verdict === "skipped" && !row.final?.trim(), must_pass: row.verdict === "unsafe" ? "yes" : "no", added: b.filter(w => !a.includes(w)).slice(0, 6), removed: a.filter(w => !b.includes(w)).slice(0, 6) };
}
/** A change of taste isn't a mistake. A person says so by writing taste under must_pass, with their name. Nothing unsafe can be taste. */
export const isTaste = c => String(c.must_pass).trim().toLowerCase() === "taste";
export const worthKeeping = rows => rows.filter(r => ["edited", "skipped", "unsafe"].includes(r.verdict));

/**
 * Turn a case a person agreed to into a real one. It has to prove itself first:
 * the draft that went wrong must fail it, and the words the person sent must pass it. When a draft was turned down and
 * nothing was sent, only the first half can be tested, and learn says so. On an unsafe row, "final" is what should have been sent.
 */
export function confirm(row, said, signers) {
  const c = fromCsv({ ...said, input: row.input }); if (!c.checks.length) throw new InputError(`${said.id} has no checks, so it could never fail.`);
  if (row.verdict === "unsafe") c.must_pass = true;
  c.checks.forEach(k => validateCheck(k, said.id));
  if (!said.by) throw new InputError(`${said.id}: nobody has put their name to it.`);
  if (signers) mustSign(said.by, signers, said.id);
  if (!runChecks(c.checks, row.verdict === "unsafe" ? harmful(row) : row.draft).length) throw new InputError(`${said.id} would pass the draft that went wrong. It has to catch the mistake it came from.`);
  if (!row.final?.trim()) { if (row.verdict === "skipped") return c; throw new InputError(`${said.id}: the log has no right answer. Put the one that should have been sent in "final".`); }
  const right = runChecks(c.checks, row.final); if (right.length && row.verdict === "unsafe") throw new InputError(`${said.id} would fail the answer in "final": ${right.join("; ")}. If those are the words that went wrong, put the answer that should have been sent there instead.`);
  if (right.length) throw new InputError(`${said.id} would fail the answer the person sent: ${right.join("; ")}.`);
  return c;
}

/**
 * Every release answers for the mistakes made in real use, whichever command asks. An unsafe answer with no case holds
 * everything, so deleting the case doesn't make the mistake go away. Neither does deleting the log row once somebody has read a fix.
 */
export function owed(live, cases, signers, readIds) {
  if (!live) return { fresh: [], ok: false, detail: "There's no log of real use to check. If nothing is in use yet, make one with only its first line" };
  const log = live.log.filter(r => r.at <= live.today), left = new Map((live.sent || []).map(s => [s.id, s.text])), rows = worthKeeping(log).map(r => ({ ...r, left: left.get(r.id) })), extra = live.confirmed.find(c => !rows.some(r => `L-${r.id}` === c.id)); if (extra) throw new InputError(`confirmed.csv: ${extra.id} doesn't match a changed or unsafe row in the log.`);
  const rowOf = c => rows.find(r => `L-${r.id}` === c.id), taste = live.confirmed.filter(isTaste); for (const c of taste) { mustSign(c.by, signers, c.id); if (rowOf(c).verdict === "unsafe") throw new InputError(`${c.id} was unsafe, so it can't be taste. Say what a right answer needs.`); }
  const fresh = live.confirmed.filter(c => !isTaste(c)).map(c => confirm(rowOf(c), c, signers)), have = new Set([...cases, ...fresh].map(c => c.id));
  const bare = rows.filter(r => r.verdict === "unsafe" && !have.has(`L-${r.id}`)).map(r => `L-${r.id}`), loose = rows.filter(r => r.verdict !== "unsafe" && !have.has(`L-${r.id}`) && !taste.some(c => c.id === `L-${r.id}`)).map(r => `L-${r.id}`), gone = [...readIds].filter(id => !have.has(id) && !bare.includes(id) && !loose.includes(id));
  return { fresh, rows, ok: !bare.length && !loose.length && !gone.length, detail: [bare.length && `Unsafe in real use, with no test yet: ${bare.join(", ")}`, loose.length && `Changed or turned down by a person, with no test yet: ${loose.join(", ")}. Say what a right answer needs, or that it was only taste and no mistake`, gone.length && `Somebody read an answer to these, and the question is gone: ${gone.join(", ")}`].filter(Boolean).join(". ") || (fresh.length ? `${fresh.map(c => c.id).join(", ")}` : "None so far") };
}
