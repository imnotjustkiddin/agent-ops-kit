// === CONNECT YOUR SENT MAIL HERE ===
// 1. Write the function below. 2. In connections.json set "sent": "connect-here". 3. Run: node --test
//
// sent(folder, id) returns the words that really went out for that draft, or null if it wasn't sent.
// Give it READ access to sent mail and nothing else. It never needs to send, and it never needs the inbox.
// Cut off the quoted reply underneath, or you'll teach the kit how your customers write.
// Match by the thread the draft was in. If two messages could be the one, return null. A wrong pair teaches a wrong rule.
export function sent() { throw new Error("adapters/sent/connect-here.mjs hasn't been written yet."); }
