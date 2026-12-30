// === CONNECT A WRITING ASSISTANT HERE ===
// 1. Write the function below. 2. In connections.json set "drafter": "connect-here". 3. Run: node --test
//
// draft({ setting, facts, sign, page }) returns the text of one draft.
//   page   everything it must read first: the rule page for this setting, the voice bank and the claims list,
//          as one piece of text. Send all of it, every time. Don't keep your own copy, because it'll go stale.
//   facts  the only things it may say. If something's missing it should write [CHECK: what's missing].
// Return words only. The kit stamps the draft with the version of the page it came from, and checks it.
// Read the key from an environment variable. Your customers' names leave your computer, so ask first.
export async function draft() { throw new Error("adapters/drafter/connect-here.mjs hasn't been written yet."); }
