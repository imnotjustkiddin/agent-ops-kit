// One idea, eight native versions, one queue. Nothing here can post. It decides what may go, and when.
import { plain, words, print, plus, day, hours } from "./files.mjs"; import { fit } from "./edit.mjs"; import { lifted, openProof, unproven, whoProblems, signEdit, allRead, askWho, linesWith } from "./claims.mjs";
const row = (card, lane, hook, text, more) => ({ post_id: `P-${card.card_id}-${lane}${more.letter ? "-" + more.letter : ""}`, cycle: card.cycle, card_id: card.card_id, source_id: card.source_id, proof_id: card.proof_id, pattern_id: card.pattern_id, rule_ids: card.rule_ids, hook_id: hook.hook_id, hook_kind: hook.kind, mode: card.mode, lane, text, about: card.about, asides: card.asides || [], status: "waiting", due: null, ...more });
/** The two trial versions. They share a caption on purpose, so the video is the only thing that differs. */
export const trialPosts = (card, edits, v) => edits.map(e => row(card, "instagram-trial", card.hooks.find(h => h.hook_id === e.hook_id), v.reels, { letter: e.edit_id.at(-1), edit_id: e.edit_id, seconds: e.seconds }));
/** After the trial: the winner goes to followers, and its opening goes everywhere else in that platform's own words. */
export function versions(card, winner, v, lanes) {
  const hook = card.hooks.find(h => h.hook_id === winner.hook_id), spare = card.body.filter(b => b.removable).map(b => b.id), out = [], held = [];
  for (const l of lanes.filter(l => l.lane !== "instagram-trial")) {
    const text = { "instagram-reels": v.reels, "instagram-carousel": v.carousel || (v.reels ? `${card.promise} ${card.ask.text}`.trim() : ""), tiktok: v.tiktok, "youtube-shorts": v.shorts, linkedin: v.linkedin, x: v.x, threads: v.threads }[l.lane];
    const more = { edit_id: null };
    if (l.kind === "video") { const f = fit(winner, l.video.max, spare); if (!f || f.seconds < l.video.min) { held.push({ lane: l.lane, why: `${winner.seconds} seconds won't fit ${l.video.min} to ${l.video.max}.` }); continue; } Object.assign(more, { edit_id: winner.edit_id, seconds: f.seconds, drop: f.drop }); }
    if (l.lane === "instagram-reels") more.graduated_from = `P-${card.card_id}-instagram-trial-${winner.edit_id.at(-1)}`;
    if (l.kind === "carousel") more.slides = v.slides;
    out.push(row(card, l.lane, hook, text, more));
  }
  return { posts: out, held };
}
const grams = (t, n = 3) => { const w = words(plain(t)), s = new Set(); for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(" ")); return s; };
export const overlap = (a, b) => { const x = grams(a), y = grams(b); if (!x.size || !y.size) return plain(a) === plain(b) ? 1 : 0; let n = 0; for (const g of x) if (y.has(g)) n++; return n / Math.min(x.size, y.size); };
export const texts = p => [p.text, ...(p.slides || []).flatMap(s => [s.t, s.b])].filter(Boolean);
/** Checked when a post is made, and again on the day it goes out: copied words, numbers with no proof, and people who haven't said yes. */
export function truths(p, lane, cfg) {
  const bad = [], all = texts(p), c = lifted([all, ...(p.slides ? [p.slides.map(s => s.t), p.slides.map(s => s.b)] : [])], cfg.studied, cfg.copy_words || 6); if (c) bad.push(c);
  if (cfg.proof) { const f = openProof(cfg.proof.find(q => q.proof_id === p.proof_id)), u = f.problem ? null : unproven(all.join("\n"), f, p.asides)[0]; if (f.problem) bad.push(f.problem); else if (u) bad.push(`“${u.sentence}” The number “${u.figure}” isn't in proof ${p.proof_id}.`); }
  return [...bad, ...whoProblems(all.join("\n"), p.about, { consents: cfg.consents, known: cfg.known_names, lane: lane.lane, now: cfg.now, cleared: cfg.cleared, lanes: cfg.lanes })];
}
/** What a platform, or a reader who follows you twice, would object to. */
export function postGate(p, others, lane, cfg) {
  const bad = [], n = words(p.text).length;
  if (!p.text) bad.push("There are no words.");
  if (p.text.length > lane.caption_max) bad.push(`${p.text.length} characters. ${lane.lane} allows ${lane.caption_max}.`);
  if (lane.words && (n < lane.words.min || n > lane.words.max)) bad.push(`${n} words. We write ${lane.words.min} to ${lane.words.max} here.`);
  const said = " " + plain([p.text, ...(p.slides || []).map(s => `${s.t} ${s.b}`)].join(" ")) + " ", never = (cfg.never_say || []).find(w => said.includes(` ${plain(w)} `)); if (never) bad.push(`“${never}” is on the never-say list.`);
  bad.push(...truths(p, lane, cfg));
  if (p.slides) {
    if (p.slides.length < 5 || p.slides.length > 10) bad.push(`${p.slides.length} slides. Use 5 to 10.`);
    if (words(p.slides[0].t).length > 12) bad.push("Slide 1 is over 12 words.");
    p.slides.forEach((s, i) => { const k = words(`${s.t} ${s.b}`).length; if (k > 40) bad.push(`Slide ${i + 1} has ${k} words. The limit is 40.`); });
  }
  const family = q => q.post_id === p.graduated_from || p.post_id === q.graduated_from || (p.lane === "instagram-trial" && q.lane === "instagram-trial" && q.card_id === p.card_id) || (q.lane === "instagram-trial" && p.lane === "instagram-reels" && q.card_id === p.card_id);
  const twin = others.find(q => q.post_id !== p.post_id && !family(q) && overlap(p.text, q.text) >= cfg.caption_overlap); if (twin) bad.push(`Too close to the words on ${twin.post_id}. Write it again for this platform.`);
  const last = others.filter(q => q.lane === p.lane && q.post_id !== p.post_id).slice(-(cfg.look_back - 1)), same = last.filter(q => q.pattern_id === p.pattern_id && q.hook_kind === p.hook_kind).length + 1;
  if (same > cfg.same_limit) bad.push(`${same} of the last ${last.length + 1} here would have the same shape and the same kind of opening. The limit is ${cfg.same_limit}.`);
  return bad;
}
const TOUCHY = /\p{Sc}|\b\d[\d,.]*\s?(?:k\b|usd|gbp|eur|dollars?|bucks|pounds?|quid|euros?|pence|cents)\b|\b(?:prices?|pricing|priced|costs?|fees?|refunds?|discounts?|guarantees?d?|deposit|half price|money back|free of charge|cures?d?|heals?|healing|pain|allerg\w+|diagnos\w+|symptoms?|medicines?|dos(?:e|age)|lose weight|sue|lawsuit|illegal|promise you)\b/iu;
/** Words that say why a post needs a person. This list only gives the reason. Leaving a word off it never lets a post out, because mayGo() asks by default. */
export const alwaysAsk = (text, list) => list.find(w => /[^\w\s-]/.test(w) ? text.toLowerCase().includes(w.toLowerCase()) : (" " + plain(text) + " ").includes(` ${plain(w)} `)) || text.normalize("NFKC").match(TOUCHY)?.[0] || null;
/** Anything like a price or a promise. The kit matches numbers and can't tell what a line means, so these never go on a spot check, even in words a person has read. */
const COUNT = "(?:\\d[\\d,.]*|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)";
const OFFER = new RegExp(`\\b${COUNT}(?:\\s\\w+)?\\s(?:an?|per|each|every|for|off|only|all in)\\b|\\b(?:from|only|just|for|at|under)\\s${COUNT}\\b|\\b(?:we|i)\\s(?:always|never|only|can|do|don't|make sure)\\b|\\b(?:charg(?:e|es|ed|ing)|pay|pays|paid|paying|payment|free|cheap(?:er|est)?|money|worth|afford|rates?|quotes?|bills?|save (?:you|money|on|up)|tenners?|fivers?|quid|grand|cash|deals?|(?:big|summer|winter|spring) sale|(?:on|for|in the) sale|on offer|half off|get one|(?:per ?cent|%) (?:less|off|cheaper)|lifetime|or (?:it's|we|your)|come back until|(?:can't|cannot) lose|no obligation|settle up|vouchers?|bonus|swap your|(?:our|the) (?:lowest|best)|lowest ever|same day|first time, every|fixed first time|on us|on the house|no extra|if it (?:breaks|fails|stops|doesn't)|if you (?:hate|don't|aren't)|we (?:fix|replace|cover|repair|refund)|promises?|promised|guarant\\w+|warrant\\w+|assur\\w+|certain|ensures?|proven|risk|always|never|every time|will|won't)\\b|(?:'ll)\\b|\\/(?:mo|month|yr|year|hr|hour|week|day)\\b`, "i");
export const offerIn = t => t.normalize("NFKC").replace(/[‘’]/g, "'").match(OFFER)?.[0].trim() || null;
/** May this go on a spot check? Only when a person has already said yes to every sentence in it. No list of bad words can prove new words are safe. */
export function mayGo(p, card, list, earned, cfg = {}) {
  const all = texts(p), w = alwaysAsk(all.join(" "), list), a = p.about; if (w) return { go: "ask", own: true, why: `It says “${w}”. That always goes to a person, on its own.` };
  if (a?.people?.length || a?.paid_by || a?.ai_media) return { go: "ask", own: true, why: "Somebody real is in it, somebody paid, or AI made a lifelike picture. That always goes to a person, on its own." };
  const names = askWho(all.join("\n"), a, cfg.known_names, cfg.consents, cfg.cleared); if (names.length) return { go: "ask", own: true, names, why: `Is ${names.slice(0, 5).map(n => `“${n}”`).join(" or ")} a real person? I only see a capital letter. The line is ${[...new Set(names.slice(0, 5).flatMap(n => linesWith(all.join("\n"), n)))].map(l => `“${l}”`).join(" ")} A yes to this post says no, it isn't.` };
  if (cfg.cleared?.length) return { go: "ask", own: true, why: `${cfg.cleared[0].by} said nobody real is in ${[...new Set(cfg.cleared.map(c => `“${c.line}”`))].join(" ")} It still needs a yes on its own.` };
  if (earned.go === "auto" && cfg.script) return { go: "ask", why: `This lane has earned spot checks, but the script behind this post ${cfg.script}. A spot check leans on that yes, so a person reads the post.` };
  const offer = earned.go === "auto" && offerIn(all.join("\n")); if (offer) return { go: "ask", why: `This lane has earned spot checks, but “${offer}” may be a price or a promise. The kit can't tell if it's one you'd keep, so a person reads it.` };
  if (earned.go === "auto" && !allRead(all, card)) return { go: "ask", why: "This lane has earned spot checks, but nobody has read these words yet. The kit can't tell if new words are safe, so a person reads them." };
  return earned;
}
/** The first day this account has room. New accounts start at one a day. A trial that's shown to followers isn't a second post. */
export function place(p, account, earliest, all, laneOf, start, cal) {
  if (p.graduated_from) return plus(earliest, 0, cal.hour);
  for (let d = 0; d < 200; d++) {
    const when = plus(earliest, d, cal.hour), since = Math.max(0, hours(start, when) / 24), cap = Math.min(cal.never_over, cal.ramp.filter(r => r.from_day <= since).at(-1).a_day), there = all.filter(q => q.due && !q.graduated_from && q.status !== "skipped" && laneOf(q.lane).account === account && day(q.due) === day(when)).length;
    if (there < cap) return new Date(Date.parse(when) + there * cal.minutes_apart * 6e4).toISOString().slice(0, 19) + "Z";
  }
  throw Error("No room in the calendar.");
}
/** What the yes covers: the words, the slides, the place, the video, and what was said about people and money. "media" is the finished file's fingerprint, once a real renderer gives one. */
export const sign = (p, edit = null, media = null) => print(JSON.stringify([p.text, p.slides || null, p.edit_id, p.drop || null, p.lane, p.about || null, p.asides || [], edit && signEdit(edit), media]));
