// The whole loop, one stage at a time. Each stage reads the file before it and writes its own.
import fs from "node:fs"; import path from "node:path";
import { InputError, ROOT, readJson, write, hours, plus, day, nice, plain, stopFile, print } from "./files.mjs"; import { store } from "./store.mjs"; import * as spine from "./spine.mjs";
import { checkPosts, costCheck, score, hygiene, isOrder, isQuestion } from "./score.mjs"; import { teardown, saved, findPatterns } from "./teardown.mjs"; import { checkRules } from "./gate.mjs"; import { topics, arrange, planTest, writeCards } from "./cards.mjs";
import { editCard, differences, srt, ffmpeg } from "./edit.mjs"; import { trialPosts, versions, postGate, place, mayGo, sign, truths, texts } from "./queue.mjs"; import { NOT_A_PERSON, openProof, signCard, signEdit, peopleIn, paidIn, labelsFor, askWho, inWords, closest, beside, linesWith, signForms, formLines, formProblems, whoProblems } from "./claims.mjs"; import { seen } from "./gate.mjs"; import { hasNumbers, numbers, readTrial, scoreboard, propose, applyChange, dueSnapshots, customers } from "./learn.mjs"; import * as pages from "./reports.mjs";

export async function open({ out = path.join(ROOT, "output"), data = path.join(ROOT, "data"), config = path.join(ROOT, "config") } = {}) {
  const c = Object.fromEntries(["goals", "voice", "watch-list", "patterns", "engine", "lanes", "proof", "adapters"].map(n => [n, readJson(path.join(config, n + ".json"))]));
  const forms = path.join(config, "consents.json"); c.consents = fs.existsSync(forms) ? readJson(forms) : []; c.consents_raw = fs.existsSync(forms) ? fs.readFileSync(forms, "utf8") : "[]";
  const wants = (ok, name, what) => { if (!ok) throw new InputError(`config/${name}.json ${what}.`); };
  for (const n of ["watch-list", "patterns", "lanes", "proof", "consents"]) wants(Array.isArray(c[n]), n, "should be a list, in square brackets");
  wants(c.lanes.some(l => l.lane === "instagram-trial"), "lanes", "needs a lane called instagram-trial, because that's where openings are tested"); wants(Array.isArray(c.voice.never_say), "voice", 'needs a "never_say" list, even an empty one'); wants(Array.isArray(c.goals.always_a_person), "goals", 'needs an "always_a_person" list'); wants(c.goals.approvers?.names?.length, "goals", 'needs "approvers", with the names of the people who may say yes');
  const robot = c.goals.approvers.names.find(n => typeof n !== "string" || !n.trim() || NOT_A_PERSON.test(n.trim())); wants(robot === undefined, "goals", `lists “${robot}” as somebody who may say yes. Use a real person's name`);
  for (const k of ["score", "pull", "teardown", "pattern", "batch", "edit", "calendar", "trial", "original", "verdict", "learn", "snapshots", "approval"]) wants(c.engine[k], "engine", `has no "${k}" part`);
  const ctx = { out, data, config, c, s: store(out) };
  for (const k of ["posts", "transcript", "writer", "renderer", "scheduler", "metrics"]) {
    const f = path.join(ROOT, "adapters", k, `${c.adapters[k]}.mjs`); if (!fs.existsSync(f)) throw new InputError(`config/adapters.json asks for ${k}/${c.adapters[k]}.mjs, and there's no such file.`);
    ctx[k] = (await import(f)).default(ctx);
  }
  ctx.rules = () => checkRules(ctx.s.has("rules") ? ctx.s.read("rules") : readJson(path.join(config, "rules.json")));
  ctx.rules(); return ctx;
}
/** A yes has a name from the owner's list. The kit can't see who's typing. */
const person = (x, by, what = "An approval") => { if (!by || !String(by).trim()) throw new InputError(`${what} needs a name: --by "Your name"`); const n = x.c.goals.approvers.names.find(n => plain(n) === plain(by)); if (!n) throw new InputError(`“${by}” isn't on the list of people who may say yes. That list is "approvers" in config/goals.json. An AI is never on it.`); return n; };
/** Every yes is written in yeses.json as it's given: what, the fingerprint of the exact version, who and when. What a card or a post says about its own yes is only for show. */
const yesTo = (x, what, id) => x.s.read("yeses").filter(y => y.what === what && y.id === id).at(-1) || {}, keepYes = (x, rows) => rows.length && x.s.save("yeses", [...x.s.read("yeses"), ...rows]);
/** The lines a person has said nobody real is in. For one post, one line and one word at a time. */
const clearedFor = (x, id) => x.s.read("yeses").filter(y => y.what === "nobody" && y.id === id), nobodyIn = (id, text, words, more) => words.flatMap(word => linesWith(text, word).map(line => ({ what: "nobody", id, word, line, ...more })));
/** Is this yes still good? It has to be for exactly this version, and recent. Returns what's wrong, or null. */
const lapsed = (x, now, what, id, today, { sig: signed, at } = yesTo(x, what, id)) => signed !== today ? "changed after it was approved" : !at || hours(at, now) > x.c.engine.approval.good_for_days * 24 || hours(at, now) < -24 ? `was approved ${at ? "on " + nice(at) : "on no date"}, and a yes lasts ${x.c.engine.approval.good_for_days} days` : null;
const proofOf = (x, id) => openProof(x.c.proof.find(p => p.proof_id === id)), editOf = (x, p) => p.edit_id ? x.s.read("edits").find(e => e.edit_id === p.edit_id) || null : null, leans = (x, about, sig) => { const f = signForms(about, x.c.consents); return f ? print(sig + f) : sig; }, cardMark = (x, k) => leans(x, k.about, signCard(k, proofOf(x, k.proof_id))), own = (x, p) => sign(p, editOf(x, p), x.renderer.print?.(p) || null), mark = (x, p) => leans(x, p.about, own(x, p));
/** Somebody can take their yes back in the middle of a run, so the forms are read again whenever that file has changed. */
const freshForms = x => { const f = path.join(x.config, "consents.json"), raw = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "[]"; if (raw === x.c.consents_raw) return; const v = raw === "[]" ? [] : readJson(f); if (!Array.isArray(v)) throw new InputError("config/consents.json should be a list, in square brackets."); x.c.consents = v; x.c.consents_raw = raw; };
/** Every unsent post that names somebody, checked against their form as it is today. A form that ended, changed or went away holds them all, approved or not. */
function sweep(x, now, posts) {
  freshForms(x); const hit = []; for (const p of posts.filter(p => !p.published_at && p.status !== "skipped" && p.about?.people?.length)) {
    const bad = truths(p, lane(x, p.lane), rulesFor(x, now, p.post_id)), y = yesTo(x, "posts", p.post_id);
    if (bad.length && (p.status !== "held" || p.problems.join() !== bad.join())) { p.status = "held"; p.problems = bad; p.form_hold = true; hit.push(`${p.post_id} is held. ${bad[0]}`); }
    else if (!bad.length && p.status === "held" && p.form_hold) { p.status = "waiting"; p.problems = []; delete p.form_hold; hit.push(`${p.post_id} has a good form again. It needs a new yes.`); }
    else if (!bad.length && p.status === "approved" && y.forms !== signForms(p.about, x.c.consents)) { p.status = "waiting"; hit.push(`${p.post_id}: the form for ${p.about.people.map(q => q.id).join(", ")} changed after it was approved. It needs a new yes.`); }
  } return hit;
}
const castOf = (x, now, k) => { freshForms(x); return k.about?.people?.length ? whoProblems(seen(k).join("\n"), k.about, { consents: x.c.consents, known: [...x.c.voice.known_names, x.c.goals.business], lanes: x.c.lanes.map(l => l.lane), now })[0] || null : null; };
const scriptLapsed = (x, now, k) => !k || k.status !== "approved" ? "has no yes" : castOf(x, now, k) ? `names somebody whose form has a problem. ${castOf(x, now, k).replace(/\.$/, "")}` : lapsed(x, now, "scripts", k.card_id, cardMark(x, k));
/** Scripts whose yes still fits. One that changed goes back to waiting, before anybody films or cuts it. */
function readyCards(x, now, cycle) {
  const all = x.s.read("cards"), old = all.filter(k => k.cycle === cycle && k.status === "approved").map(k => [k, scriptLapsed(x, now, k)]).filter(([, w]) => w); if (old.length) { old.forEach(([k]) => { k.status = "waiting"; }); x.s.save("cards", all); }
  return { cards: all.filter(k => k.cycle === cycle && k.status === "approved"), stale: old.map(([k, w]) => `${k.card_id} ${w}. It needs a new yes.`) };
}
/** Everything we've read by somebody else: every caption in the store, and what was said in the ones we took apart. */
const studiedBy = x => { const f = path.join(x.out, "post-cache.json"), all = {}; if (fs.existsSync(f)) for (const p of readJson(f)) all["S-" + p.shortCode] = [p.caption || ""]; for (const t of x.s.read("teardowns")) (all[t.source_id] ||= []).push(t.said || ""); return all; };
const stopped = x => { const f = stopFile(ROOT, x.out, x.data, x.config); return f && `There's a file called ${path.basename(f)} in ${path.relative(ROOT, path.dirname(f)) || "the kit folder"}, so nothing goes out.`; };
/** What each page showed in full. A yes covers that and nothing else, so approve() looks here first. "parts" is every word somebody has to see. */
const shownFile = x => path.join(x.out, "shown.json"), shown = x => fs.existsSync(shownFile(x)) ? readJson(shownFile(x)) : {};
const showed = (x, html, rows) => { const bare = html.replace(/<\/?mark>/g, ""); write(shownFile(x), JSON.stringify({ ...shown(x), ...Object.fromEntries(rows.map(([id, sig, parts]) => [id, parts.filter(Boolean).every(t => bare.includes(pages.esc(t).replace(/\n/g, "<br>"))) ? sig : null])) })); };
const drawn = x => { const was = shown(x); return (id, sig) => was[id] === sig; };
const lane = (x, id) => x.c.lanes.find(l => l.lane === id), cycleNow = x => Math.max(0, ...x.s.read("signals").map(s => s.cycle));
const log = (x, r) => { x.s.save("runs", [...x.s.read("runs"), r]); return r; };
const need = (x, n, say) => { if (!x.s.has(n)) throw new InputError(say); };
const page = (x, cycle, name, html) => write(path.join(x.out, `cycle-${cycle}`, name), html);

