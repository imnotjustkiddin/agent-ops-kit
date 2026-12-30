// REAL MODEL: any service that speaks the chat completions format, on your computer or online.
// Ollama on your own computer: base_url http://localhost:11434/v1 and no key.
// Formats differ a little between services. If yours rejects max_tokens, set token_limit_field to "max_completion_tokens".
import { InputError } from "../files.mjs";
import { ModelError, post } from "./errors.mjs";

export default function (settings, env) {
  const base = String(env.OPENAI_BASE_URL || settings.base_url || "").replace(/\/+$/, "");
  const key = env.OPENAI_API_KEY || "", model = env.OPENAI_MODEL || settings.model;
  let url;
  try { url = new URL(`${base}/chat/completions`); } catch { throw new InputError(`"${base}" is not a web address. Set base_url in the openai-compatible settings.`); }
  if (!model) throw new InputError("Name the model: set OPENAI_MODEL, or model in the openai-compatible settings.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local && url.protocol !== "https:") throw new InputError("An online service must use https. Without it, others on the network could read your key and text.");
  if (!local && !(settings.usd_per_million_input > 0 && settings.usd_per_million_output > 0)) throw new InputError("This service is online, so it probably costs money. Put its real prices in the openai-compatible settings, or the cost ceiling can't work.");
  const field = settings.token_limit_field || "max_tokens";
  if (!["max_tokens", "max_completion_tokens"].includes(field)) throw new InputError('token_limit_field must be "max_tokens" or "max_completion_tokens".');
  // Many local models think first unless told not to, and that can take minutes on an ordinary computer.
  const effort = settings.reasoning_effort ? { reasoning_effort: settings.reasoning_effort } : {};
  return {
    async call({ system, user, maxOutputTokens, seconds, model: own }) {
      const r = await post(url.href, key ? { authorization: `Bearer ${key}` } : {}, { model: own || model, [field]: maxOutputTokens, ...effort, messages: [{ role: "system", content: system }, { role: "user", content: user }] }, seconds);
      const usage = { input_tokens: r.usage?.prompt_tokens ?? NaN, output_tokens: r.usage?.completion_tokens ?? NaN }, c = r.choices?.[0];
      if (c?.finish_reason === "length") throw new ModelError("The reply was cut short. Raise max_output_tokens", { usage });
      if (c?.message?.refusal || c?.finish_reason === "content_filter") throw new ModelError("The model declined this request. A person should read the job", { usage });
      if (typeof c?.message?.content !== "string") throw new ModelError("The service sent no text", { usage, retry: true });
      return { text: c.message.content, usage };
    },
  };
}
