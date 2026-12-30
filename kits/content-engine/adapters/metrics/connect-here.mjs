// === CONNECT YOUR REAL NUMBERS HERE ===
// Must return:
//   read(post, hours) -> { reach, views, skip_rate, sends, saves, shares, comments, subs, replies, conversations, watched_pct }
//                        or null when the platform hasn't got it. Leave out what a platform doesn't give. Never put 0 for "don't know".
//   usual()    -> { lane: [views of your last 10 or more posts from before the engine] }
//   comments() -> [{ id, on, text }]   on is "<proof_id>/<lane>"
//   asks()     -> [{ id, at, from, text }]   questions from the phone, the form and the shop floor
//   enquiries() -> [{ id, at, heard, post }]   everybody who got in touch. "heard" is their own answer to "how did you hear about us?",
//                  empty if nobody asked. "post" is the post_id if they named one. null when no list is kept. Leave names and numbers out.
//   minutes()   -> { before_each, log: [{ at, batch, minutes }] }   the owner's own time, filming included. null when nobody keeps it.
//
// Most platforms only tell you the total so far. They won't tell you next month what a post had after 24 hours.
// So this has to run on time, at 24 hours, 7 days and 30 days. The kit marks a late read and keeps it out of the verdict.
// Read your own account through the official API or your scheduler. Instagram's skip rate is the share of plays where
// somebody left in the first 3 seconds. Meta added it to its API in December 2025:
// https://developers.facebook.com/blog/post/2025/12/03/instragram-api-updates/
// "conversations" on LinkedIn is a number a person types in by hand (don't automate that site): messages that turned into a real talk. That's fine.
import { InputError } from "../../src/files.mjs";
const no = () => { throw new InputError("adapters/metrics/connect-here.mjs hasn't been written yet."); };
export default () => ({ read: no, usual: no, comments: no, asks: no, enquiries: no, minutes: no });
