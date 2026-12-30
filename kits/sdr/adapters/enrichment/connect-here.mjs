// === CONNECT A REAL ENRICHMENT PROVIDER HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "enrichment": "connect-here". 3. Run: node --test
// Must return: lookup(contact, account) -> { email, source, found_on } or null when nothing was found.
// Throw when the provider fails or runs out of credit. The pipeline tries twice, then holds that person.
// Most providers charge per lookup. Save each answer to a file so that a second run doesn't pay again.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async lookup(contact, account) { throw new InputError("adapters/enrichment/connect-here.mjs has not been written yet."); } });
