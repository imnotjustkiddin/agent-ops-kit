// Gathers what the pages need and writes them. The one record it keeps is which draft each person was shown, so an answer can be tied to it.
import fs from "node:fs";
import path from "node:path";
import { writeSafely } from "./files.mjs";
import { STAGES } from "./stages.mjs";
import { credible } from "./content.mjs";
import { cards } from "./health.mjs";
import { lanes, mayGo, signed } from "./ladder.mjs";
import { owed } from "./desk.mjs";
import { questions } from "./never.mjs";
import { history } from "./handoff.mjs";
import { grade } from "./bar.mjs";
import { digest, waitingCode } from "./yes.mjs";
import { tune, shows, wants } from "./engine.mjs";
import * as P from "./pages.mjs";
import { reviewPage } from "./pipeline.mjs";

/** Measures every part and writes the page. */
export async function saveParts(ctx) { const t = await tune(ctx); writeSafely(path.join(ctx.outDir, "parts.html"), P.partsPage({ now: ctx.now, ...t }, shows, wants)); return t; }

export async function pages(ctx, extra = {}) {
  const { state, now } = ctx, put = (f, s) => writeSafely(path.join(ctx.outDir, f), s), items = await owed(ctx), L = lanes(ctx);
  const people = Object.values(state.contacts).filter(c => state.deals[c.id]).map(c => {
    const d = state.deals[c.id], o = items.find(o => o.contact_id === c.id), m = state.meetings[c.id];
    const end = /Reply: (no|bounce)$/.test(c.reason) ? c.reason.replace("Reply: no", "Ended: said no").replace("Reply: ", "Ended: ") : "";
    const next = o ? `${o.rep_name} owes an answer` : end || { "Written to": c.wait_until && now < c.wait_until ? `Waiting until ${c.wait_until}` : "Sequence is running", "Replied": Object.entries(state.answers).some(([k, v]) => v.closed && state.events[k]?.contact_id === c.id) ? "A person closed this one" : "Answered. Waiting for them", "Booked": `Call ${m?.start.replace("T", " ")}`, "Call held": "Recap is out. Waiting for their yes", "Plan agreed": `Next meeting ${state.recaps[c.id]?.call.next_meeting}`, "Customer": "Look after them" }[d.stage] || "";
    return { name: c.name, company: c.company, rep: ctx.repName(c.rep), stage: d.stage, next, proof: Object.values(d.log.at(-1)?.proof || {}).at(-1)?.replace(`${ctx.campaign.id}.`, "") };
  });
  put("board.html", P.boardPage({ now, stages: STAGES.slice(1), people, gates: ctx.team.reps.map(r => ({ name: r.name, ...credible(ctx, r.id) })), cards: await cards(ctx), held: Object.values(state.contacts).filter(c => ["hold", "stop"].includes(c.stage)) }));
  put("desk.html", P.deskPage({ now, items, questions: questions(ctx), late_to: ctx.desk.late_list_goes_to }));
  state.shown = Object.fromEntries(items.filter(o => o.draft).map(o => [o.id, digest(o.draft)])); ctx.save();
  const emails = Object.values(state.drafts).filter(d => !state.sends[d.key]).map(d => { const s = ctx.sequence.steps[d.step], c = state.contacts[d.contact_id]; return { ...s, ...d, name: c.name, company: c.company, step_name: d.step ? "Follow-up email" : "First email", rep_name: ctx.repName(d.rep), approved: state.approvals[d.key] || null, may: mayGo(ctx, "cold emails", d.key) }; });
  const notes = Object.values(state.touch_drafts).map(d => { const s = ctx.sequence.linkedin[d.kind], c = state.contacts[d.contact_id]; return { ...s, name: d.name, company: c.company, step_name: `LinkedIn ${d.kind}`, rep_name: ctx.repName(d.rep), body: d.text, source: "", approved: state.approvals[d.key] || null, may: mayGo(ctx, d.lane, d.key, true), bar: grade(d.text, d.kind, ctx.barFor({ account: {}, values: { first_name: c.first_name, company: c.company, sender_name: ctx.repName(d.rep) } })) }; });
  put("review.html", P.reviewHtml({ now, drafts: [...emails, ...notes], code: waitingCode(ctx) }));
  put("review.md", reviewPage(ctx));
  put("yeses.html", P.yesesPage({ now, yeses: Object.entries(state.approvals).map(([key, y]) => ({ key: key.replace(`${ctx.campaign.id}.`, ""), ...y })) }));
  const back = {}; for (const l of Object.values(L)) { const last = l.log.at(-1); if (last && last.verdict !== "same") { let n = 0; for (const x of l.log.slice(0, -1).reverse()) { if (x.verdict !== "same") break; n++; } back[l.id] = `It was at ${n}. ${last.verdict === "edited" ? "Then one was edited." : `Then one was ${last.verdict}.`}`; } }
  put("ladder.html", P.ladderPage({ now, lanes: Object.values(L).map(l => ({ ...l, signed: Boolean(signed(ctx, l.id)) })), notes: back }));
  const far = Object.entries(state.deals).sort((a, b) => STAGES.indexOf(b[1].stage) - STAGES.indexOf(a[1].stage))[0];
  const files = [["board.html", "The pipeline board"], ["desk.html", "The reply desk: what's owed, with a draft and the thinking"], ["review.html", "Messages waiting for a yes"], ["ladder.html", "Twenty in a row, lane by lane"], ["yeses.html", "Every yes: who, when and the exact words"]];
  if (far) { const c = state.contacts[far[0]], a = state.accounts[c.account_id]; put("journey.html", P.journeyPage({ person: { ...c, signal: a.signal, source: a.signal_source }, steps: history(ctx, c.id) })); files.push(["journey.html", `${c.name}, start to finish`]); }
  for (const [id, r] of Object.entries(state.recaps)) { put(`recap-${id}.html`, P.recapPage(r, state.contacts[id].name)); files.push([`recap-${id}.html`, `The recap for ${state.contacts[id].name}`]); }
  if (state.learned) { put("learned.html", P.learnedPage({ now, learned: state.learned })); files.push(["learned.html", "What we learned"]); }
  for (const [f, t] of [["parts.html", "Every part, its settings and the one to work on"], ["board-20-january.html", "The board on 20 January, when the call was booked"], ["desk-19-january.html", "The desk on 19 January, with a draft that has learned"], ["cases.html", "What we did last time"], ...Object.keys(state.meetings).map(id => [`prep-${id}.html`, `Before the call with ${state.contacts[id].name}`]), ...Object.values(state.posts).filter(p => p.slides).map(p => [`posts/${p.rep}-${p.id}.html`, `${ctx.repName(p.rep)}'s carousel: ${p.slides[0].text}${p.status === "held" ? " (held)" : ""}`])]) if (fs.existsSync(path.join(ctx.outDir, f))) files.push([f, t]);
  const all = Object.values(state.events), n = k => all.filter(e => e.kind === k).length, wrote = new Set(Object.values(state.sends).filter(s => s.status === "sent").map(s => s.contact_id)).size, late = items.filter(o => o.late).length, top = far && STAGES.indexOf(far[1].stage) > 0 ? `${state.contacts[far[0]].name} at ${state.contacts[far[0]].company} got furthest: ${far[1].stage.toLowerCase()}.` : "";
  put("index.html", P.indexPage(now, files, wrote ? [`${wrote} people were written to, and ${new Set(all.filter(e => !["bounce", "auto-reply"].includes(e.kind)).map(e => e.contact_id)).size} wrote back. ${n("no")} said no and won't hear from us again.`, ...(top ? [top] : []), `${items.length} answers are owed now${late ? `, and ${late} of them ${late === 1 ? "is" : "are"} late` : ""}.`, ...(state.tuned?.weakest ? [`The part to work on is "${state.tuned.weakest}". ${state.tuned.change.do}.`] : [])] : []));
  return files;
}
