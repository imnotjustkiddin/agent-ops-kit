// One do-not-contact list for the whole kit folder, whichever folder the results go to. The practice run keeps its own, beside its results.
import fs from "node:fs";
import path from "node:path";
import { InputError, readCsv, readJson, writeSafely } from "./files.mjs";
import { day } from "./clock.mjs";
import { checkSuppressionRows, normal } from "./suppress.mjs";
import { digest } from "./yes.mjs";

const COLUMNS = ["type", "value", "name", "company", "reason", "added_on"], NAMES = { suppression: "no-list.csv", asks: "no-questions.csv" };
const cell = v => `"${String(v ?? "").replace(/\s+/g, " ").replace(/"/g, '""')}"`, isAsk = r => ["ask", "settled"].includes(r.type);
const rowKey = r => COLUMNS.map(k => String(r[k] ?? "").trim()).join("\u0001"), heardKey = e => [normal(e.from), e.received, e.text].join("\u0001");
/** Where the one list lives. Reset never clears it, and neither does a new campaign. */
export const homeOf = root => path.join(root, "do-not-contact");
export const noFile = root => path.join(homeOf(root), NAMES.suppression);
const at = (ctx, k) => ctx.state.practice ? path.join(ctx.outDir, k === "asks" ? "practice-questions.csv" : "practice-no-list.csv") : path.join(homeOf(ctx.root), NAMES[k]);
const heardAt = ctx => path.join(homeOf(ctx.root), "heard.json");
const read = f => fs.existsSync(f) ? checkSuppressionRows(readCsv(f, ["type", "value", "reason", "added_on"]), InputError, path.basename(f)) : [];

/** Adds what's missing and loses nothing. A question can open, close and open again in the same words, so it counts how often each row comes up. */
export function merge(into, more) {
  const left = {}, out = [...into]; for (const r of into) left[rowKey(r)] = (left[rowKey(r)] || 0) + 1;
  for (const r of more) { const k = rowKey(r); if (left[k] > 0) left[k]--; else out.push(r); }
  return out;
}
function write(ctx, k) {
  const text = [COLUMNS.join(","), ...ctx.state[k].map(s => COLUMNS.map(c => cell(s[c])).join(","))].join("\n") + "\n";
  // Each results folder keeps a copy, so a folder that's moved takes its noes along.
  for (const f of new Set([at(ctx, k), ...(ctx.state.practice ? [] : [path.join(ctx.outDir, NAMES[k])])])) if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== text) writeSafely(f, text);
}
const settledAt = ctx => path.join(homeOf(ctx.root), "settled.json"), settledKeys = ctx => ctx.state.practice || !fs.existsSync(settledAt(ctx)) ? [] : readJson(settledAt(ctx));
/** One exact message: its id, who sent it, when, and every word. Change any of them and it's a new message. */
const messageKey = e => digest("message", e.print, e.received), formKey = f => digest("form", f.id, normal(f.email), f.received, f.asked);
/** Settled means a person closed it, or it's a no from an address we knew, so there was nothing left to find out. */
const settledIn = s => [...Object.values(s.events || {}), ...Object.values(s.unmatched || {})].filter(e => e.print && (s.answers?.[e.id]?.status === "done" || ["no", "complaint"].includes(e.kind) && (e.contact_id || !e.person))).map(messageKey);
/** Remembered for the whole kit, so the next campaign doesn't ask about the same message again. The no itself stays on the list. */
export function keepSettled(ctx, more = []) {
  if (ctx.state.practice) return;
  const had = settledKeys(ctx), all = new Set([...had, ...settledIn(ctx.state), ...more]); if (all.size > had.length) writeSafely(settledAt(ctx), [...all]);
}
export const settled = (ctx, e) => settledKeys(ctx).includes(messageKey(e));
export const formSettled = (ctx, f) => settledKeys(ctx).includes(formKey(f));
export const settleForm = (ctx, f) => keepSettled(ctx, [formKey(f)]);

/** Lists and records that an earlier run left in any folder inside the kit. */
const older = ctx => fs.readdirSync(ctx.root, { recursive: true }).map(f => path.join(ctx.root, String(f))).filter(f => [...Object.values(NAMES), "state.json"].includes(path.basename(f)) && path.dirname(f) !== homeOf(ctx.root) && f !== path.join(ctx.outDir, "state.json"));

/** Reads the list as it is on the disk this minute. all: look through every older folder too, which happens once at the start of each run. */
export function refresh(ctx, { all = false } = {}) {
  const { state } = ctx, had = state.heard, found = { suppression: read(at(ctx, "suppression")), asks: read(at(ctx, "asks")) }, unread = [], closed = [];
  const addAll = rows => { found.suppression = merge(found.suppression, rows.filter(r => !isAsk(r))); found.asks = merge(found.asks, rows.filter(isAsk)); };
  if (!state.practice) {
    for (const k of Object.keys(NAMES)) addAll(read(path.join(ctx.outDir, NAMES[k])));
    if (all) for (const f of older(ctx)) {
      if (!f.endsWith(".json")) { addAll(read(f)); continue; }
      const s = readJson(f); if (s.practice) continue;
      closed.push(...settledIn(s));
      addAll([...(s.suppression || []), ...(s.asks || [])]); unread.push(...(s.heard || []).filter(e => !s.events?.[e.id] && !s.unmatched?.[e.id]));
    }
  }
  addAll([...state.suppression, ...state.asks]); Object.assign(state, found);
  if (!state.practice) {
    const shared = fs.existsSync(heardAt(ctx)) ? readJson(heardAt(ctx)) : [], keys = new Set(shared.map(heardKey));
    state.heard = [...shared, ...had.filter(e => !keys.has(heardKey(e)))];
    for (const e of unread) if (!state.heard.some(x => heardKey(x) === heardKey(e))) keepHeard(ctx, e);
    if (all) keepSettled(ctx, closed);
  }
  for (const k of Object.keys(NAMES)) if (state[k].length) write(ctx, k);
}
export function addRow(ctx, row) {
  const r = Object.fromEntries(COLUMNS.map(k => [k, String(row[k] ?? "").replace(/\s+/g, " ").trim()])); r.added_on ||= day(ctx.now);
  refresh(ctx); const k = isAsk(r) ? "asks" : "suppression"; ctx.state[k].push(r); write(ctx, k); // On the disk straight away. A no can't wait for the rest of the run.
}
/** What somebody said out loud. Every results folder can see it, and it holds them everywhere until it's been read. */
export function keepHeard(ctx, { from, name, received, kind, text, heard_by }) {
  const n = Math.max(0, ...[...ctx.state.heard.map(e => e.id), ...Object.keys(ctx.state.events), ...Object.keys(ctx.state.unmatched)].map(id => Number(/^H(\d+)$/.exec(id)?.[1] || 0)));
  const e = { id: `H${n + 1}`, received, from, name, kind, text, heard_by, ...(ctx.state.practice ? {} : { folder: path.relative(ctx.root, ctx.outDir) }) };
  ctx.state.heard.push(e); if (!ctx.state.practice) writeSafely(heardAt(ctx), ctx.state.heard);
  addRow(ctx, { type: "ask", value: normal(from), name: e.id, reason: `"${text.slice(0, 160)}"`, added_on: day(received) });
  return e;
}
/** After a reset, words this folder has already dealt with aren't new again. */
export function closeHeard(root, outDir) {
  const f = path.join(homeOf(root), "heard.json"); if (!fs.existsSync(f)) return;
  writeSafely(f, readJson(f).map(e => e.folder === path.relative(root, outDir) ? { ...e, folder: null } : e));
}
