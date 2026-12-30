// The script gate. Each rule in rules.json names a check in here. A rule with no check is refused, because nothing would enforce it.
import { InputError, words, plain } from "./files.mjs"; import { openProof, unproven, lifted, undeclared, whoProblems } from "./claims.mjs";
const wc = t => words(t).length, kept = c => c.keep.map(i => c.hooks[i]);
const cap = s => `“${s}”`;
/** Every word on a card that a viewer could see or hear. A check that reads only some of them can be walked round. */
export const seen = c => [c.title, c.promise, ...c.hooks.flatMap(h => [h.text, h.screen]), ...c.body.map(b => b.say), ...[].concat(c.ask).map(a => a?.text)].filter(Boolean);
export const CHECKS = {
  words_total: (c, [lo, hi]) => { const n = Math.max(...kept(c).map(h => wc(h.text))) + c.body.reduce((a, b) => a + wc(b.say), 0); return n < lo || n > hi ? `${n} words. It should be ${lo} to ${hi}.` : null; },
  first_line_words: (c, n) => { const h = c.hooks.find(h => wc(h.text) > n); return h ? `A hook is ${wc(h.text)} words: ${cap(h.text)} The limit is ${n}.` : null; },
  screen_words: (c, n) => { const h = c.hooks.find(h => wc(h.screen) > n); return h ? `The words on screen are too long to read in time: ${cap(h.screen)}` : null; },
  hooks_written: (c, n) => c.hooks.length !== n ? `${c.hooks.length} hooks. Write ${n}.` : new Set(c.hooks.map(h => h.kind)).size < n - 1 ? "The hooks are nearly all the same kind." : c.keep.length !== 2 || c.keep[0] === c.keep[1] || !kept(c).every(Boolean) ? "Keep two of the hooks." : null,
  copied_run: (c, n, x) => lifted([...seen(c).map(s => [s]), ...kept(c).filter(Boolean).map(h => [h.text, ...c.body.map(b => b.say), c.ask?.text])], x.studied, n),
  needs_proof: (c, _, x) => openProof(x.proof.find(p => p.proof_id === c.proof_id)).problem,
  numbers_in_proof: (c, _, x) => { const p = openProof(x.proof.find(p => p.proof_id === c.proof_id)); if (p.problem) return null /* needs_proof has said so */; const u = unproven(seen(c).join("\n"), p, c.asides)[0]; return u ? `${cap(u.sentence)} The number ${cap(u.figure)} isn't in proof ${c.proof_id}.` : null; },
  people_and_paid: (c, _, x) => undeclared(c.about) ? "It doesn't say who's in it, who paid, or whether AI made a lifelike picture. Silence isn't “nobody”." : whoProblems(seen(c).join("\n"), c.about, { consents: x.consents, known: x.voice.known_names, now: x.now, lanes: x.lanes })[0] || null,
  cue_words: c => { const b = c.body.find(b => b.cue && (!b.cue.asset || !` ${plain(b.say)} `.includes(` ${plain(b.cue.word)} `))); return b ? `Beat ${b.id} should cut on ${cap(b.cue.word)}, but the word isn't in the line.` : null; },
  removable_beat: (c, n) => c.body.filter(b => b.removable).length < n ? "No beat can come out. Short platforms need one that can." : c.body[0].removable || c.body.at(-1).removable ? "The first and last beats have to stay." : null,
  one_ask: (c, n) => [].concat(c.ask).filter(a => a.kind !== "none").length > n ? "More than one ask." : null,
  comment_ask_live: (c, live) => !live && (c.ask.kind === "comment" || /\b[Cc]omment\s+["“']?[A-Z]{3,}/.test([c.ask.text, ...c.body.map(b => b.say)].join(" "))) ? "It asks people to comment a word, and nobody has set up the reply." : null,
  never_say: (c, _, x) => { const t = " " + plain([c.promise, c.ask.text, ...c.hooks.map(h => h.text), ...c.body.map(b => b.say)].join(" ")) + " ", w = x.voice.never_say.find(w => t.includes(` ${plain(w)} `)); return w ? `${cap(w)} is on the never-say list.` : null; },
  hook_kinds: (c, kinds) => { if (c.mode !== "keep") return null; const h = kept(c).find(h => !kinds.includes(h.kind)); return h ? `It opens on a ${h.kind}: ${cap(h.text)} Our own results say open on a ${kinds.join(" or ")}.` : null; },
};
const first = (t, n) => words(plain(t)).slice(0, n).join(" ");
export const BATCH = {
  batch_first_words: (cs, n) => { const seen = {}; for (const c of cs) for (const h of kept(c)) { const k = first(h.text, n); if (seen[k]) return `${seen[k]} and ${c.card_id} both open with ${cap(k)}.`; seen[k] = c.card_id; } return null; },
  batch_shapes: cs => { const i = cs.findIndex((c, i) => i && c.pattern_id === cs[i - 1].pattern_id); return i > 0 ? `${cs[i - 1].card_id} and ${cs[i].card_id} use the same pattern back to back.` : null; },
  batch_question_endings: (cs, share) => { const n = cs.filter(c => /\?\s*$/.test(c.body.at(-1).say)).length; return n > cs.length * share ? `${n} of ${cs.length} cards end on a question.` : null; },
};
export function checkRules(rules) {
  const ids = new Set();
  for (const r of rules) { if (!CHECKS[r.check] && !BATCH[r.check]) throw new InputError(`Rule ${r.id} says "${r.says}", but nothing checks it. Add a check called "${r.check}" to src/gate.mjs, or take the rule out.`); if (ids.has(r.id)) throw new InputError(`There are two rules called ${r.id}.`); ids.add(r.id); }
  return rules;
}
const live = r => r.status !== "off";
export const gate = (card, rules, x) => rules.filter(r => live(r) && CHECKS[r.check]).map(r => ({ rule: r.id, says: r.says, problem: CHECKS[r.check](card, r.value, x) })).filter(r => r.problem);
export const batchGate = (cards, rules) => rules.filter(r => live(r) && BATCH[r.check]).map(r => ({ rule: r.id, says: r.says, problem: BATCH[r.check](cards, r.value) })).filter(r => r.problem);
