// From questions people really asked to a batch of cards. A question with no proof behind it goes on a list for the owner, not into a script.
import { plain } from "./files.mjs"; import { gate, batchGate } from "./gate.mjs";
const matches = (text, asks) => asks.some(a => (" " + plain(text) + " ").includes(plain(a)));
export function topics(signals, proof, used, winners) {
  const open = [], asked = new Map(proof.map(p => [p.proof_id, []]));
  for (const s of signals.filter(s => s.kind !== "post" && s.question)) {
    const p = proof.find(p => matches(s.text, p.asks)); if (p) asked.get(p.proof_id).push(s); else open.push(s);
  }
  const list = proof.filter(p => !used.has(p.proof_id) && asked.get(p.proof_id).length).map(p => { const from = asked.get(p.proof_id); return { proof: p, from, points: from.reduce((n, s) => n + (winners.has(s.on) ? 2 : 1), 0) }; }).sort((a, b) => b.points - a.points || a.proof.proof_id.localeCompare(b.proof.proof_id));
  return { list, open };
}
/** Never the same pattern twice in a row. Take the best-asked topic whose pattern differs from the last one. If only one pattern is left, those topics wait for the next batch. */
export function arrange(list) {
  const left = [...list], out = [];
  while (left.length) {
    const count = p => left.filter(t => t.proof.pattern === p).length, last = out.at(-1)?.proof.pattern, can = left.filter(t => t.proof.pattern !== last); if (!can.length) break;
    const most = can.find(t => count(t.proof.pattern) > left.length / 2) || can[0]; out.push(most); left.splice(left.indexOf(most), 1);
  }
  return out;
}
/** The 80/20 split. Until our own results have settled something, there's nothing to keep, so every card is a test. */
export function planTest({ cycle, size, share, rules }) {
  const won = rules.find(r => r.check === "hook_kinds" && r.status !== "off");
  if (!won) return { test_id: `T-${cycle}`, cycle, lane: "instagram-trial", variable: "kind of hook", arms: ["claim", "question"], tests: size, keeps: 0, why: "Our own results haven't settled anything yet, so the whole batch tests one thing." };
  const next = ["number", "break", "theirs"].find(k => !won.value.includes(k)), n = Math.max(1, Math.round(size * share));
  return { test_id: `T-${cycle}`, cycle, lane: "instagram-trial", variable: "kind of hook", arms: [won.value[0], next], tests: n, keeps: size - n, why: `${size - n} cards use what worked. ${n} tests a ${next} against a ${won.value[0]}.` };
}
/** A model can send back anything. Say what's missing, and give it its second try, instead of falling over. */
const misshapen = d => { const s = v => typeof v === "string" && v.trim(); return !d || typeof d !== "object" ? "It wasn't a card." : !Array.isArray(d.hooks) || !d.hooks.length || d.hooks.some(h => !s(h?.kind) || !s(h.text) || !s(h.screen)) ? "Every hook needs a kind, its text and the words on screen." : !Array.isArray(d.keep) || d.keep.length !== 2 || d.keep.some(i => !d.hooks[i]) ? "Keep has to point at two of the hooks." : !Array.isArray(d.body) || !d.body.length || d.body.some(b => !s(b?.id) || !s(b.say) || !["wide", "punch", "tight"].includes(b.frame)) ? "Every beat needs an id, a line to say, and a frame: wide, punch or tight." : !d.ask || !["title", "promise", "took", "change"].every(k => s(d[k])) ? "It needs a title, a promise, what it took, what it changed, and an ask." : null; };
export async function writeCards({ cycle, picks, plan, patterns, rules, proof, voice, studied, consents = [], lanes = null, now = null, writer, tries = 2 }) {
  const cards = [], refused = [], gone = [];
  for (const [i, t] of picks.entries()) {
    const p = t.proof, pat = patterns.find(x => x.pattern_id === p.pattern), mode = i >= picks.length - plan.tests ? "test" : "keep", card_id = `C${cycle}-${String(i + 1).padStart(2, "0")}`;
    const brief = { card_id, mode, topic: p.topic, proof: p, audience: p.audience, pattern: pat, hook_kinds: mode === "test" ? plan.arms : [plan.arms[0], plan.arms[0]], rules, voice };
    let ok = null, notes = [];
    for (let n = 1; n <= tries && !ok; n++) {
      const d = await writer.card({ ...brief, attempt: n, notes }), broken = misshapen(d); if (broken) { notes = [{ rule: "shape", says: "A card has the fields the kit asked for", problem: broken }]; refused.push({ card_id, attempt: n, title: d?.title || p.topic, line: "", bad: notes }); continue; }
      const card = { card_id, cycle, source_id: t.from[0].source_id, asked_by: t.from.map(s => s.source_id), asked: t.from.map(s => ({ source_id: s.source_id, text: s.text, where: s.from || (s.kind === "own comment" ? `under ${s.on}` : `comment on ${s.on}`), at: s.asked_at || s.found_at })), on_post: t.from[0].on || null, proof_id: p.proof_id, pattern_id: p.pattern, studied: pat.winners, audience: p.audience, mode, attempt: n, rule_ids: rules.filter(r => r.status !== "off").map(r => r.id), topic: p.topic, title: d.title, promise: d.promise, why_now: d.why_now, proof: p.fact, page: p.page || null, took: d.took, change: d.change, hooks: d.hooks.map((h, j) => ({ hook_id: `${card_id}-h${j + 1}`, ...h })), keep: d.keep, body: d.body, ask: d.ask, asides: Array.isArray(d.asides) ? d.asides : [], about: d.about && typeof d.about === "object" ? Object.fromEntries(["people", "paid_by", "ai_media"].filter(f => f in d.about).map(f => [f, d.about[f]])) : null /* a draft says who is in it. It can't say somebody has settled it */, status: "waiting" };
      const bad = gate(card, rules, { studied, proof, voice, consents, lanes, now });
      if (mode === "test" && plan.arms.some((a, j) => card.hooks[card.keep[j]]?.kind !== a)) bad.push({ rule: plan.test_id, says: "The two hooks have to be the two things we're testing", problem: `Wanted ${plan.arms.join(" and ")}.` });
      if (bad.length) { notes = bad; refused.push({ card_id, attempt: n, title: card.title, line: card.hooks[card.keep[0]]?.text, bad }); } else ok = card;
    }
    if (ok) cards.push(ok); else gone.push({ card_id, topic: p.topic });
  }
  return { cards, refused, gone, batch: batchGate(cards, rules) };
}
