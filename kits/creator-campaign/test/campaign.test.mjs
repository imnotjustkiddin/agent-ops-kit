import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadCampaign, checkCampaign, parseCsv } from "../lib/sheets.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...p) => path.join(root, ...p);
const read = (...p) => fs.readFileSync(at(...p), "utf8");

// A copy of the example with some text swapped, so each test breaks one thing.
function changed(file, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "campaign-"));
  fs.cpSync(at("loop-example"), dir, { recursive: true });
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  assert.ok(text.includes(from), from);
  fs.writeFileSync(path.join(dir, file), text.replace(from, to));
  return checkCampaign(loadCampaign(dir));
}
const finds = (result, words) => assert.ok(result.problems.some((p) => p.includes(words)), result.problems.join("\n"));

test("Loop's sheets are right, and the money is worked out the long way", () => {
  const { problems, planned, actual, totals, m } = checkCampaign(loadCampaign(at("loop-example")));
  assert.deepEqual(problems, []);
  assert.equal(planned, 6000);
  assert.equal(actual, 6000);
  assert.equal(m.breakEven, 200);
  assert.equal(m.mostInCampaign, 168);
  assert.equal(m.plannedExtra, 62);
  assert.equal(m.plannedWeeksAfter, 9);
  assert.equal(totals.check_ins, 150);
  assert.equal(m.extra, 78);
  assert.equal(m.money, 2340);
  assert.equal(m.net, -3660);
  assert.equal(m.returnOnSpend, -61);
  assert.equal(m.weeksAfter, 7);
});

test("the written pages use the same numbers as the sheets", () => {
  const { totals, budget } = { ...checkCampaign(loadCampaign(at("loop-example"))), budget: parseCsv(read("loop-example/03-budget.csv")).rows };
  const report = read("loop-example/13-final-report.md");
  const cost = { Nia: 1200, Priya: 1800, "Paid ads": 1500 };
  assert.deepEqual(budget.slice(0, 3).map((r) => Number(r.actual)), Object.values(cost));
  for (const [who, key] of [["Nia", "from_nia"], ["Priya", "from_priya"], ["Paid ads", "from_ads"]]) {
    assert.ok(report.includes(`| ${who} | $${cost[who].toLocaleString("en-US")} | ${totals[key]} | $${(cost[who] / totals[key]).toFixed(2)} |`), who);
  }
  const columns = report.split("\n").filter((l) => /^\| .* \| (\d+|can't see it) \| \d+ \|$/.test(l)).map((l) => l.split("|").slice(2, 4).map((s) => Number(s) || 0));
  assert.deepEqual(columns.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]), [150, 150]);
  for (const words of ["$3,660 behind", "72 to 78", "-61%"]) assert.ok(report.includes(words), words);
  for (const words of ["200 extra seats", "168", "62 extra seats, worth $1,860", "$4,140"]) assert.ok(read("loop-example/02-strategy.md").includes(words), words);
});

test("budget mistakes are found", () => {
  finds(changed("03-budget.csv", "2,600,1200,1200", "2,600,1100,1200"), "2 x 600 is 1200");
  finds(changed("03-budget.csv", "TOTAL,,,,,6000,6000", "TOTAL,,,,,6100,6000"), "adds up to 6000");
  finds(changed("03-budget.csv", "1,1500,1500,1500", "1,2500,2500,1500"), "1000 over the budget");
  finds(changed("03-budget.csv", "2,600,1200,1200", ",600,1200,1200"), "both the quantity");
  finds(changed("03-budget.csv", "Contingency", "Extras"), "held back for surprises");
});

test("creator mistakes are found", () => {
  finds(changed("04-creators.csv", "4.85", "4.95"), "should be 4.85");
  finds(changed("04-creators.csv", "WEIGHT,,,40", "WEIGHT,,,50"), "add up to 110");
  finds(changed("04-creators.csv", "Home tool projects,1", "Home tool projects,9"), "outside 1 to 5");
});

test("result mistakes are found", () => {
  finds(changed("11-weekly-results.csv", "32,33,8", "32,33,9"), "sources add up to 34");
  finds(changed("11-weekly-results.csv", "32,33,8", "32,43,8"), "won't fit");
  finds(changed("11-weekly-results.csv", "24,29,7", "24,about 29,7"), "isn't a number");
});

test("a campaign that can never pay back says so", () => {
  const r = changed("00-numbers.csv", "weekly_cost_after,100", "weekly_cost_after,900");
  assert.equal(r.m.weeksAfter, null);
  finds(changed("00-numbers.csv", "left_per_seat,30", "left_per_seat,0"), "nothing is left");
  finds(changed("00-numbers.csv", "goal,32", "goal,50"), "more than the seats");
});

test("blank sheets ask for numbers and nothing else", () => {
  const { problems } = checkCampaign(loadCampaign(at("blank")));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /fill in budget, weeks/);
});

test("every page exists blank and filled, and the filled ones have no blanks left", () => {
  assert.deepEqual(fs.readdirSync(at("blank")).sort(), fs.readdirSync(at("loop-example")).sort());
  for (const f of fs.readdirSync(at("loop-example"))) assert.ok(!/\[[A-Z][A-Z' ,]{2,}\]/.test(read("loop-example", f)), f);
});

test("the command line", () => {
  const run = (...a) => spawnSync(process.execPath, [at("check-sheets.mjs"), ...a], { cwd: root, encoding: "utf8" });
  assert.equal(run("loop-example").status, 0);
  assert.equal(run("blank").status, 1);
  assert.equal(run().status, 2);
  assert.match(run("nowhere").stderr, /I can't find/);
});
