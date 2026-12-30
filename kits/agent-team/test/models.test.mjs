// Tests the real adapters against a small fake server on this computer. No key, no internet, no cost.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import anthropic from "../src/models/anthropic.mjs";
import openai from "../src/models/openai-compatible.mjs";

async function fake(t, status, reply, headers = {}) {
  const seen = [];
  const s = http.createServer((q, r) => { let b = ""; q.on("data", d => b += d); q.on("end", () => { seen.push({ url: q.url, headers: q.headers, body: JSON.parse(b) }); if (reply === "hang") return; r.writeHead(status, { "content-type": "application/json", ...headers }); r.end(typeof reply === "string" ? reply : JSON.stringify(reply)); }); });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  t.after(() => { s.closeAllConnections(); s.close(); });
  return { seen, url: `http://127.0.0.1:${s.address().port}` };
}
const ask = { system: "Be brief", user: "Hello", maxOutputTokens: 50, seconds: 5 };
const claude = (f, env = { ANTHROPIC_API_KEY: "test-key" }) => anthropic({ model: "m1", effort: "medium" }, env, { url: f.url + "/v1/messages" });

test("Claude adapter: request, text and token count", async t => {
  const f = await fake(t, 200, { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Hi" }], usage: { input_tokens: 10, output_tokens: 3, cache_read_input_tokens: 5 } });
  assert.deepEqual(await claude(f).call(ask), { text: "Hi", usage: { input_tokens: 15, output_tokens: 3 } });
  const { headers, body } = f.seen[0];
  assert.equal(headers["x-api-key"], "test-key"); assert.equal(headers["anthropic-version"], "2026-10-21");
  assert.deepEqual(body, { model: "m1", max_tokens: 50, system: "Be brief", messages: [{ role: "user", content: "Hello" }], output_config: { effort: "medium" } });
});

test("Claude adapter: a refusal or a cut-off reply is never used as an answer", async t => {
  for (const [stop_reason, want] of [["refusal", /declined/], ["max_tokens", /cut short/], ["something_new", /cut short/]]) {
    const f = await fake(t, 200, { stop_reason, content: [{ type: "text", text: "Half an ans" }], usage: { input_tokens: 1, output_tokens: 1 } });
    await assert.rejects(claude(f).call(ask), e => want.test(e.message) && !e.retry && e.usage.output_tokens === 1);
  }
});

test("busy services are worth trying again, a bad key is not", async t => {
  for (const [status, retry] of [[429, true], [529, true], [500, true], [401, false], [400, false], [404, false]]) {
    const f = await fake(t, status, { error: { message: "no" } }, status === 429 ? { "retry-after": "7" } : {});
    await assert.rejects(claude(f).call(ask), e => { assert.equal(e.retry, retry, String(status)); if (status === 429) assert.equal(e.wait, 7); assert.ok(!e.message.includes("test-key")); return true; });
  }
});

test("a slow service times out, and the call is treated as paid for", async t => {
  const f = await fake(t, 200, "hang");
  await assert.rejects(claude(f).call({ ...ask, seconds: 1 }), e => /No answer after 1/.test(e.message) && e.retry && e.billed);
});

test("local adapter: request, no key needed, token count", async t => {
  const f = await fake(t, 200, { choices: [{ finish_reason: "stop", message: { content: "Hi" } }], usage: { prompt_tokens: 9, completion_tokens: 2 } });
  const m = openai({ base_url: f.url + "/v1/", model: "small" }, {});
  assert.deepEqual(await m.call(ask), { text: "Hi", usage: { input_tokens: 9, output_tokens: 2 } });
  assert.equal(f.seen[0].url, "/v1/chat/completions"); assert.equal(f.seen[0].headers.authorization, undefined);
  assert.equal(f.seen[0].body.max_tokens, 50); assert.ok(!("reasoning_effort" in f.seen[0].body));
  await openai({ base_url: f.url + "/v1", model: "small", reasoning_effort: "none" }, {}).call(ask);
  assert.equal(f.seen[1].body.reasoning_effort, "none");
});

test("local adapter: settings that would leak a key or break the ceiling are refused", () => {
  const paid = { usd_per_million_input: 1, usd_per_million_output: 1 };
  assert.throws(() => openai({ base_url: "http://api.service.test/v1", model: "m", ...paid }, { OPENAI_API_KEY: "k" }), /must use https/);
  assert.throws(() => openai({ base_url: "https://api.service.test/v1", model: "m", usd_per_million_input: 0, usd_per_million_output: 0 }, {}), /real prices/);
  assert.throws(() => openai({ base_url: "http://localhost:11434/v1", model: "" }, {}), /Name the model/);
  assert.throws(() => anthropic({ model: "m" }, {}), /ANTHROPIC_API_KEY/);
});

test("nothing is listening: a clear message, no charge", async () => {
  await assert.rejects(openai({ base_url: "http://127.0.0.1:9/v1", model: "m" }, {}).call(ask), e => /Can't reach|connection failed/.test(e.message));
});
