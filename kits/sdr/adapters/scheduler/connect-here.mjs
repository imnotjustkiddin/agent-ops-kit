// === CONNECT A REAL POST SCHEDULER HERE (Buffer or similar) ===
// 1. Replace the throws below. 2. In config/adapters.json set "scheduler": "connect-here". 3. Run: node --test
//   queue({ key, rep, slot, file }) -> { id }     The same key again must do nothing.
//   status({ now }) -> [{ key, status: "live" | "queued" | "failed", at, url }]    url is the public link to the post
// Each rep signs in to the scheduler as themselves and connects their own page. Nobody shares a LinkedIn password.
// LinkedIn takes a carousel as a PDF. Open the file in output/posts, print it, choose "Save as PDF" and upload that.
// Report "live" only with a link you got back. The invites wait for it.
import { InputError } from "../../src/files.mjs";
const no = async () => { throw new InputError("adapters/scheduler/connect-here.mjs has not been written yet."); };
export default ctx => ({ queue: no, status: no });
