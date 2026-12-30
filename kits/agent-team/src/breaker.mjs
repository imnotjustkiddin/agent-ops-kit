// The circuit breaker. A schedule knows when to start a job. It doesn't know that the job failed last time for a
// reason that won't fix itself. After two tickets with the same cause, or one ticket that failed three times, the crew
// stops trying until a person has dealt with it or some hours have passed. Then one piece of work goes first, alone.
// If two of those fail as well, nothing more is tried until a person answers.
export const BREAKER = { opens_after: 2, or_tries: 3, trial_after_hours: 6, trials: 2 };
const hours = (a, b) => (Date.parse(b) - Date.parse(a)) / 36e5;

/** One entry for each place and cause, such as "noticeboard:login". */
export function fail(b = { fails: [], open_since: null, trial: null }, { ticket, at }) {
  const fails = [...b.fails.filter(f => f.ticket !== ticket), { ticket, at }], tries = b.fixed ? 1 : (b.tries || 0) + 1;
  return { ...b, fails, tries, trials: b.fixed ? 0 : (b.trials || 0) + (b.trial ? 1 : 0), open_since: b.trial ? at : b.open_since || (fails.length >= BREAKER.opens_after || tries >= BREAKER.or_tries ? at : null), trial: null, fixed: false };
}
export const gaveUp = b => Boolean(b?.open_since) && !b.fixed && (b.trials || 0) >= BREAKER.trials;
/** closed: go. trial: go, one only. open: don't even try. */
export function ask(b, now, ticket) {
  if (!b?.open_since) return "closed";
  if (b.trial) return b.trial === ticket ? "trial" : "open";
  return b.fixed || !gaveUp(b) && hours(b.open_since, now) >= BREAKER.trial_after_hours ? "trial" : "open";
}
export const startTrial = (b, ticket) => ({ ...b, trial: ticket });
export const fixed = b => ({ ...b, fixed: true, trial: null });
