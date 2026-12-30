// === CONNECT A REAL ADDRESS CHECKER HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "verification": "connect-here". 3. Run: node --test
// Must return: check(email) -> { status, checked_on }   checked_on looks like "2027-01-10"
// status must be "deliverable", "undeliverable" or "unknown". Turn "risky" and "catch-all" into "unknown".
// "Deliverable" means that the mailbox exists. It doesn't mean that the person agreed to hear from you.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async check(email) { throw new InputError("adapters/verification/connect-here.mjs has not been written yet."); } });