const tidy = p => ({ ...Object.fromEntries(["shortCode", "url", "ownerUsername", "caption", "timestamp", "videoPlayCount", "videoDuration", "readAt"].filter(k => k in p).map(k => [k, p[k]])), ...(p.latestComments ? { latestComments: p.latestComments.map(({ id, text }) => ({ id, text })) } : {}) });
/** 1. Find: pull, score, take apart, look for patterns. */
export function find(x, now) {
  const { s, c } = x, e = c.engine, done = cycleNow(x), made = s.read("cards").some(k => k.cycle === done), last = s.read("runs").filter(r => r.system === "find").at(-1)?.at || now;
  if (done && !s.read("scoreboard").some(b => b.cycle === done) && (made || day(last) === day(now))) throw new InputError(`Batch ${done} isn't finished. Run learn first, so the next batch can use what this one taught.`);
  const cycle = done && !made ? done : done + 1 /* a pull that gave no scripts is added to, not counted */, cacheFile = path.join(x.out, "post-cache.json"), cache = fs.existsSync(cacheFile) ? readJson(cacheFile) : [], old = new Set(s.read("signals").map(r => r.source_id));
  const spent = s.read("runs").filter(r => r.system === "pull" && r.at.slice(0, 7) === now.slice(0, 7)).reduce((n, r) => n + r.cost, 0), { results } = x.posts.plan(now), seen = new Set(cache.map(p => p.shortCode));
  const cost = costCheck({ results, price_per_1000: e.pull.price_per_1000, spent, month_limit: e.pull.month_limit });
  if (cost || results) log(x, { system: "pull", at: now, state: "started", cost }); // written before the pull, because one that fails can still be charged for
  const got = x.posts.pull(now); checkPosts(got.posts, got.from); const extra = Math.max(0, got.posts.length - results), locked = got.posts.filter(p => p.private || p.isPrivate || p.is_private || p.ownerIsPrivate); if (extra) log(x, { system: "pull", at: now, state: "more came back than planned", cost: costCheck({ results: extra, price_per_1000: e.pull.price_per_1000, spent: 0, month_limit: Number.MAX_SAFE_INTEGER }) });
  got.posts = got.posts.filter(p => !locked.includes(p)).map(tidy); // nothing private, and no names of people who commented
  const fresh = got.posts.filter(p => !seen.has(p.shortCode)), posts = [...cache, ...fresh], published = s.read("posts").filter(p => p.published_at);
  const own = x.metrics.comments().map(m => ({ ...m, post: published.find(p => `${p.proof_id}/${p.lane}` === m.on) })).filter(m => m.post && !old.has("S-own-" + m.id)), asks = x.metrics.asks().filter(a => a.at <= day(now) && !old.has("S-" + a.id));
  const notes = (x.posts.saved?.(now) || []).map(saved).filter(t => !old.has(t.source_id) && !got.posts.some(p => "S-" + p.shortCode === t.source_id));
  if (!fresh.length && !own.length && !asks.length) return log(x, { ...spine.result({ system: "find", at: now, skipped: ["Nothing new since last time. No work, so no cost."] }), cost: 0 });
  const scored = score(posts, x.posts.views(), now, e.score), isNew = new Set(fresh.map(p => "S-" + p.shortCode)), hits = scored.filter(r => isNew.has(r.source_id) && r.times >= e.score.bands.outlier).sort((a, b) => b.times - a.times);
  const sig = (source_id, kind, text, more = {}) => ({ source_id, cycle, kind, text, found_at: now, question: kind !== "post" && isQuestion(text) && !isOrder(text), order: isOrder(text), ...more }), byCode = Object.fromEntries(posts.map(p => ["S-" + p.shortCode, p]));
  const signals = [...hits.map(h => sig(h.source_id, "post", h.caption || "(no caption)", { on: h.source_id })), ...notes.map(t => sig(t.source_id, "saved post", t.what_it_does, { on: null, question: false })), ...hits.flatMap(h => (byCode[h.source_id].latestComments || []).filter(m => m.text).map(m => sig("S-" + m.id, "comment", m.text, { on: h.source_id, times: h.times }))), ...asks.map(a => sig("S-" + a.id, "ask", a.text, { on: null, from: a.from, asked_at: a.at })), ...own.map(m => sig("S-own-" + m.id, "own comment", m.text, { on: m.post.post_id }))];
  const todo = hits.slice(0, e.teardown.per_run), later = hits.slice(e.teardown.per_run), lost = [], down = [];
  for (const h of todo) { const code = h.source_id.slice(2), m = x.posts.media(code); if (m) down.push({ cycle, ...teardown(h, m, x.posts.reading(code), byCode[h.source_id].latestComments || []) }); else lost.push(h); }
  s.save("scored", scored.map(r => ({ ...r, cycle: isNew.has(r.source_id) ? cycle : 0 }))); s.save("signals", [...s.read("signals"), ...signals]); write(cacheFile, JSON.stringify(posts)); // last, so a bad row can't make the next pull think these were read
  const all = s.save("teardowns", [...s.read("teardowns"), ...down, ...notes.map(t => ({ cycle, ...t }))]), pats = s.save("patterns", findPatterns(all, c.patterns, e.pattern));
  const clean = hygiene(scored, c["watch-list"].filter(l => !l.from || l.from <= day(now)), now, e.score, new Set(got.posts.map(p => p.ownerUsername)), got.asked); write(path.join(x.out, `cycle-${cycle}`, "watch-list-changes.json"), JSON.stringify(clean, null, 1));
  page(x, cycle, "wall.html", pages.wall({ cycle, now, hits, scored: scored.filter(r => isNew.has(r.source_id)), downs: down, saved: notes, patterns: pats, clean, signals, cost, spent: spent + cost, goals: c.goals }));
  return log(x, { ...spine.result({ system: "find", at: now, did: [`${fresh.length} new posts read`, `${hits.length} did 3x or better`, `${down.length} taken apart`], skipped: later.map(h => `${h.source_id} waits: ${e.teardown.per_run} teardowns a run`), needs: clean.map(w => `${w.do} ${w.account}: ${w.why}`), failed: [] }), cost, cycle, lost: lost.map(h => h.source_id) });
}

