// === CONNECT THE LINKEDIN SIDE HERE (lemlist, your CRM's task list, or a shared sheet) ===
// 1. Replace the throws below. 2. In config/adapters.json set "network": "connect-here". 3. Run: node --test
//   task({ key, rep, kind: "visit" | "invite" | "message", to, profile, text, day }) -> { id }    The same key again must do nothing.
//   results({ until }) -> { C06: { accepted: "2027-01-14T16:20" } }
//
// READ THIS FIRST. LinkedIn doesn't allow outside software that automates activity on its site, and it restricts accounts.
//   https://www.linkedin.com/help/linkedin/answer/a1341387
// So start with task(): make a to-do for the rep, with the profile link and the text, and let them do it by hand.
// Sequence tools such as lemlist can create manual tasks as well as automatic LinkedIn steps. The automatic steps
// put the rep's own account at risk. If you choose them anyway, the rep whose account it is has to be the one who agrees.
import { InputError } from "../../src/files.mjs";
const no = async () => { throw new InputError("adapters/network/connect-here.mjs has not been written yet."); };
export default ctx => ({ task: no, results: no });
