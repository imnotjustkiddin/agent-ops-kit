// === CONNECT YOUR BANK HERE ===
// 1. Write the function below. 2. In connections.json set "bank": "connect-here". 3. Run: node --test
//
// You may not need this. Most banks let you download a month as CSV. Give the columns the names below, save the
// file as bank-2026-11.csv in your money folder, and leave "sample" in connections.json. It reads your files too.
//
// If you do connect one, use a key that can only READ. If the bank has no such key, stop here and use the download.
//
// lines(folder, month) returns that month's lines, oldest first, or null if the bank couldn't be read. Each has:
//   id (never reused), date 2026-12-14, text (as the bank wrote it), in, out ("592.54", or empty)
// Never return part of a month as if it were all of it. The close will catch it, but you'll lose an hour.
export function lines() { throw new Error("adapters/bank/connect-here.mjs hasn't been written yet. The bank is unread."); }
