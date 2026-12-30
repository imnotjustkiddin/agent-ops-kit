// Calls a model with a cost ceiling, a limited number of attempts and saved results.
import { InputError } from "./files.mjs";
import { ModelError } from "./models/errors.mjs";

export async function openModel(suite, provider, override) {
  if (!Object.hasOwn(suite.providers, provider)) throw new InputError(`There is no provider called "${provider}". Choose one of: off, ${Object.keys(suite.providers).join(", ")}.`);
  const p = suite.providers[provider], L = suite.limits;
  for (const k of ["usd_per_million_input", "usd_per_million_output"]) if (!(Number.isFinite(p[k]) && p[k] >= 0)) throw new InputError(`suite.json: ${provider}.${k} must be a number.`);
  const model = override || (await import(`./models/${provider}.mjs`)).default(p, process.env);
  const price = (i, o) => (i * p.usd_per_million_input + o * p.usd_per_million_output) / 1e6;
  const total = { calls: 0, spent_usd: 0, stopped: null };
  return {
    total, name: `${provider}:${process.env.OPENAI_MODEL && provider === "openai-compatible" ? process.env.OPENAI_MODEL : p.model}`,
    // Returns the text, or null when there is no answer. A missing answer is never treated as a good one.
    async ask(input, maxOutputTokens, accept) {
      for (let attempt = 0; attempt < L.attempts && !total.stopped; attempt++) {
        // Set aside the most this call could cost. One token for every two bytes is a high guess.
        const most = price(Math.ceil(Buffer.byteLength(input.system + input.user) / 2) + 200, maxOutputTokens);
        if (total.spent_usd + most > L.cost_ceiling_usd + 1e-12) { total.stopped = `The next call could cost up to $${most.toFixed(4)}. $${total.spent_usd.toFixed(4)} of $${L.cost_ceiling_usd.toFixed(2)} is spent`; return null; }
        total.calls++;
        const charge = u => { total.spent_usd += u && Number.isFinite(u.input_tokens) && Number.isFinite(u.output_tokens) ? price(u.input_tokens, u.output_tokens) : most; };
        try {
          const r = await model.call({ ...input, maxOutputTokens, seconds: L.seconds_per_call });
          charge(r.usage);
          const value = accept(r.text);
          if (value !== undefined) return value;
        } catch (e) {
          if (!(e instanceof ModelError)) throw e;
          if (e.billed) charge(e.usage);
          if (!e.retry) { if (!e.usage) total.stopped = e.message; return null; } // A bad key or address will fail every time.
          if (attempt + 1 < L.attempts) await new Promise(r => setTimeout(r, Math.min(60, Math.max(e.wait, 2 ** attempt)) * 1000));
        }
      }
      return null;
    },
  };
}
