// Take a winner apart. Code measures. A person or a model reads. When the two disagree about a number, the file wins.
import { round, plain, words } from "./files.mjs";
export function measure(m) {
  if (!m.words) { const n = v => v ?? null /* nobody measured it, and that isn't zero */; return { seconds: round(m.seconds, 1), words: null, words_per_second: n(m.words_per_second), cuts: n(m.cuts), cuts_per_10s: m.cuts == null ? null : round(m.cuts / m.seconds * 10, 1), first_cut: null, spoken_hook: m.first_spoken || "(not noted)", said: m.first_spoken || "" }; } // notes on a video, not the whole transcript
  const said = m.words || [], text = said.map(w => w[0]).join(" "), first = said.filter(w => w[1] < 2).map(w => w[0]), talk = said.length ? said.at(-1)[2] - said[0][1] : 0;
  return { seconds: round(m.seconds, 1), words: said.length, words_per_second: talk ? round(said.length / talk, 1) : 0, cuts: m.cuts.length, cuts_per_10s: round(m.cuts.length / m.seconds * 10, 1), first_cut: m.cuts[0] ?? null, spoken_hook: said.length ? first.join(" ") : "(no talking)", said: text };
}
export function teardown(row, media, reading, comments) {
  const m = measure(media), notes = [];
  if (reading?.seconds && Math.abs(reading.seconds - m.seconds) > m.seconds * .05) notes.push(`The reading said ${reading.seconds} seconds. The file is ${m.seconds}. The file wins.`);
  const caption = row.caption.split(/[.!\n]/)[0].trim() || "(no caption)";
  if (m.said && row.caption && plain(caption) !== plain(m.spoken_hook)) notes.push("The caption opens differently from what's said out loud.");
  return { source_id: row.source_id, account: row.account, times: row.times, url: row.url, pattern: reading?.pattern || "not read yet", what_it_does: reading?.what_it_does || "", read_from: reading?.read_from || "", ...m, caption_hook: caption, notes, comments: comments.length };
}
/** A post you took notes on before this pull. Its times-usual was worked out then, from a different set of posts, so the two are never mixed in one list. */
export const saved = r => ({ source_id: "S-" + r.id, account: r.account, url: r.url, times: r.times, pattern: r.pattern, what_it_does: r.what_it_does, read_from: "saved notes", seconds: r.seconds, words: null, words_per_second: null, cuts: null, cuts_per_10s: null, first_cut: null, spoken_hook: "(not noted)", said: "", caption_hook: "(not noted)", notes: [], comments: 0, saved: true });
/** Three winners on three different accounts, or it's one person's style and not a pattern. */
export function findPatterns(teardowns, defs, cfg) {
  return defs.map(d => {
    const w = teardowns.filter(t => t.pattern === d.pattern_id), a = [...new Set(w.map(t => t.account))], ok = w.length >= cfg.winners && a.length >= cfg.accounts;
    const mid = k => { const v = w.map(t => t[k]).filter(Boolean).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
    return { pattern_id: d.pattern_id, name: d.name, beats: d.beats, fits: d.fits, winners: w.map(t => t.source_id), accounts: a, status: ok ? "lead" : "watching", seconds: mid("seconds"), words_per_second: mid("words_per_second"), why: ok ? `${w.length} winners on ${a.length} accounts.` : `${w.length} winner${w.length === 1 ? "" : "s"} on ${a.length} account${a.length === 1 ? "" : "s"}. It needs ${cfg.winners} winners on ${cfg.accounts} different accounts.` };
  });
}
export const runOf = (a, b, n) => { const x = words(plain(a)), y = " " + plain(b) + " "; for (let i = 0; i + n <= x.length; i++) { const s = x.slice(i, i + n).join(" "); if (y.includes(` ${s} `)) return s; } return null; };
