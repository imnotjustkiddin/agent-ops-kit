// Did everything that should have run, run? This looks at dates, so it works when a job has died without a word.
// Start it from somewhere else than the jobs it watches. If they share a computer, they go quiet together.
import { daysBetween, addDays, monthName } from "./books.mjs";

export function alarms({ jobs, runs, today, closeBy, openMonth }) {
  const out = [];
  for (const { job, every_days } of jobs) {
    const name = job[0].toUpperCase() + job.slice(1);
    const mine = runs.filter((r) => r.job === job && r.at <= today).sort((a, b) => (a.at < b.at ? -1 : 1)), last = mine.at(-1), good = mine.filter((r) => r.state !== "failed" && r.state !== "not_run").at(-1), late = good ? daysBetween(good.at, today) - every_days : 0;
    if (!last) out.push({ job, why: `${name} has never run.` });
    else if (!good) out.push({ job, why: `${name} has run ${mine.length} ${mine.length === 1 ? "time" : "times"} and never finished.` });
    else if (late > 0) out.push({ job, why: `${name} last finished on ${good.at}. It was due again by ${addDays(good.at, every_days)}, so it's ${late} ${late === 1 ? "day" : "days"} late.` });
  }
  const [y, m] = openMonth.split("-").map(Number), end = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-${String(closeBy).padStart(2, "0")}`;
  if (today > end) out.push({ job: "month close", why: `${monthName(openMonth)} should have been closed by ${end}. It's still open.` });
  return out;
}
