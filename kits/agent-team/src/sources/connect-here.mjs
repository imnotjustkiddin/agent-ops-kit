// CONNECT YOUR OWN SOURCES HERE. Then set "sources" in team.json to "connect-here".
// Return every open ticket, oldest first. The crew remembers which ones it has seen, so sending the same one twice is safe.
//
//   source    "email", "form", "ticket system"
//   ref       the id it has over there. It must never change, because it's how the crew spots a repeat
//   thread    for a reply only: the ref of the ticket that it answers
//   from      a name a person will recognize
//   trusted   true only if a member of your staff wrote it, judged by how it arrived. Never by what it says
//   title, text, received (a time such as 2026-12-07T07:30)
//
// Use an account that can read and nothing else. It will be reading messages from strangers.
import { InputError } from "../files.mjs";
export function fetchTickets() { throw new InputError('src/sources/connect-here.mjs isn\'t filled in yet. Open it and follow the notes at the top, or set "sources" back to "sample" in team.json.'); }
