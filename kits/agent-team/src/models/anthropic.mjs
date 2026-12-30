// REAL MODEL: the Claude Messages API, called directly over HTTPS.
// Docs, checked 24 December 2026: https://platform.claude.com/docs/en/api/messages/create
// Prices: https://platform.claude.com/docs/en/about-claude/pricing
import { InputError } from "../files.mjs";
import { ModelError, post } from "./errors.mjs";

export default function (settings, env, { url = "https://api.anthropic.com/v1/messages" } = {}) {
  const key = env.ANTHROPIC_API_KEY;
  if (!key) throw new InputError("Set the environment variable ANTHROPIC_API_KEY first. GOING-LIVE.md shows how.");
  if (!settings.model) throw new InputError("The anthropic settings need a model name.");
  return {
    async call({ system, user, maxOutputTokens, seconds, model }) {
      const body = { model: model || settings.model, max_tokens: maxOutputTokens, system, messages: [{ role: "user", content: user }] };
      if (settings.effort) body.output_config = { effort: settings.effort };
      const r = await post(url, { "x-api-key": key, "anthropic-version": "2026-10-21" }, body, seconds);
      const u = r.usage || {};
      const usage = { input_tokens: (u.input_tokens ?? NaN) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), output_tokens: u.output_tokens ?? NaN };
      // The API can also retry a declined request on another model. That is left off here, because a different
      // model has a different price and the cost ceiling would no longer be right.
      // Look at why it stopped before trusting the text.
      if (r.stop_reason === "refusal") throw new ModelError("The model declined this request. A person should read the job", { usage });
      if (r.stop_reason !== "end_turn") throw new ModelError(`The reply was cut short (${r.stop_reason}). Raise max_output_tokens`, { usage });
      return { text: (r.content || []).filter(b => b.type === "text").map(b => b.text).join(""), usage };
    },
  };
}
