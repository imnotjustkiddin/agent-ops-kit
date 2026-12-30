// === CONNECT A REAL SET OF POSTS HERE ===
// 1. Replace the throw below. 2. In config/adapters.json set "posts": "connect-here". 3. Run: node --test
// Must return: list() -> [{ url, authorName, postedAtISO, type, text, documentPages, numLikes, numComments, numShares }]
//
// READ THIS FIRST. LinkedIn's rules forbid scraping, with or without a login, and it restricts accounts that do it.
//   https://www.linkedin.com/help/linkedin/answer/a1341387
// The safe way: a person reads 40 public posts and types the numbers into a file with these fields. It takes about an hour.
// Never keep more about a person than these fields.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async list() { throw new InputError("adapters/posts/connect-here.mjs has not been written yet."); } });
