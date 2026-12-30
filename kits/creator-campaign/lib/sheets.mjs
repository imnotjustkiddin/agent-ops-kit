// Works out every sum in the campaign sheets again, so a typing mistake can't hide. No packages.
import fs from "node:fs";
import path from "node:path";

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header = [], ...data] = rows;
  const names = header.map((h) => h.trim());
  return {
    header: names,
    rows: data.map((r, i) => ({ row: i + 2, ...Object.fromEntries(names.map((h, j) => [h, (r[j] ?? "").trim()])) })).filter((_, i) => data[i].some((c) => c.trim())),
  };
}

const FILES = { numbers: "00-numbers.csv", budget: "03-budget.csv", creators: "04-creators.csv", results: "11-weekly-results.csv" };
const round = (n, places = 2) => Number(`${Math.round(`${n}e${places}`)}e-${places}`);
const cents = (n) => Math.round(n * 100);

export function loadCampaign(folder) {
  const out = {};
  for (const [name, file] of Object.entries(FILES)) {
    const full = path.join(folder, file);
    if (!fs.existsSync(full)) throw new Error(`I can't find ${full}. Copy the whole blank folder, so that every sheet is there.`);
    out[name] = parseCsv(fs.readFileSync(full, "utf8"));
  }
  return out;
}

/** The answer to "will it pay?", in one line, before anything else is planned. */
export function verdict({ n, m }) {
  if (!m.breakEven) return null;
  return m.mostInCampaign < m.breakEven ? `NO. It can't earn its money back while it runs. It needs ${m.breakEven} extra sales, and there's room for ${m.mostInCampaign}.` : `MAYBE. It needs ${m.breakEven} extra sales, and there's room for ${m.mostInCampaign} while it runs.${m.plannedExtra != null ? ` Your own targets add ${m.plannedExtra}${m.plannedExtra < m.breakEven ? ", which isn't enough" : ""}.` : ""}`;
}

