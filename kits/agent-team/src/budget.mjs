// The cost ceiling. Money is set aside before each call, using the most that call could cost.
// If the set-aside would cross a ceiling, the call is never made.
export class CeilingError extends Error { constructor(message, scope) { super(message); this.scope = scope; } }

const price = (p, input, output) => (input * p.usd_per_million_input + output * p.usd_per_million_output) / 1e6;

// One token for every two bytes is a high guess for English, which is usually nearer four. Guessing high is the safe side.
export const worstCase = (p, text, maxOut) => price(p, Math.ceil(Buffer.byteLength(text) / 2) + 200, maxOut);
export const actual = (p, usage) => price(p, usage.input_tokens, usage.output_tokens);

/** accounts: one for the ticket and one for the whole run. Both must have room, or neither is touched. */
export function reserve(accounts, amount) {
  for (const { state: s, max_calls, ceiling_usd, name } of accounts) {
    if (s.calls >= max_calls) throw new CeilingError(`The ${name} reached its limit of ${max_calls} calls`, name);
    if (s.spent_usd + amount > ceiling_usd + 1e-12)
      throw new CeilingError(`The next call could cost up to $${amount.toFixed(4)}. The ${name} has spent $${s.spent_usd.toFixed(4)} and its ceiling is $${ceiling_usd.toFixed(2)}`, name);
  }
  for (const { state: s } of accounts) { s.calls++; s.reserved_usd = amount; }
}

// usage is null when nobody knows what the call cost. Then the whole set-aside counts as spent.
export function settle(accounts, p, usage) {
  const known = usage && [usage.input_tokens, usage.output_tokens].every(n => Number.isFinite(n) && n >= 0); // A bill below zero is no bill.
  const cost = known ? actual(p, usage) : accounts[0].state.reserved_usd;
  for (const { state: s } of accounts) { s.spent_usd += cost; s.reserved_usd = 0; }
  return cost;
}
