// === CONNECT A REAL CRM HERE ===
// 1. Replace the throws below. 2. In config/adapters.json set "crm": "connect-here". 3. Run: node --test
//   find(email) -> { email, owner, status, campaign, ... } or null.  Only a status listed in campaign.json under crm_states_we_may_write_to gets a cold note.
//   company(domain, name) -> every record at that company, whoever owns it. One customer or one "do not contact" there stops the note
//   all() -> every record this campaign touched, each with activities: [{ key }]
//   upsert(record) -> create, or fill empty fields. Never replace what a person typed.
//   addActivity(email, { key, type, at, detail, task }) -> add once per key. The same key again must do nothing.
// Start with a test account, never your real CRM.
import { InputError } from "../../src/files.mjs";
const no = async () => { throw new InputError("adapters/crm/connect-here.mjs has not been written yet."); };
export default ctx => ({ find: no, company: no, all: no, upsert: no, addActivity: no });