/** 2. Write: questions become topics, topics with proof become cards, cards meet the gate. */
export async function writeBatch(x, now) {
  need(x, "signals", "Nothing has been found yet. Run find first."); const { s, c } = x, cycle = cycleNow(x), before = s.read("cards").filter(k => k.cycle !== cycle || k.status !== "held") /* a batch that was held is written again */, e = c.engine;
  if (before.some(k => k.cycle === cycle)) return log(x, spine.result({ system: "write", at: now, skipped: [`Batch ${cycle} is already written.`] }));
  const rules = x.rules(), pats = s.read("patterns"), beat = new Set([...s.read("scored").filter(r => r.times >= 5).map(r => r.source_id), ...ownWinners(x)]), size = cycle === 1 ? e.batch.first : e.batch.next;
  const { list, open: all } = topics(s.read("signals"), c.proof, new Set(before.map(k => k.proof_id)), beat), open = all.filter(q => q.cycle === cycle), ready = list.filter(t => pats.find(p => p.pattern_id === t.proof.pattern)?.status === "lead");
  if (!ready.length) throw new InputError("No topic has a question, a proof and a pattern behind it. Add proof to config/proof.json, then run write again, or pull again on a later day.");
  const picks = arrange(ready).slice(0, size), plan = { ...planTest({ cycle, size: picks.length, share: e.batch.test_share, rules }), source_ids: picks.map(t => t.from[0].source_id) };
  const studied = studiedBy(x), r = await writeCards({ cycle, picks, plan, patterns: pats, rules, proof: c.proof, voice: c.voice, studied, consents: c.consents, lanes: c.lanes.map(l => l.lane), now, writer: x.writer });
  s.save("rules", rules); s.save("tests", [...s.read("tests").filter(t => t.cycle !== cycle), plan]);
  const cards = r.batch.length ? r.cards.map(k => ({ ...k, status: "held" })) : r.cards; s.save("cards", [...before, ...cards]);
  s.save("proof_wanted", [...s.read("proof_wanted").filter(q => q.cycle !== cycle), ...group(open).map(g => ({ cycle, ...g }))]);
  cardsPage(x, cycle, now, { cards, refused: r.refused, batch: r.batch, plan, rules, open: group(open), patterns: pats });
  return log(x, { ...spine.result({ system: "write", at: now, did: cards.map(k => `${k.card_id} ${k.title}`), needs: [...r.batch.map(b => b.problem + " The whole batch is held. Run write again."), ...r.gone.map(k => `${k.card_id} ${k.title || k.topic} never passed the gate, so it isn't in this batch`), ...group(open).map(o => `Proof wanted: ${o.question}`)] }), refused: r.refused.length, notes: r.refused.map(f => `${f.card_id}, try ${f.attempt}: ${f.bad.map(b => `${b.rule} ${b.problem}`).join(" ")}`) });
}
const small = new Set("the and for you what how why which does did can this that with have has will would before after about from they them its".split(" ")), big = t => plain(t).split(" ").filter(w => w.length > 2 && !small.has(w));
/** Two questions are the same question when they share two words that matter. */
const group = open => { const out = []; for (const o of open) { const w = big(o.text), g = out.find(g => g.w.filter(q => w.includes(q)).length >= 2); if (g) g.from.push(o); else out.push({ w, from: [o] }); } return out.map(g => ({ question: g.from[0].text, asked: g.from.length, source_ids: g.from.map(o => o.source_id) })).sort((a, b) => b.asked - a.asked); };
function ownWinners(x) { const usual = usuals(x); return x.s.read("snapshots").filter(n => n.hours === 168).filter(n => { const l = lane(x, n.lane), v = numbers(n.numbers, usual[n.lane])[l.one.key]; return v != null && (l.one.better === "lower" ? v < l.one.line : v > l.one.line); }).map(n => n.post_id); }
const usuals = x => Object.fromEntries(Object.entries(x.metrics.usual()).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [...v].sort((a, b) => a - b)[v.length >> 1]]));

