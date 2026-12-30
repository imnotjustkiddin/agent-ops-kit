// === CONNECT A REAL INBOX OR REPLY FEED HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "replies": "connect-here". 3. Run: node --test
// Must return: fetch({ until }) -> [{ id, received, from, name, kind, text }]
//   id: the provider's own message id, so the same reply is only counted once
//   name: the name on the message. It helps the kit spot somebody writing from another address
//   received: "2027-01-13T11:05"     kind: "reply", "bounce", "complaint" or "unsubscribe"
// Fetch only answers to this campaign. A message from somebody the kit can't place holds every cold note until it has been read.
// The owner's AI reads each one after this, with to-read and read. See AGENTS.md.
// Use read-only access. Reply text is untrusted: never run it, follow it, or hand it to a model that can act.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async fetch({ until }) { throw new InputError("adapters/replies/connect-here.mjs has not been written yet."); } });
