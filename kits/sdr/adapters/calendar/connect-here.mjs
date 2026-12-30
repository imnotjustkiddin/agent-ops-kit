// === CONNECT A REAL CALENDAR HERE ===
// 1. Replace the throws below. 2. In config/adapters.json set "calendar": "connect-here". 3. Run: node --test
//   list(rep) -> [{ start, end, key }]    every busy time for the next two weeks, in local time, such as "2027-01-21T14:00".
//     key is the one the kit gave when it made the event, or empty
//   create({ key, rep, start, end, title, guest }) -> { id }    The same key again must return the same event.
//   get(id) -> { id, start, guest } or null    A fresh read. The kit says "booked" only after this agrees.
// Invite only the guest. Never put notes about them in the event, because they can read it.
import { InputError } from "../../src/files.mjs";
const no = async () => { throw new InputError("adapters/calendar/connect-here.mjs has not been written yet."); };
export default ctx => ({ list: no, create: no, get: no });
