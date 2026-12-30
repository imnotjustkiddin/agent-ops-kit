// The editing engine. It works on words and times, not on pixels, so it can be checked before anything is rendered.
//   1 find "card three" in the recording   2 match every line of the script to each time it was said   3 keep the last clean take
//   4 cut the gaps and the ums   5 land each cutaway on its cue word   6 captions   7 checks
import { round, words, plain } from "./files.mjs";
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const tok = w => plain(w).replace(/ /g, "");

/** Split one long recording at the words "card one", "card two" and so on. */
export function findCards(ws) {
  const marks = []; ws.forEach((w, i) => { const n = NUM[tok(ws[i + 1]?.[0] || "")] || +tok(ws[i + 1]?.[0] || ""); if (tok(w[0]) === "card" && n && (!i || w[1] - ws[i - 1][2] >= .4)) marks.push({ n, i }); });
  return marks.map((m, k) => ({ n: m.n, from: m.i + 2, to: marks[k + 1]?.i ?? ws.length }));
}
/** Line up a script line with what was said from word i. Returns which words matched and what was extra. */
function align(line, ws, i, to, fillers) {
  const used = [], at = []; let j = i, extra = 0;
  for (const [n, want] of line.entries()) {
    let k = j; while (k < to && k - j < 4 && tok(ws[k][0]) !== want) k++;
    if (k < to && tok(ws[k][0]) === want) { extra += ws.slice(j, k).filter(w => !fillers.includes(tok(w[0]))).length; used.push(k); at.push(n); j = k + 1; }
  }
  return { used, at, lost: line.filter((_, n) => !at.includes(n)), share: used.length / line.length, extra, ends: used.at(-1), whole: tok(ws[used.at(-1)]?.[0] || "") === line.at(-1) };
}
// The only words a take may lose. A list of words that matter ("not", "never", "only", "before") would always miss one, so every other word matters.
const MAY_LOSE = new Set(["the", "a", "an", "and", "that", "so"]);
/** Every time a line was said. A take is clean when every word that carries meaning is there, it reaches the last word, and nothing else was said in the middle. */
export function takesOf(text, ws, seg, cfg) {
  const line = words(text).map(tok).filter(Boolean), out = [];
  for (let i = seg.from; i < seg.to; i++) if (tok(ws[i][0]) === line[0]) {
    const a = align(line, ws, i, seg.to, cfg.fillers); if (a.share < .4) continue;
    out.push({ from: i, ...a, clean: a.share >= cfg.match && a.lost.every(w => MAY_LOSE.has(w)) && a.whole && a.extra === 0 });
  }
  return out;
}
export const bestTake = takes => takes.filter(t => t.clean).at(-1) || null;

/** Turn the chosen words into pieces of the recording, leaving out ums and any gap of 0.4 seconds or more. */
export function pieces(chosen, ws, cfg) {
  const out = []; let cur = null;
  for (const { beat, frame, used } of chosen) for (const k of used) {
    const [, s, e] = ws[k];
    if (cur && cur.beat === beat && k === cur.last + 1 && s - cur.end < cfg.gap) { cur.end = e; cur.last = k; }
    else out.push(cur = { beat, frame, first: k, last: k, start: s, end: e });
  }
  let t = 0;
  return out.map(p => { // a little air each side, but never so much that the next word gets in
    const before = p.first ? (p.start - ws[p.first - 1][2]) / 2 : p.start, after = ws[p.last + 1] ? (ws[p.last + 1][1] - p.end) / 2 : cfg.keep_after;
    const from = round(p.start - Math.min(cfg.keep_before, Math.max(0, before)), 3), to = round(p.end + Math.min(cfg.keep_after, Math.max(0, after)), 3), at = t; t = round(t + to - from, 3);
    return { beat: p.beat, frame: p.frame, zoom: cfg.frames[p.frame], from, to, at: round(at, 3), first: p.first, last: p.last };
  });
}
const when = (k, ps, ws) => { const p = ps.find(p => k >= p.first && k <= p.last); return p ? round(p.at + ws[k][1] - p.from, 3) : null; };
const length = ps => { const p = ps.at(-1); return p ? round(p.at + p.to - p.from, 2) : 0; };

