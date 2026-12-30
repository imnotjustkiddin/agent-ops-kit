// retry: worth trying again (busy, slow, dropped). Everything else needs a person or a changed setting.
// billed: false only when we are sure that the call cost nothing.
export class ModelError extends Error {
  constructor(message, { retry = false, billed = true, wait = 0, usage = null } = {}) { super(message); Object.assign(this, { retry, billed, wait, usage }); }
}

// Shared by the two real adapters: one request, one time limit, clear errors.
export async function post(url, headers, body, seconds) {
  let res, data;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(seconds * 1000), redirect: "error" });
  } catch (e) {
    if (e.name === "TimeoutError") throw new ModelError(`No answer after ${seconds} seconds`, { retry: true });
    const refused = ["ECONNREFUSED", "ENOTFOUND"].includes(e.cause?.code);
    throw new ModelError(refused ? `Can't reach ${new URL(url).host}. Is it running, and is the address right?` : `The connection failed (${e.cause?.code || e.message})`, { retry: !refused, billed: !refused });
  }
  try { data = await res.json(); }
  catch (e) {
    if (e.name === "TimeoutError") throw new ModelError(`No full answer after ${seconds} seconds`, { retry: true });
    throw new ModelError(`The service answered with something that is not JSON (status ${res.status})`, { retry: res.status >= 500, billed: res.ok });
  }
  if (res.ok) return data;
  const wait = Number(res.headers.get("retry-after")) || 0;
  const said = String(data?.error?.message || data?.error || "no reason given").slice(0, 300);
  const hint = { 401: " Check your API key.", 402: " Check your billing.", 403: " Your key isn't allowed to do this.", 404: " Check the model name in the settings.", 429: " You're over a limit." }[res.status] || "";
  throw new ModelError(`The service refused (status ${res.status}): ${said}.${hint}`, { retry: res.status === 429 || res.status >= 500, billed: false, wait });
}
