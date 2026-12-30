// === CONNECT A REAL SOURCE OF POSTS HERE ===
//
// WHAT GOES HERE
// Use a platform's official API, or an export of your own account that the platform gives you.
// The kit does not collect pages from websites, and it never signs in to anything for you.
// It reads these fields from each row:
//   shortCode, url, ownerUsername, caption, timestamp, videoPlayCount, videoDuration
// Add readAt yourself, the day you read the views, if you only read each post once.
// One official route: the YouTube Data API gives you views and comments for free
// within a daily limit: https://developers.google.com/youtube/v3/determine_quota_cost
//
// WHAT TO RETURN
//   plan(now)      -> { results }            how many rows this pull would ask for. The cost check runs on it first.
//   pull(now)      -> { from, posts, asked } posts in the shape above, and the accounts you asked for
//   views()        -> { shortCode: { "48": n, "168": n, "720": n } }   views when the post was 2, 7 and 30 days old
//                                            With none saved, posts that carry readAt are compared after a week.
//   media(code)    -> { seconds, words: [[word, start, end]], cuts: [time] } or null if you can't get it.
//                                            Or notes only: { seconds, words_per_second, cuts, first_spoken }
//   reading(code)  -> { pattern, what_it_does, read_from } or null
//   saved(now)     -> optional. Posts you'd taken notes on before: { id, account, url, seconds, times, pattern, what_it_does }
//
// THINGS THAT WILL BITE YOU
// 1. views() is a store you build. One pull tells you the views today. To compare posts at the same age you have to
//    pull each new post again at 2, 7 and 30 days and write the number down. Start that on day one.
// 2. If a service charges per row, set a cap on its side too, as well as the month_limit in engine.json.
// 3. Never ask for the same post twice. Keep a cache by shortCode. Refresh only posts under 7 days old.
// 4. A video link from a service may be temporary. Take apart only as many as you can that day.
// 5. Measure with code. For seconds: ffprobe. For cuts: ffmpeg's scene filter, then check it against a few by eye,
//    because it misses soft cuts. For words: any speech-to-text tool that gives a time for each word.
//    Let a person or a model write the reading. Never let it write the numbers.
// 6. Keep the videos only as long as you need them to take notes, then delete them.
//
// BEFORE YOU START
// Read the platform's terms and the law where you live. Never collect anything from a private account.
// This is a decision for a person.
import { InputError } from "../../src/files.mjs";
const no = () => { throw new InputError("adapters/posts/connect-here.mjs hasn't been written yet."); };
export default () => ({ plan: no, pull: no, views: no, media: no, reading: no });