export function captions(chosen, ps, ws, max) {
  const out = [];
  for (const { text, used, at } of chosen) {
    const said = words(text).filter(w => tok(w)), all = used.map((k, i) => ({ k, w: said[at ? at[i] : i] ?? ws[k][0] })), phrases = [[]];
    for (const x of all) { phrases.at(-1).push(x); if (/[.?!,]$/.test(x.w)) phrases.push([]); }
    for (const ph of phrases) { // split a long phrase evenly, so one word is never left on its own
      const n = Math.ceil(ph.length / max); for (let g = 0; g < n; g++) {
        const group = ph.slice(Math.round(g * ph.length / n), Math.round((g + 1) * ph.length / n)), k = group.at(-1).k, p = ps.find(p => k >= p.first && k <= p.last);
        out.push({ from: when(group[0].k, ps, ws), to: round(p.at + ws[k][2] - p.from, 3), text: group.map(g => g.w).join(" ") });
      }
    }
  }
  return out.map((c, i) => ({ ...c, to: Math.min(Math.max(c.to, c.from + .3), out[i + 1]?.from ?? 1e9) })).map(c => ({ ...c, to: round(c.to, 3) }));
}
const clock = t => { const ms = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, "0"); return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const srt = cs => cs.map((c, i) => `${i + 1}\n${clock(c.from)} --> ${clock(c.to)}\n${c.text}\n`).join("\n");

