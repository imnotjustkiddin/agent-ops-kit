// === CONNECT A REAL CONTACT SOURCE HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "contacts": "connect-here". 3. Run: node --test
// Must return: list() -> [{ id, account_id, first_name, last_name, title, country }]
// account_id must match an id from the account source. country is a two-letter code, or "" when unknown.
// Check that the source's terms allow this use. Most professional networks forbid automated collection.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async list() { throw new InputError("adapters/contacts/connect-here.mjs has not been written yet."); } });
