#!/usr/bin/env node
// Checks the sums in a campaign folder and works out break-even. Start with START-HERE.md.
import { loadCampaign, checkCampaign, verdict } from "./lib/sheets.mjs";

const usd = (v) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
const later = (w, after, start) => (w === 0 ? "It has paid for itself." : w == null ? `${start} it never pays back.` : `${start} it takes ${w} more weeks to pay back${after ? `, after ${usd(after)} a week in running costs` : ""}.`);

function main([folder, ...extra]) {
  if (!folder || folder === "--help" || extra.length) {
    console.log("How to use this:\n\n  node check-sheets.mjs loop-example\n  node check-sheets.mjs my-campaign\n\nGive it one folder that has the four sheets in it.");
    return folder === "--help" ? 0 : 2;
  }
  const all = checkCampaign(loadCampaign(folder)), { problems, n, after, planned, actual, groups, ranking, totals, weeks, m } = all;
  if (verdict(all)) console.log(`${verdict(all)}\n`);
  for (const p of problems) console.log(`FIX   ${p}`);
  if (problems.length) console.log("");

  if (planned) {
    console.log(`Budget planned: ${usd(planned)}${n.budget != null ? ` of ${usd(n.budget)}` : ""}`);
    for (const [g, v] of Object.entries(groups)) console.log(`  ${g.padEnd(22)} ${usd(v).padStart(8)}  ${((v / planned) * 100).toFixed(1)}%`);
  }
  if (m.breakEven) {
    console.log(`\nTo earn back ${usd(n.budget)} at ${usd(n.left_per_seat)} each, you need ${m.breakEven} extra sales.`);
    console.log(`With every place full from week 1, the campaign could add ${m.mostInCampaign}.${m.mostInCampaign < m.breakEven ? " So it can't pay for itself while it runs." : ""}`);
  }
  if (m.plannedExtra != null) console.log(`Your weekly targets add ${m.plannedExtra} extra sales, worth ${usd(m.plannedMoney)}. ${later(m.plannedWeeksAfter, after, `Holding at ${n.goal},`)}`);
  if (m.good !== undefined) { const w = (x) => (x == null ? "never" : x === 0 ? "by the end" : `${x} weeks after it ends`); console.log(`When the money is back: poor, if half the extra people stop coming, ${w(m.poor)}. Likely, if ${n.goal} a week holds, ${w(m.likely)}. Good, if every place stays full, ${w(m.good)}.`); }
  if (planned) console.log("\nNot in the budget? I can't tell. Answer the eight lines under 'Costs people forget' in the strategy page.");
  if (ranking.length) {
    console.log("\nCreators by score:");
    for (const r of ranking) console.log(`  ${r.score.toFixed(2)}  ${r.creator}${r.decision ? ` (${r.decision})` : ""}`);
  }
  if (m.extra != null) {
    console.log(`\nResults after ${weeks} weeks: ${totals.check_ins} check-ins, ${m.extra} more than ${n.now} a week would have given.`);
    if (m.net != null) {
      console.log(`  Spent ${usd(actual)}. The extra sales left ${usd(m.money)}. Net ${usd(m.net)}, a return of ${m.returnOnSpend}%.`);
      if (m.costPerExtra) console.log(`  Each extra sale cost ${usd(m.costPerExtra)}.`);
      console.log(`  ${later(m.weeksAfter, after, "At last week's level,")}`);
    }
    console.log("  This compares with your normal week. It can't prove the campaign caused the change.");
  }
  console.log(problems.length ? `\n${problems.length} to fix.` : "\nPASS. Every sum in the sheets is right. Whether the numbers you typed are true is up to you.");
  return problems.length ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch (e) { console.error(e.message); process.exitCode = 2; }