/** One edit for each hook. Version B changes the opening picture and drops the spare beat, because a new hook alone counts as the same video. */
export function editCard(card, take, cfg, { flip = false } = {}) {
  const ws = take.words, seg = findCards(ws).find(s => s.n === +card.card_id.split("-")[1]);
  if (!seg) return { edits: [], needs: [`${card.card_id}: I never heard “card ${+card.card_id.split("-")[1]}” in the recording.`], report: [] };
  const report = [], needs = [], got = {};
  const lines = [...card.keep.map((k, j) => ({ id: "AB"[j], text: card.hooks[k].text, hook: card.hooks[k] })), ...card.body.map(b => ({ id: b.id, text: b.say, beat: b }))];
  for (const l of lines) {
    const all = takesOf(l.text, ws, seg, cfg), best = bestTake(all); got[l.id] = best;
    report.push({ line: l.id, text: l.text, tries: all.length, kept: best ? all.indexOf(best) + 1 : 0, lost: all.at(-1)?.clean === false ? all.at(-1).lost : [], at: best ? ws[best.used[0]][1] : null });
    if (!best) needs.push(l.beat?.removable ? `${card.card_id}: ${l.id} was never said cleanly. It can come out, so I left it out.` : `${card.card_id}: “${l.text}” was never said cleanly.${all.at(-1)?.lost.length ? ` I didn't hear “${all.at(-1).lost.join(" ")}”.` : ""} Record it again.`);
  }
  if (!Object.values(got).some(Boolean)) return { edits: [], needs: [`${card.card_id}: what was said after “card ${seg.n}” doesn't match this script. Were the cards filmed in another order?`], report };
  const must = card.body.filter(b => !b.removable); if (must.some(b => !got[b.id])) return { edits: [], needs, report };
  const edits = ["A", "B"].filter(v => got[v]).map((v, j) => {
    const hook = card.hooks[card.keep[j]], cutFirst = (v === "B") !== flip, spare = card.body.filter(b => b.removable && got[b.id]).map(b => b.id), drop = cutFirst ? spare : [];
    const chosen = [{ beat: "hook", frame: "punch", text: hook.text, used: got[v].used, at: got[v].at }, ...card.body.filter(b => got[b.id] && !drop.includes(b.id)).map(b => ({ beat: b.id, frame: b.frame, text: b.say, used: got[b.id].used, at: got[b.id].at }))];
    const ps = pieces(chosen, ws, cfg), secs = length(ps), cuts = [];
    if (cutFirst) { const c = card.body.find(b => b.cue && !drop.includes(b.id)).cue; cuts.push({ asset: c.asset, word: null, from: 0, to: 1.2, why: "Opening picture" }); }
    for (const b of card.body) if (b.cue && got[b.id] && !drop.includes(b.id)) {
      const k = got[b.id].used.find(k => tok(ws[k][0]) === tok(b.cue.word)), at = k == null ? null : when(k, ps, ws); if (at == null) { needs.push(`${card.card_id}: I couldn't find the cue word “${b.cue.word}”.`); continue; }
      const last = cuts.at(-1); if (last && last.to > at && at - last.from >= .7) last.to = at; // the earlier picture gives way, so this one lands on its word
      const from = Math.max(at, last?.to ?? 0); cuts.push({ asset: b.cue.asset, word: b.cue.word, word_at: at, from, to: round(Math.min(from + cfg.cutaway_seconds, secs), 3) });
    }
    const e = { edit_id: `${card.card_id}-${v}`, card_id: card.card_id, cycle: card.cycle, source_id: card.source_id, hook_id: hook.hook_id, hook_kind: hook.kind, clip: take.clip, opens_on: cutFirst ? "cutaway" : "face", left_out: [...drop, ...card.body.filter(b => !got[b.id]).map(b => b.id)], screen: hook.screen, pieces: ps.map(({ first, last, ...p }) => p), cutaways: cuts, captions: captions(chosen, ps, ws, cfg.caption_words), seconds: secs, was: round(ws[seg.to - 1][2] - ws[seg.from][1], 1) };
    e.checks = check(e, chosen, ws, cfg); return e;
  });
  return { edits, needs, report };
}
const RAW = "After render";
export function check(e, chosen, ws, cfg) {
  const all = chosen.flatMap(c => c.used), first = e.captions[0]?.from ?? 9, t = (name, ok, note) => ({ name, ok: !!ok, note });
  const biggest = Math.max(...e.pieces.map(p => p.zoom)), crop = Math.floor(cfg.source.w / biggest);
  return [
    t("Opens within half a second of the first word", first <= .5, `${first.toFixed(2)}s`),
    t("No um, false start or repeat left in", all.every((k, i) => !cfg.fillers.includes(tok(ws[k][0]))) && new Set(all).size === all.length, `${e.pieces.length} pieces kept`),
    t("Every silence is shorter than the limit", e.captions.every((c, i) => !i || c.from - e.captions[i - 1].to < cfg.gap), `under ${cfg.gap}s`),
    t("Each cutaway lands on its word", e.cutaways.every(c => c.word === null || Math.abs(c.from - c.word_at) <= .1), `${e.cutaways.length} cutaways`),
    t("Cutaways don't overlap, and none is a flash", e.cutaways.every((c, i) => (!i || c.from >= e.cutaways[i - 1].to) && c.to - c.from >= .7), ""),
    t(`Captions are ${cfg.caption_words} words or fewer`, e.captions.every(c => words(c.text).length <= cfg.caption_words && c.to > c.from), `${e.captions.length} captions`),
    t("Punch-ins never stretch the picture", crop >= cfg.out.w, `tightest crop is ${crop}px wide, and we need ${cfg.out.w}`),
    { name: `Loudness is ${cfg.loudness} LUFS, within 1`, ok: null, note: RAW }, { name: "Captions and cutaways stay off the face", ok: null, note: RAW }, { name: "Watched once with the sound off, by a person", ok: null, note: RAW },
  ];
}
/** A pair is a fair test only when the versions are different videos. The hook alone doesn't count. */
export function differences(a, b) {
  const d = []; if (a.hook_id !== b.hook_id) d.push("hook"); if (a.opens_on !== b.opens_on) d.push("opening picture"); if (a.left_out.join() !== b.left_out.join()) d.push("beats"); if (Math.abs(a.seconds - b.seconds) >= 2) d.push("length");
  return d;
}
/** Cut one edit to fit a platform's length, by taking out the spare beat first. */
export function fit(e, max, spare) {
  if (e.seconds <= max) return { seconds: e.seconds, drop: [] };
  const gone = e.pieces.filter(p => spare.includes(p.beat)).reduce((n, p) => n + p.to - p.from, 0), s = round(e.seconds - gone, 2);
  return s <= max ? { seconds: s, drop: spare } : null;
}
/** The same edit as an ffmpeg command. It's written to a file for you to read. The kit never runs it. */
export function ffmpeg(e, cfg) {
  const { w, h } = cfg.source, o = cfg.out, V = [], id = {};
  e.pieces.forEach((p, i) => { const cw = 2 * Math.floor(w / p.zoom / 2), ch = 2 * Math.floor(h / p.zoom / 2); V.push(`[0:v]trim=${p.from}:${p.to},setpts=PTS-STARTPTS,crop=${cw}:${ch}:(iw-ow)/2:(ih-oh)/3,scale=${o.w}:${o.h},fps=30,setsar=1[v${i}]`, `[0:a]atrim=${p.from}:${p.to},asetpts=PTS-STARTPTS[a${i}]`); });
  V.push(e.pieces.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${e.pieces.length}:v=1:a=1[base][voice]`);
  let last = "base"; e.cutaways.forEach((c, i) => { V.push(`[${i + 1}:v]scale=${o.w}:${o.h}:force_original_aspect_ratio=increase,crop=${o.w}:${o.h},trim=0:${round(c.to - c.from, 3)},setpts=PTS-STARTPTS+${c.from}/TB[c${i}]`, `[${last}][c${i}]overlay=eof_action=pass:enable='between(t,${c.from},${c.to})'[o${i}]`); last = `o${i}`; });
  V.push(`[${last}]subtitles=${e.edit_id}.srt:force_style='Fontsize=15,Bold=1,Outline=2,Alignment=2,MarginV=70'[out]`, `[voice]loudnorm=I=${cfg.loudness}:TP=-1.5:LRA=11,aresample=48000[sound]`);
  return `# ${e.edit_id}: ${e.seconds} seconds from ${e.clip}\n# Put the take and the cutaway clips in this folder, read this through, then run it.\n# The words over the opening (“${e.screen}”) aren't in here. Add them in your editor, or in Remotion.\nffmpeg -i ${e.clip} ${e.cutaways.map(c => `-i ${c.asset}.mp4`).join(" ")} \\\n -filter_complex "\n${V.join(";\n")}" \\\n -map "[out]" -map "[sound]" -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k ${e.edit_id}.mp4\n`;
}