export function checkCampaign(c) {
  const problems = [];
  const wrong = (file, row, text) => problems.push(`${FILES[file]}, row ${row}: ${text}`);
  // Empty cells and spreadsheet formulas come back as null. Anything else has to be a number.
  const number = (file, r, column) => {
    const s = (r[column] ?? "").replace(/[$,\s]/g, "");
    if (!s || s.startsWith("=")) return null;
    if (!/^-?\d+(\.\d+)?$/.test(s)) { wrong(file, r.row, `"${r[column]}" in the ${column} column isn't a number.`); return null; }
    return Number(s);
  };

  const n = {};
  for (const r of c.numbers.rows) n[r.name] = number("numbers", r, "value");
  const missing = ["budget", "weeks", "seats", "now", "goal", "price", "left_per_seat"].filter((k) => n[k] == null);
  if (missing.length) problems.push(`${FILES.numbers}: fill in ${missing.join(", ")}.`);
  const after = n.weekly_cost_after ?? 0;
  if (n.goal != null && n.seats != null && n.goal > n.seats) problems.push(`${FILES.numbers}: the goal (${n.goal}) is more than the seats you have (${n.seats}).`);
  if (n.price != null && n.left_per_seat > n.price) problems.push(`${FILES.numbers}: you can't have more left over (${n.left_per_seat}) than the price (${n.price}).`);
  if (n.left_per_seat != null && n.left_per_seat <= 0) problems.push(`${FILES.numbers}: nothing is left per seat, so no number of customers can pay the campaign back.`);

  // Budget, added up in cents
  let planned = 0, actual = 0, anyActual = false;
  const groups = {};
  for (const r of c.budget.rows) {
    if (r.id === "TOTAL") continue;
    const q = number("budget", r, "quantity"), u = number("budget", r, "unit_cost"), said = number("budget", r, "planned"), spent = number("budget", r, "actual");
    if (spent != null) { actual += cents(spent); anyActual = true; }
    if ((q == null) !== (u == null)) wrong("budget", r.row, "fill in both the quantity and the unit cost.");
    if (q == null || u == null) continue;
    const real = cents(q * u);
    if (said != null && cents(said) !== real) wrong("budget", r.row, `${q} x ${u} is ${real / 100}, but the sheet says ${said}.`);
    planned += real;
    groups[r.group] = (groups[r.group] || 0) + real / 100;
  }
  planned /= 100; actual /= 100;
  const total = c.budget.rows.find((r) => r.id === "TOTAL");
  if (total && planned) {
    const said = number("budget", total, "planned"), saidActual = number("budget", total, "actual");
    if (said != null && said !== planned) wrong("budget", total.row, `the planned column adds up to ${planned}, but the total says ${said}.`);
    if (anyActual && saidActual != null && saidActual !== actual) wrong("budget", total.row, `the actual column adds up to ${actual}, but the total says ${saidActual}.`);
  }
  if (n.budget != null && planned > n.budget) problems.push(`${FILES.budget}: the plan is ${planned}, which is ${round(planned - n.budget)} over the budget.`);
  if (planned && !groups.Contingency) problems.push(`${FILES.budget}: nothing is held back for surprises. Fill in the Contingency line.`);

  // Creators: the four columns after "lane" are scored 1 to 5 and weighted
  const criteria = c.creators.header.slice(3, 7);
  const weightRow = c.creators.rows.find((r) => r.creator === "WEIGHT");
  const ranking = [];
  if (!weightRow) problems.push(`${FILES.creators}: the WEIGHT row is missing.`);
  else {
    const weights = criteria.map((k) => number("creators", weightRow, k) ?? 0);
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum !== 100) wrong("creators", weightRow.row, `the weights add up to ${sum}. They need to add up to 100.`);
    for (const r of c.creators.rows) {
      if (r === weightRow || !r.creator) continue;
      const scores = criteria.map((k) => number("creators", r, k));
      if (scores.some((s) => s == null)) { wrong("creators", r.row, `${r.creator} is missing a score.`); continue; }
      if (scores.some((s) => s < 1 || s > 5)) wrong("creators", r.row, `${r.creator} has a score outside 1 to 5.`);
      const real = round(scores.reduce((t, s, i) => t + s * weights[i], 0) / 100);
      const said = number("creators", r, "score");
      if (said != null && Math.abs(said - real) > 0.005) wrong("creators", r.row, `${r.creator}'s score should be ${real}, but the sheet says ${said}.`);
      if (!r.reason) wrong("creators", r.row, `${r.creator} has no reason written down.`);
      ranking.push({ creator: r.creator, score: real, decision: r.decision });
    }
    ranking.sort((a, b) => b.score - a.score);
  }

  // Weekly results: every column that starts with "from_", plus no_code, has to add up to check_ins
  const sources = c.results.header.filter((h) => h.startsWith("from_") || h === "no_code");
  const totals = Object.fromEntries(["target", "check_ins", ...sources].map((k) => [k, 0]));
  let weeks = 0, planWeeks = 0, last = null;
  for (const r of c.results.rows) {
    if (r.week === "TOTAL") continue;
    const target = number("results", r, "target"), got = number("results", r, "check_ins");
    if (target != null) { totals.target += target; planWeeks++; if (n.seats != null && target > n.seats) wrong("results", r.row, `the target (${target}) is more than the ${n.seats} seats.`); }
    if (got == null) continue;
    if (n.seats != null && got > n.seats) wrong("results", r.row, `${got} check-ins won't fit in ${n.seats} seats.`);
    const parts = sources.map((k) => number("results", r, k) ?? 0);
    const sum = parts.reduce((a, b) => a + b, 0);
    if (sum !== got) wrong("results", r.row, `the sources add up to ${sum}, but check_ins says ${got}.`);
    totals.check_ins += got;
    sources.forEach((k, i) => { totals[k] += parts[i]; });
    weeks++; last = got;
  }
  const totalRow = c.results.rows.find((r) => r.week === "TOTAL");
  if (totalRow) for (const k of Object.keys(totals)) {
    if (k === "target" ? !planWeeks : !weeks) continue;
    const said = number("results", totalRow, k);
    if (said != null && said !== totals[k]) wrong("results", totalRow.row, `${k} adds up to ${totals[k]}, but the total says ${said}.`);
  }

  const m = {};
  const weeksToPay = (behind, level) => {
    const weekly = (level - n.now) * n.left_per_seat - after;
    return behind <= 0 ? 0 : weekly > 0 ? Math.ceil(behind / weekly) : null;
  };
  if (!missing.length && n.left_per_seat > 0) {
    m.breakEven = Math.ceil(n.budget / n.left_per_seat);
    m.mostInCampaign = (n.seats - n.now) * n.weeks;
    m.mostMoney = m.mostInCampaign * n.left_per_seat;
    if (planWeeks === n.weeks) {
      m.plannedExtra = totals.target - n.now * n.weeks;
      m.plannedMoney = m.plannedExtra * n.left_per_seat;
      m.plannedWeeksAfter = weeksToPay(n.budget - m.plannedMoney, n.goal);
      // The same campaign with three endings. Only what happens afterward changes, so it's fair to compare them.
      const ends = (level) => weeksToPay(n.budget - m.plannedMoney, level);
      m.poor = ends(n.now + (n.goal - n.now) / 2); m.likely = m.plannedWeeksAfter; m.good = ends(n.seats);
    }
    if (weeks) {
      m.extra = totals.check_ins - n.now * weeks;
      m.money = m.extra * n.left_per_seat;
      if (anyActual && actual > 0) {
        m.net = round(m.money - actual);
        m.returnOnSpend = round((m.net / actual) * 100, 1);
        m.costPerExtra = m.extra > 0 ? round(actual / m.extra) : null;
        m.weeksAfter = weeksToPay(-m.net, last);
      }
    }
  }
  return { problems, n, after, planned, actual, anyActual, groups, ranking, totals, weeks, m };
}
