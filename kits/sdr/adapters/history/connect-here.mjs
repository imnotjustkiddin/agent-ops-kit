// === CONNECT YOUR OWN MAIL AND CALL NOTES HERE ===
// 1. Replace the throws below. 2. In config/adapters.json set "history": "connect-here". 3. Run: node --test
//   list(account) -> [{ id, thread, at, kind, who, text }]
//   read(entries) -> [{ id, thread, at, situation, decision, reason, outcome, worked, sources: [entry ids] }]
// A model is good at read(). Give it this order: copy the exact words, name the entry they came from, leave a field empty
// when nobody said it. The kit then looks for every line in its source and refuses any record it can't find.
// This is private mail. Decide who may see it, keep it on machines you control, and check what your provider does with it.
import { InputError } from "../../src/files.mjs";
const no = async () => { throw new InputError("adapters/history/connect-here.mjs has not been written yet."); };
export default ctx => ({ list: no, read: no });
