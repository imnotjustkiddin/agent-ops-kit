// The end of one campaign is the beginning of the next. A person decides, and the casting list starts from what happened.
import fs from "node:fs";
import path from "node:path";
import { parseCsv, loadCampaign, checkCampaign } from "./sheets.mjs";
import { cannot } from "./trust.mjs";
import { SHEETS, creditTo, costOf, usd, isPerson, isDay, checkChain, loadChain, decisionOn } from "./chain.mjs";

const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (header, rows) => `${[header.join(","), ...rows.map((r) => header.map((h) => cell(r[h])).join(","))].join("\n")}\n`;

export function decide(folder, { id, name, on }) {
  const file = path.join(folder, SHEETS.decisions), { header, rows } = parseCsv(fs.readFileSync(file, "utf8")), d = rows.find((r) => r.id === id);
  if (!d) throw new Error(`I can't find a decision called ${id}.`); if (!isPerson(name)) throw new Error("A person decides. Add --name and whose decision it is."); if (!isDay(on)) throw new Error("Add --on and the date, like 2027-03-15.");
  if (d.decided_on) { if (d.decided_by === name && d.decided_on === on) return { d, again: true }; throw new Error(`${id} was decided by ${d.decided_by} on ${d.decided_on}. If it changed, add a new row.`); }
  if (d.proposed_on && on < d.proposed_on) throw new Error(`${id} was only proposed on ${d.proposed_on}.`);
  const c = loadChain(folder), no = cannot(c, name, "decide"); if (no) throw new Error(`A person decides. ${no}. Ask the owner. Only they add a name to that list.`);
  d.decided_on = on; d.decided_by = name; fs.writeFileSync(file, toCsv(header, rows)); return { d, again: false };
}

export function startNext(from, to, blank, counts = null) {
  if (fs.existsSync(to)) throw new Error(`${to} is already there. I won't write over a campaign.`);
  const c = loadChain(from, { counts }), all = checkChain(c), sums = checkCampaign({ ...loadCampaign(from), ...(counts ? { results: counts(from) } : {}) }).problems, problems = [...sums, ...all.problems.filter((p) => !all.happened.includes(p))]; if (problems.length) throw new Error(`Finish this campaign first. It has ${problems.length} ${problems.length === 1 ? "problem" : "problems"}. Run: node run.mjs check ${from}`);
  const open = c.decisions.filter((d) => !d.decided_on); if (!c.decisions.length || open.length) throw new Error(`Nobody has decided ${open.length ? open.map((d) => d.id).join(", ") : "anything"} yet. The next campaign starts from those decisions.`);
  const said = (id) => { const s = c.scores.find((r) => r.creator_id === id), d = decisionOn(c, id), n = creditTo(c, id); return d ? `${d.decision}. ${n} check-ins with their code at ${n ? `$${d.cost_each}` : "no known cost"} each` : `${s?.decision || "Not scored"}. ${s?.reason || ""}`.trim(); };
  const order = { Keep: 0, Reserve: 1, Unsure: 1 }, rows = c.sourcing.map((r) => { const d = decisionOn(c, r.creator_id)?.decision || c.scores.find((s) => s.creator_id === r.creator_id)?.decision; return { ...r, how_found: "Last campaign", go_to_scoring: ["Keep", "Reserve", "Unsure"].includes(d) ? "yes" : "", last_time: said(r.creator_id), where_viewers_are: `Check again. It was: ${r.where_viewers_are}`, viewers_proof: "", usual_views: "", past_posts: "", looked_by: "", looked_on: "", rank: order[d] ?? 2 }; }).sort((a, b) => a.rank - b.rank);
  fs.cpSync(blank, to, { recursive: true }); fs.writeFileSync(path.join(to, SHEETS.sourcing), toCsv(c.sourcingHeader, rows));
  const ads = decisionOn(c, "ADS");
  return { rows, happened: all.happened, note: ads ? `Ads: ${ads.decision}. Last time they cost ${usd(costOf(c, "ADS"))} for ${creditTo(c, "ADS")} check-ins.` : "" };
}
