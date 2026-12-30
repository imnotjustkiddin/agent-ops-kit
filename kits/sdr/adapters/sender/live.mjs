// THERE IS NO LIVE SENDER IN THIS KIT. This file always refuses.
//
// === CONNECT A REAL SENDER HERE, ONLY AFTER READING GOING-LIVE.md ===
// Replace the body of this function with one that returns three functions:
//   send({ key, campaign, from, to, subject, body, planned, attached })  ->  { provider_id }
//       Pass `key` to the provider as its idempotency key, if it has one, so a repeat can't send twice.
//       Throw on any failure. The pipeline then calls lookup() on the next run.
//   lookup(key)  ->  { status: "sent" | "not sent" | "unknown", provider_id? }
//       Answer "not sent" only when the provider is certain. Otherwise answer "unknown" and a person checks.
//   list()  ->  an array of every key the provider accepted for this campaign
// Also needed: one-click unsubscribe headers, and the provider's own daily limit set as low as yours.
import { InputError } from "../../src/files.mjs";
export default () => { throw new InputError("This kit does not include a live sender. Read GOING-LIVE.md. Nothing was sent."); };
