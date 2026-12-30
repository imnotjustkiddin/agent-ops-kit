// === CONNECT A REAL ACCOUNT SOURCE HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "accounts": "connect-here". 3. Run: node --test
// Must return: list() -> [{ id, name, domain, city, country, employees, industry, signal, signal_source, signal_date }]
// Every value is text. Leave a value empty ("") when you don't know it. Never guess: an empty value is held for a person.
// Read keys from an environment variable. Never type one into this file.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async list() { throw new InputError("adapters/accounts/connect-here.mjs has not been written yet."); } });