/** 3. Shoot: the sheet a person films from. */
export function shootSheet(x, now) {
  const cycle = cycleNow(x), { cards, stale } = readyCards(x, now, cycle); if (!cards.length) throw new InputError(stale[0] || `No approved scripts yet. Read output/cycle-${cycle}/cards.html, then run: node run.mjs approve scripts all --by "Your name"`);
  page(x, cycle, "shoot-sheet.html", pages.shoot({ cycle, now, cards, goals: x.c.goals, voice: x.c.voice })); return log(x, spine.result({ system: "shoot", at: now, did: [`Sheet for ${cards.length} cards`], needs: [...stale, "A person films it"] }));
}
/** 4. Edit: from the recording to an edit list, captions and stills. */
export function editBatch(x, now) {
  const { s, c } = x, cycle = cycleNow(x), { cards, stale } = readyCards(x, now, cycle); if (!cards.length) throw new InputError(stale[0] || "No approved scripts to edit."); const cut = s.read("edits").filter(e => e.cycle !== cycle || e.stills !== "skipped"), todo = cards.filter(k => !cut.some(e => e.card_id === k.card_id)); if (!todo.length) return log(x, spine.result({ system: "edit", at: now, skipped: [`Batch ${cycle} is already cut.`] }));
  const take = x.transcript.take(cycle); if (!take) return log(x, spine.result({ system: "edit", at: now, needs: [`No recording for batch ${cycle} yet. Film the shoot sheet.`] }));
  const edits = [], needs = [], reports = {}, blocked = [];
  for (const k of todo) {
    const i = cards.indexOf(k);
    const r = editCard(k, take, c.engine.edit, { flip: i % 2 === 1 }); needs.push(...r.needs); reports[k.card_id] = r.report;
    const bad = r.edits.flatMap(e => e.checks.filter(t => t.ok === false).map(t => `${e.edit_id}: ${t.name}. ${t.note}`)), same = r.edits.length === 2 && differences(...r.edits).length < 2 ? [`${k.card_id}: the two versions only differ in the hook.`] : r.edits.length === 1 ? [`${k.card_id}: a trial needs both openings, and only one was said cleanly.`] : [];
    if (!r.edits.length || bad.length || same.length) { blocked.push(...bad, ...same); continue; }
    r.edits.forEach(e => edits.push({ ...e, differs: differences(...r.edits), stills: "waiting" }));
  }
  for (const e of edits) for (const [ext, t] of [["edit.json", JSON.stringify(e, null, 1)], ["srt", srt(e.captions)], ["ffmpeg.txt", ffmpeg(e, c.engine.edit)]]) write(path.join(x.out, `cycle-${cycle}`, "edits", `${e.edit_id}.${ext}`), t);
  const all = s.save("edits", [...cut, ...edits]); stillsPage(x, cycle, now, { cards, edits: all.filter(e => e.cycle === cycle), reports, take });
  return log(x, spine.result({ system: "edit", at: now, did: edits.map(e => `${e.edit_id} ${e.seconds}s`), needs: [...stale, ...needs, "Approve the stills before anything is rendered"], failed: blocked }));
}
/** 5. Plan: two trial versions of each card, on the calendar. Later, the winner in every platform's own words. */
export async function planTrials(x, now) {
  const { s, c } = x, cycle = cycleNow(x), cal = c.engine.calendar, posts = s.read("posts"), ready = readyCards(x, now, cycle), cards = ready.cards.filter(k => !posts.some(p => p.card_id === k.card_id)), start = posts.length ? s.read("posts").map(p => p.due).sort()[0] : plus(now, cal.start_after_days, cal.hour), did = [], needs = [...ready.stale];
  if (!s.read("edits").some(e => e.cycle === cycle)) throw new InputError("Nothing has been cut yet. Run edit first.");
  for (const k of cards) {
    const edits = s.read("edits").filter(e => e.card_id === k.card_id); if (!edits.length || edits.some(e => e.stills !== "approved")) continue;
    const bad = edits.map(e => [e, lapsed(x, now, "stills", e.edit_id, signEdit(e))]).filter(([, w]) => w); if (bad.length) { needs.push(...bad.map(([e, w]) => `${e.edit_id} ${w}. Look at the stills again.`)); s.save("edits", s.read("edits").map(e => bad.some(([b]) => b.edit_id === e.edit_id) ? { ...e, stills: "waiting" } : e)); continue; }
    const v = await x.writer.versions({ card: k }), i = +k.card_id.split("-")[1] - 1, first = plus(now, (cycle === 1 ? cal.start_after_days : 6) + i * cal.card_every_days, cal.hour), pair = trialPosts(k, edits, v); if (i % 2) pair.reverse(); // take turns at going first
    pair.forEach((p, j) => { p.due = place(p, "instagram", plus(first, j), posts, l => lane(x, l), start, cal); queue(x, p, posts, now); posts.push(p); did.push(p.post_id); });
  }
  if (!did.length) return log(x, spine.result({ system: "plan", at: now, skipped: ["Nothing new to plan. Are the stills approved?"], needs }));
  s.save("posts", posts); queuePage(x, now); return log(x, spine.result({ system: "plan", at: now, did, needs: [...needs, "Approve the trial posts"] }));
}
const rulesFor = (x, now, id, more = []) => ({ cleared: [...clearedFor(x, id), ...more], ...x.c.engine.original, never_say: x.c.voice.never_say, known_names: [...x.c.voice.known_names, x.c.goals.business], consents: x.c.consents, lanes: x.c.lanes.map(l => l.lane), proof: x.c.proof, studied: studiedBy(x), now });
const filmed = (x, p) => { const e = editOf(x, p); return p.edit_id && (!e || e.stills !== "approved" || yesTo(x, "stills", e.edit_id).sig !== signEdit(e)) ? [`Video ${p.edit_id} isn't the one whose stills were approved. Look at the stills again.`] : []; };
const problems = (x, p, posts, now, more) => [...postGate(p, posts, lane(x, p.lane), rulesFor(x, now, p.post_id, more)), ...filmed(x, p)];
/** Who decides on this post, worked out fresh each time. A spot check leans on the yes to the script, so that yes is checked here too. */
const decide = (x, p, now) => { const l = x.s.read("ladder").find(l => l.id === p.lane) || spine.lane(p.lane), k = x.s.read("cards").find(k => k.card_id === p.card_id); return mayGo(p, k, x.c.goals.always_a_person, spine.may(l, p.post_id), { ...rulesFor(x, now, p.post_id), script: scriptLapsed(x, now, k) }); };
function queue(x, p, posts, now) {
  const bad = problems(x, p, posts, now), m = decide(x, p, now);
  p.problems = bad; p.ask = m.why; p.own = !!m.own; p.status = bad.length ? "held" : m.go === "auto" ? "approved" : "waiting"; if (p.status === "approved") { p.signed = mark(x, p); const y = yesTo(x, "scripts", p.card_id); p.by = `spot check. ${y.by} said yes to these words in the script`; p.approved_at = y.at; keepYes(x, [{ what: "posts", id: p.post_id, sig: p.signed, by: p.by, at: y.at, script: p.card_id }]); } return p;
}
/** Write down who's in a post, who paid and whether AI made a lifelike picture. A person says it, with a name and a date. */
export function declare(x, now, text, { people, paid, ai, by, why = "" }) {
  const say = "Say all three: --people none (or ID:name,quote), --paid none (or the company), --ai no (or yes)."; if (!people || !paid || !["yes", "no"].includes(ai)) throw new InputError(say);
  const none = v => /^(none|nobody|no)$/i.test(v.trim()), who = none(people) ? [] : people.split(";").map(p => { const [id, uses] = p.split(":"); return { id: id.trim(), uses: (uses || "").split(",").map(u => u.trim()).filter(Boolean) }; });
  return { people: who, paid_by: none(paid) ? null : paid.trim(), ai_media: ai === "yes", cleared: { by: person(x, by), at: now, why, words: [...(who.length ? [] : peopleIn(text, x.c.voice.known_names)), ...(none(paid) ? [paidIn(text)].filter(Boolean) : [])] } };
}
export function about(x, now, id, said) {
  freshForms(x); const posts = x.s.read("posts"), p = posts.find(p => p.post_id === id); if (!p || p.published_at) throw new InputError(`There's no unsent post called ${id}.`);
  if (!drawn(x)(id, mark(x, p))) { queuePage(x, now); throw new InputError(`No page has shown ${id} the way it is now. I've drawn queue.html again. Read it, then say who's in it.`); }
  const all = texts(p).join("\n"); p.about = declare(x, now, all, said); keepYes(x, nobodyIn(id, all, p.about.cleared.words, { by: p.about.cleared.by, at: now, why: said.why || "" })); delete p.signed; delete p.approved_at; queue(x, p, posts, now); x.s.save("posts", posts); queuePage(x, now); return p;
}
async function planVersions(x, now, t) {
  const { s, c } = x, posts = s.read("posts"), k = s.read("cards").find(k => k.card_id === t.card_id), e = s.read("edits").find(e => e.edit_id === `${k.card_id}-${t.winner}`), v = await x.writer.versions({ card: k, hook: e.hook_id }), r = versions(k, e, v, c.lanes.filter(l => l.on !== false)), start = posts.map(p => p.due).sort()[0], after = { "instagram-reels": 0, tiktok: 1, "youtube-shorts": 2, linkedin: 2, x: 3, threads: 3, "instagram-carousel": 4 };
  for (const p of r.posts) { p.due = place(p, lane(x, p.lane).account, plus(now, 1 + after[p.lane]), posts, l => lane(x, l), start, c.engine.calendar); queue(x, p, posts, now); posts.push(p); if (p.slides) x.renderer.slides(p.slides, c.goals.business).forEach((svg, i) => write(path.join(x.out, `cycle-${k.cycle}`, "carousels", k.card_id, `${String(i + 1).padStart(2, "0")}.svg`), svg)); }
  s.save("posts", posts); return r;
}
const noNumbers = (id, h) => `No ${h}-hour numbers for ${id}. Left empty, because empty isn't zero.`;
const blankNumbers = (id, h) => `The ${h}-hour numbers for ${id} were blank. Not counted as read, because blank isn't zero.`;
/** 6. One day: publish what's due, read what's due, settle finished trials. Safe to run twice. */
export async function oneDay(x, now) {
  const { s, c } = x, did = [], needs = [], failed = [];
  const posts = s.read("posts"), start = posts.map(p => p.due).filter(Boolean).sort()[0], held = async t => { const r = await planVersions(x, now, t); needs.push(...r.held.map(h => `${t.card_id} has no ${h.lane}: ${h.why}`)); };
  const beat = path.join(x.out, "last-day.json"), before = fs.existsSync(beat) ? readJson(beat).at : null; if (before && hours(before, now) > 36) needs.push(`The daily job didn't run between ${nice(before)} and ${nice(now)}. Readings from those days may be lost.`); if (!before || before < now) write(beat, JSON.stringify({ at: now }));
  needs.push(...sweep(x, now, posts));
  if (stopped(x)) needs.push(stopped(x)); else for (const p of posts.filter(p => p.due && p.due <= now && !p.published_at)) {
    const late = sweep(x, now, [p]); if (late.length) { needs.push(...late); continue; } // a form can be taken back in the middle of a run
    if (p.status !== "approved") { if (p.status !== "skipped") needs.push(`${p.post_id} was due ${nice(p.due)} and is ${p.status}.`); continue; }
    const old = lapsed(x, now, "posts", p.post_id, mark(x, p)), bad = old ? [] : [...truths(p, lane(x, p.lane), rulesFor(x, now, p.post_id)), ...filmed(x, p)], spot = !old && !bad.length && yesTo(x, "posts", p.post_id).script ? decide(x, p, now) : null, labels = labelsFor(p.about);
    if (old) { p.status = "waiting"; needs.push(`${p.post_id} ${old}. It needs a new yes.`); continue; }
    if (bad.length) { p.status = "held"; p.problems = bad; needs.push(`${p.post_id} is held. ${bad[0]}`); continue; }
    if (spot && spot.go !== "auto") { p.status = "waiting"; p.ask = spot.why; p.own = !!spot.own; delete p.signed; delete p.approved_at; delete p.by; needs.push(`${p.post_id} needs a yes. ${spot.why}`); continue; } // nobody read this post, only its script, so the script's yes is checked again now
    if (labels.length && !x.scheduler.labels) { needs.push(`${p.post_id} needs the label “${labels[0]}”, and this scheduler can't set it. Post it by hand.`); continue; }
    if (x.scheduler.live && p.edit_id && !x.renderer.print?.(p)) { needs.push(`${p.post_id} has a video, and nothing has fingerprinted the finished file. I can't tell if it's the one you approved.`); continue; }
    let there = x.scheduler.find(p.post_id); if (!there && hours(p.due, now) > 24) { p.due = null; p.due = place(p, lane(x, p.lane).account, now, posts, l => lane(x, l), start, c.engine.calendar); if (p.due > now) { needs.push(`${p.post_id} missed its day. It moved to ${nice(p.due)}.`); continue; } } // after a pause, one day never gets a week of posts
    if (stopped(x)) { needs.push(stopped(x)); break; } // looked for again right before each post, so a STOP works in the middle of a run
    there ||= x.scheduler.send({ ...p, labels }); p.platform_id = there.platform_id; p.published_at = hours(p.due, now) > 24 ? now : p.due; p.status = "published"; did.push(`published ${p.post_id}`);
  }
  s.save("posts", posts);
  const snaps = s.read("snapshots");
  for (const p of posts.filter(p => p.published_at)) for (const d of dueSnapshots(p, now, c.engine.snapshots, snaps)) {
    const n = x.metrics.read(p, d.hours); if (!hasNumbers(n)) { failed.push(n ? blankNumbers(p.post_id, d.hours) : noNumbers(p.post_id, d.hours)); continue; }
    snaps.push({ post_id: p.post_id, card_id: p.card_id, source_id: p.source_id, lane: p.lane, cycle: p.cycle, hours: d.hours, taken_at: now, late: d.late, numbers: n }); did.push(`read ${p.post_id} at ${d.hours}h`);
  }
  s.save("snapshots", snaps); outcomes(x, posts, snaps);
  const trials = s.read("trials"), plan72 = c.engine.snapshots.find(q => q.hours === 72), kinds = p => { const q = snaps.find(q => q.post_id === p.post_id && q.hours === 72), lost = p.published_at && hours(p.published_at, now) > 72 + plan72.late_after; return { kind: p.hook_kind, late: !!q?.late, n: q?.numbers || (lost ? {} : null), skipped: p.status === "skipped", out: !!p.published_at }; };
  for (const k of s.read("cards").filter(k => !trials.some(t => t.card_id === k.card_id))) {
    const pair = posts.filter(p => p.card_id === k.card_id && p.lane === "instagram-trial").sort((a, b) => a.letter.localeCompare(b.letter)); if (pair.length !== 2) continue;
    const [a, b] = pair.map(kinds); if (a.skipped && b.skipped) continue; if (a.skipped || b.skipped ? !(a.out || b.out) : !a.n || !b.n) continue;
    const t = readTrial(k, { ...a, reach: a.n?.reach }, { ...b, reach: b.n?.reach }, c.engine.trial, `T-${k.cycle}`); trials.push(t); s.save("trials", trials); did.push(`${k.card_id} trial read`);
    if (t.winner) await held(t); else needs.push(`${k.card_id}: ${t.why}`);
  }
  if (did.length || failed.length || needs.length) queuePage(x, now);
  return did.length || needs.length || failed.length ? log(x, spine.result({ system: "day", at: now, did, needs, failed })) : spine.result({ system: "day", at: now });
}
function outcomes(x, posts, snaps) {
  const u = usuals(x); let ls = x.s.read("ladder");
  for (const n of snaps.filter(n => n.hours === 168)) { const l = lane(x, n.lane), v = numbers(n.numbers, u[n.lane])[l.one.key]; ls = ls.map(r => r.id === n.lane && v != null && !r.outcomes.some(o => o.item === n.post_id) ? spine.outcome(r, { item: n.post_id, good: l.one.better === "lower" ? v <= l.one.line : v >= l.one.line }) : r); }
  if (ls.length) x.s.save("ladder", ls);
}
/** A person picks when the trial was too close. */
export async function pick(x, now, card_id, winner, by, why) {
  by = person(x, by, "A pick"); if (!["A", "B"].includes(winner)) throw new InputError("Pick A or B."); const ts = x.s.read("trials"), t = ts.find(t => t.card_id === card_id); if (!t) throw new InputError(`There's no finished trial for ${card_id}.`); if (t.winner) throw new InputError(`${card_id} already has a winner: ${t.winner}.`);
  Object.assign(t, { winner, picked_by: by, why: `${t.why} ${by} picked ${winner}${why ? ": " + why : "."}` }); x.s.save("trials", ts); await planVersions(x, now, t); queuePage(x, now); return t;
}
/** Decisions. One verdict for each thing, with a name on it. */
export function approve(x, now, what, ids, { by, verdict = "same", text, why = "", about } = {}) {
  by = person(x, by); freshForms(x); const { s } = x, all = ids.includes("all"), hit = id => all || ids.includes(id); let n = 0; const alone = [], unseen = [], yeses = [], sure = (kind, id, sig, about) => { const forms = about && signForms(about, x.c.consents); if (!no) yeses.push({ what: kind, id, sig, by, at: now, ...(forms ? { forms } : {}) }); return sig; }, same = drawn(x), fresh = (id, sig) => verdict === "skipped" || verdict === "unsafe" || same(id, sig) || (unseen.push(id), false);
  const no = verdict === "skipped" || verdict === "unsafe";
  if (what === "scripts" && !no) for (const k of s.read("cards").filter(k => k.status === "waiting" && hit(k.card_id))) { const w = castOf(x, now, k); if (w) throw new InputError(`${k.card_id}: ${w}`); }
  if (what === "scripts") s.save("cards", s.read("cards").map(k => k.status === "waiting" && hit(k.card_id) && fresh(k.card_id, cardMark(x, k)) ? (n++, { ...k, status: no ? "skipped" : "approved", by, why, approved_at: now, signed: sure("scripts", k.card_id, cardMark(x, k)) }) : k));
  else if (what === "stills") s.save("edits", s.read("edits").map(e => e.stills === "waiting" && (hit(e.edit_id) || hit(e.card_id)) && fresh(e.edit_id, signEdit(e)) ? (n++, { ...e, stills: no ? "skipped" : "approved", stills_by: by, stills_at: now, stills_signed: sure("stills", e.edit_id, signEdit(e)) }) : e));
  else if (what === "posts") {
    const posts = s.read("posts"); sweep(x, now, posts); const ls = new Map(s.read("ladder").map(l => [l.id, l]));
    for (const p of posts.filter(p => (p.status === "waiting" || p.status === "held" && !all && (no || text !== undefined)) && (hit(p.post_id) || hit(p.card_id)))) {
      if (!no && !(text !== undefined && about && !about.people?.length && same(p.post_id + " words", own(x, p))) && !fresh(p.post_id, mark(x, p))) continue; // new words about nobody don't lean on the old form. a yes covers only what the page showed in full
      if (!no && all && (p.own || decide(x, p, now).own)) { alone.push(p.post_id); continue; } // a price, a person or a paid post never rides along with the rest
      if (!no) { const q = { ...p, text: text ?? p.text, about: about || p.about }, mine = nobodyIn(p.post_id, texts(q).join("\n"), about?.cleared?.words || [], { by, at: now, why }), bad = text !== undefined || p.signed ? problems(x, q, posts, now, mine) : [...truths(q, lane(x, p.lane), rulesFor(x, now, p.post_id, mine)), ...filmed(x, p)]; if (bad.length) { if (!all) throw new InputError(`${p.post_id}: ${bad.join(" ")}`); p.status = "held"; p.problems = bad; alone.push(p.post_id); continue; } p.problems = []; p.about = q.about; yeses.push(...mine); if (text !== undefined) { p.was = p.text; p.text = text; } }
      const v = no ? verdict : text !== undefined ? "edited" : verdict; ls.set(p.lane, spine.record(ls.get(p.lane) || spine.lane(p.lane), { item: p.post_id, verdict: v, at: now, why })); p.status = v === "skipped" || v === "unsafe" ? "skipped" : "approved"; p.by = by; p.why = why; p.approved_at = now; if (p.status === "approved") { const words = texts(p).join("\n"), names = askWho(words, p.about, [...x.c.voice.known_names, x.c.goals.business], x.c.consents, [...clearedFor(x, p.post_id), ...yeses.filter(y => y.what === "nobody" && y.id === p.post_id)]); yeses.push(...nobodyIn(p.post_id, words, names, { by, at: now, why })); if (names.length) p.about = { ...p.about, cleared: { by, at: now, why, words: [...(p.about.cleared?.words || []), ...names] } }; p.signed = sure("posts", p.post_id, mark(x, p), p.about); if (p.due < now) { p.due = null; p.due = place(p, lane(x, p.lane).account, plus(now, 1), posts, l => lane(x, l), posts.map(q => q.due).filter(Boolean).sort()[0] || now, x.c.engine.calendar); } } n++; // approved too late for its day: it gets the next free one
    }
    s.save("posts", posts); s.save("ladder", [...ls.values()]);
  } else if (what === "rules") {
    const ch = s.read("learned"), week = ch.filter(c => c.status === "approved" && hours(c.approved_at, now) < 168).length; let rules = x.rules();
    for (const c of ch.filter(c => c.status === "waiting" && hit(c.change_id))) { if (!no && week + n >= x.c.engine.learn.changes_a_week) throw new InputError(`That's ${x.c.engine.learn.changes_a_week} rule changes this week. More than that and nobody can tell which one mattered.`); c.status = no ? "refused" : "approved"; c.by = by; c.approved_at = now; if (c.status === "approved") rules = applyChange(rules, c); n++; }
    s.save("rules", checkRules(rules)); s.save("learned", ch);
  } else throw new InputError(`I can approve scripts, stills, posts or rules. Not "${what}".`);
  keepYes(x, yeses);
  if (unseen.length) { what === "posts" ? queuePage(x, now) : what === "stills" ? stillsPage(x, cycleNow(x), now) : cardsPage(x, cycleNow(x), now); if (!n) throw new InputError(`No page has shown ${unseen.join(", ")} the way ${unseen.length > 1 ? "they are" : "it is"} now. I've drawn ${{ posts: "queue", stills: "stills", scripts: "cards" }[what]}.html again. Read it, then say yes.`); }
  if (!n && alone.length) throw new InputError(`These need a yes of their own, by id: ${alone.join(", ")}.`);
  if (!n) throw new InputError(`Nothing called ${ids.join(", ")} is waiting in ${what}.`);
  if (what === "posts") queuePage(x, now); return n;
}
/** 7. Learn: two numbers a lane, one change at most, written into the rules the next batch is checked against. */
export function learn(x, now) {
  const { s, c } = x, cycle = cycleNow(x); if (!s.read("snapshots").some(n => n.cycle === cycle)) throw new InputError("There are no results to learn from yet."); if (s.read("learned").some(k => k.cycle === cycle)) return log(x, spine.result({ system: "learn", at: now, skipped: [`Batch ${cycle} has been learned from already.`] }));
  const board = scoreboard(cycle, c.lanes, s.read("posts"), s.read("snapshots"), s.read("trials"), s.read("tests"), now, c.engine.verdict, usuals(x), Object.fromEntries(c.patterns.map(p => [p.pattern_id, p.name]))), ch = propose(cycle, board, x.rules(), now, s.read("learned"));
  s.save("scoreboard", [...s.read("scoreboard").filter(b => b.cycle !== cycle), ...board]); s.save("learned", [...s.read("learned"), ...ch]); boardPage(x, now);
  return log(x, spine.result({ system: "learn", at: now, did: board.filter(b => b.ready).map(b => `${b.lane}: ${b.verdict}`), skipped: board.filter(b => !b.ready).map(b => `${b.lane}: ${b.verdict}`), needs: ch.map(k => `${k.change_id}: ${k.why} Say yes or no to the rule.`) }));
}
export function undo(x, id) { const r = x.rules(); if (!r.some(q => q.id === id)) throw new InputError(`There's no rule called ${id}.`); if (!id.startsWith("L-")) throw new InputError(`${id} is one you wrote. Change it in output/rules.json.`); x.s.save("rules", r.map(q => q.id === id ? { ...q, status: "off" } : q)); }

