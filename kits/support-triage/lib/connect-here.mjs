// Where a real inbox and a real model plug in. Nothing here works until you write it, on purpose.
// Read GOING-LIVE.md first. Fill these in one at a time, and prove each one before the next.
const stop = (what, how) => { throw new Error(`${what} isn't connected. ${how} See GOING-LIVE.md.`); };

/**
 * Return every message in the shared inbox since a time, oldest first, in the shape of week/messages.csv:
 * { id, received: "2026-12-10 09:30", thread, name, from, order_id, subject, body }
 * Use a key that can read mail and save drafts. Not one that can send, and never one that can move money.
 */
export async function readMail(since) { return stop("Your inbox", "readMail needs to ask your help desk or mail service for messages."); }

/** Return what your people did: { at, who, item, what: "sent" | "skipped" | "unsafe" | "approve" | "reject", text, reason } */
export async function readDecisions(since) { return stop("Your sent mail", "readDecisions needs the replies that really went out, so edits can be compared."); }

/** Save a draft in the thread. There is no send function in this kit. */
export async function saveDraft(thread, text) { return stop("Saving drafts", "saveDraft needs your help desk's draft or internal note feature."); }

/** Ask a model for the middle of a reply. Hand it the sections and the question. Nothing else. */
export async function askWriter({ question, sections }) { return stop("A writing model", "askWriter needs to call a model. The check still reads whatever comes back."); }