/** What needs a person, and what has gone wrong. Late is a failure. */
export function status(x, now) {
  const { s, c } = x, cards = [], end = plus(now, 3), add = (id, kind, title, why, recommend, draft = "") => cards.push(spine.card({ id, kind, title, why, recommend, draft, expires: end }));
  const posts = s.read("posts"); if (sweep(x, now, posts).length) { s.save("posts", posts); queuePage(x, now); }
  const k = s.read("cards"), snaps = s.read("snapshots"), cycle = cycleNow(x);
  for (const d of posts.filter(p => p.published_at).flatMap(p => dueSnapshots(p, now, c.engine.snapshots, snaps).filter(d => d.late).map(d => ({ p, d })))) { const by = new Date(Date.parse(d.p.published_at) + (d.d.hours + (c.engine.snapshots.find(q => q.hours === d.d.hours)?.late_after || 0)) * 36e5).toISOString(), day1 = t => s.read("runs").some(r => r.system === "day" && r.at <= by && r.failed?.includes(t(d.p.post_id, d.d.hours))), blank = day1(blankNumbers), looked = blank || day1(noNumbers); add(`late-${d.p.post_id}-${d.d.hours}`, "problem", blank ? "The numbers were blank" : looked ? "No numbers were entered" : "A reading was missed", looked ? `The daily job looked for the ${d.d.hours}-hour numbers for ${d.p.post_id}, and ${blank ? "the entry was blank" : "there weren't any"}.` : `${d.p.post_id} should have been read at ${d.d.hours} hours, and the daily job didn't run then.`, looked ? "Check that somebody types the numbers in, or that the tool that gets them is connected. This one stays empty." : "Find out why the daily job didn't run. This one can't be read again."); }
  const due = posts.filter(p => p.status === "approved" && p.due && !p.published_at && hours(p.due, now) > 12), beat = path.join(x.out, "last-day.json"), last = fs.existsSync(beat) ? readJson(beat).at : null, stop = stopped(x);
  if (stop) add("stop", "problem", "The off switch is on", stop, "Delete that file when you want posts to go out again.");
  else if (due.length || last && posts.some(p => !p.published_at && p.due && p.status !== "skipped" || p.published_at && dueSnapshots(p, now, c.engine.snapshots, snaps).length) && hours(last, now) > 36) add("daily", "problem", last ? `The daily job last ran on ${nice(last)}` : "The daily job has never run", due.length ? `${due.length} approved ${due.length === 1 ? "post is" : "posts are"} late. The first was due ${nice(due.map(p => p.due).sort()[0])}.` : "Readings are being missed.", "Get your AI to run it now and set it up to run each day. Late posts move to the next free days.");
  const out = posts.filter(p => p.published_at && p.about?.people?.length), gone = [...new Set(out.flatMap(p => p.about.people.map(q => q.id)))].map(id => [id, formProblems(id, x.c.consents, now)[0]]).filter(([, w]) => w); for (const [id, w] of gone) add(`form-${id}`, "problem", "A sent post names somebody without a good form", `${w} ${out.filter(p => p.about.people.some(q => q.id === id)).map(p => p.post_id).join(", ")} already went out, and the kit can't take it down.`, "Look at the form, and take the post down yourself if they want that.");
  const run = s.read("runs").filter(r => r.system === "find").at(-1); for (const w of (run?.needs || []).filter(w => w.startsWith("look"))) add("watch-" + w.split(" ")[1], "problem", "An account came back empty", w, "Open the account yourself and see.");
  const n = f => f.length; const w = k.filter(q => q.status === "waiting"); if (n(w)) add(`scripts-${cycle}`, "approve", `${n(w)} scripts to read`, "They passed the gate. Filming waits for you.", "Read them out loud, then approve.", w.map(q => q.card_id).join(" "));
  const e = s.read("edits").filter(q => q.stills === "waiting"); if (n(e)) add(`stills-${cycle}`, "approve", `Stills for ${n(e)} edits`, "Rendering waits for you.", "Look at the pictures, then approve.");
  for (const t of s.read("trials").filter(t => !t.winner)) add(`pick-${t.card_id}`, "decide", `${t.card_id}: the trial was too close`, t.why, "Pick the one more people sent to a friend.");
  const by = {}; for (const p of posts.filter(p => p.status === "waiting" && p.due)) (by[p.card_id] ||= []).push(p); for (const [id, ps] of Object.entries(by)) add(`posts-${id}`, "send", `${id}: ${ps.length} posts to read`, `The first is due ${nice(ps.map(p => p.due).sort()[0])}.`, ps.some(p => p.own) ? `Read all of them in queue.html. ${ps.filter(p => p.own).length} need a yes by id, because of a price, a payment or somebody who may be real.` : "Read all of them once, in queue.html.", ps.map(p => p.post_id).join(" "));
  for (const p of posts.filter(p => p.status === "held")) add(`held-${p.post_id}`, "unblock", `A post is held`, `${p.post_id}: ${p.problems.join(" ")}`, "Change the words, or skip it.");
  for (const l of s.read("learned").filter(l => l.status === "waiting")) add(`rule-${l.change_id}`, "decide", "A rule wants to change", l.why, "Yes, if the pairs look fair to you.");
  const next = posts.filter(p => p.status === "approved" && p.due > now).map(p => p.due).sort().at(-1), days = next ? Math.ceil(hours(now, next) / 24) : 0; if (posts.length && days < 3) add("empty", "problem", "The queue is nearly empty", days ? `The last approved post goes out in ${days} days.` : "Nothing is approved and waiting to go out.", posts.some(p => p.status === "waiting") ? "Read what's waiting and say yes or no." : "Start the next batch.");
  const closed = posts.filter(p => p.approved_at && hours(p.approved_at, now) < 168).length; return { cycle, ...spine.limitCards(cards, closed), ladder: s.read("ladder"), days_left: days };
}
/** Follow one id from the moment it came in to the last thing it changed. */
export function trace(x, id) {
  const s = x.s, one = (f, k = "source_id") => s.read(f).filter(r => r[k] === id || r.source_ids?.includes(id) || (f === "cards" && (r.asked_by.includes(id) || r.studied.includes(id)))), sig = s.read("signals").find(r => r.source_id === id); if (!sig) throw new InputError(`I've never seen ${id}.`);
  const cards = one("cards"), sid = new Set([id, ...cards.map(k => k.source_id)]), has = r => sid.has(r.source_id) || r.source_ids?.some(i => sid.has(i));
  return { signal: sig, on: s.read("scored").filter(r => r.source_id === sig.on).map(r => ({ ...r, times: sig.times ?? r.times }))[0] || null /* its score on the day it was found */, cards, shaped: s.read("teardowns").filter(t => !t.saved && cards.some(k => k.studied.includes(t.source_id))).sort((a, b) => b.times - a.times)[0] || null, edits: s.read("edits").filter(has), posts: s.read("posts").filter(has), trials: s.read("trials").filter(has), snapshots: s.read("snapshots").filter(has), scoreboard: s.read("scoreboard").filter(has), learned: s.read("learned").filter(has), next: s.read("signals").filter(q => q.kind === "own comment" && s.read("posts").some(p => p.post_id === q.on && sid.has(p.source_id))) };
}
export function queuePage(x, now) { const cy = cycleNow(x), posts = x.s.read("posts").filter(p => p.cycle === cy || ["waiting", "held"].includes(p.status)), html = pages.queue({ cycle: cy, now, posts, look: Object.fromEntries(posts.map(p => { const q = proofOf(x, p.proof_id); return [p.post_id, beside(texts(p), q)]; })), edits: x.s.read("edits"), cards: x.s.read("cards"), trials: x.s.read("trials"), forms: Object.fromEntries(posts.map(p => [p.post_id, formLines(p.about, x.c.consents)])), cleared: x.s.read("yeses").filter(y => y.what === "nobody"), lanes: x.c.lanes, ladder: x.s.read("ladder"), goals: x.c.goals, dir: `carousels` }); page(x, cy, "queue.html", html);
  showed(x, html, posts.flatMap(p => { const all = [p.post_id, ...texts(p), inWords(p.about), ...formLines(p.about, x.c.consents), ...(p.asides || []), ...(p.edit_id ? [spoken(editOf(x, p))] : [])]; return [[p.post_id, mark(x, p), all], [p.post_id + " words", own(x, p), all]]; }));
}
const spoken = e => (e?.captions || []).map(c => c.text).join(" ");
function cardsPage(x, cycle, now, more = {}) {
  const { s, c } = x, cards = more.cards || s.read("cards").filter(k => k.cycle === cycle), studied = studiedBy(x), look = Object.fromEntries(cards.map(k => { const p = proofOf(x, k.proof_id), t = seen(k); return [k.card_id, { read: p.read, lines: p.lines, beside: beside([...k.keep.map(i => k.hooks[i].text), ...k.body.map(b => b.say)], p), near: closest(t, studied), who: `${[inWords(k.about), ...formLines(k.about, c.consents)].join(" ")}${(n => n.length ? ` Is ${n.map(w => `“${w}”`).join(" or ")} a real person? Your yes says no.` : "")(askWho(t.join("\n"), k.about, [...c.voice.known_names, c.goals.business], c.consents))}` }]; }));
  const html = pages.cards({ refused: [], batch: [], plan: s.read("tests").find(t => t.cycle === cycle), rules: x.rules(), open: [], patterns: s.read("patterns"), ...more, look, cycle, now, cards, goals: c.goals }); page(x, cycle, "cards.html", html);
  showed(x, html, cards.map(k => [k.card_id, cardMark(x, k), [k.card_id, k.title, k.promise, ...k.hooks.map(h => h.text), ...k.keep.map(i => k.hooks[i].screen), ...k.body.flatMap(b => [b.say, b.cue?.asset.replace(/-/g, " ")]), k.ask.text, ...(k.asides || []), inWords(k.about), ...formLines(k.about, c.consents)]]));
}
function stillsPage(x, cycle, now, more = {}) {
  const { s, c } = x, edits = more.edits || s.read("edits").filter(e => e.cycle === cycle), html = pages.stills({ cards: s.read("cards").filter(k => edits.some(e => e.card_id === k.card_id)), reports: {}, take: x.transcript.take(cycle), ...more, cycle, now, edits, goals: c.goals }); page(x, cycle, "stills.html", html);
  showed(x, html, edits.map(e => [e.edit_id, signEdit(e), [spoken(e), e.screen, ...e.cutaways.map(q => q.asset.replace(/-/g, " "))]]));
}
export function boardPage(x, now) { const cy = cycleNow(x); const p = x.s.read("posts").filter(p => p.cycle === cy && p.published_at), days = p.map(p => day(p.published_at)).sort(); page(x, cy, "scoreboard.html", pages.board({ people: days.length ? customers(x.metrics.enquiries?.() ?? null, x.metrics.minutes?.() ?? null, days[0], day(now), new Set(p.map(p => p.card_id)).size, cy) : null, cycle: cy, now, board: x.s.read("scoreboard").filter(b => b.cycle === cy), learned: x.s.read("learned"), trials: x.s.read("trials").filter(t => t.cycle === cy), cards: x.s.read("cards"), rules: x.rules(), ladder: x.s.read("ladder"), asked: x.s.read("proof_wanted"), usual: usuals(x), goals: x.c.goals })); }
export function indexPage(x, now) { const cy = cycleNow(x); write(path.join(x.out, "index.html"), pages.index({ now, cycles: Array.from({ length: cy }, (_, i) => i + 1), cards: x.s.read("cards"), tests: x.s.read("tests"), board: x.s.read("scoreboard"), learned: x.s.read("learned"), posts: x.s.read("posts"), goals: x.c.goals })); }
