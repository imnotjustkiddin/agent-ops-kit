// === CONNECT A SCHEDULER HERE ===
// Must return: live: true, labels: true (only if send() really sets post.labels on the platform), find(post_id) -> { platform_id } or null, send(post) -> { platform_id }
//
// LinkedIn: leave it out of any sender. A person posts those drafts by hand.
// Use a scheduler where it does the job. Buffer has an API you can post through: https://developers.buffer.com
// It lists which networks it can publish to here: https://support.buffer.com/en-us/articles/supported-channels-LM3P7Y4zsp
// Go straight to a platform only for something the scheduler can't do. Instagram trial reels are the usual reason. The
// publishing API takes trial_params with a graduation_strategy: MANUAL means you share it with followers yourself in
// the app, SS_PERFORMANCE means Instagram does it when the numbers are good. Use MANUAL here, because this kit wants to
// read both versions first. https://developers.facebook.com/docs/instagram-platform/content-publishing/
//
// RULES FOR THIS FILE
// 1. Start by making drafts. Look at ten in the scheduler with your own eyes before one is allowed to go out.
// 2. find() must ask the service, not a local file. It's what stops a post going out twice after a crash.
// 3. Save the platform's own id with ours. The numbers come back under theirs.
// 4. Set every label in post.labels. The kit won't hand over a labelled post unless labels is true. Set the platform's label for AI-made pictures, video or voice when you used any, and the paid partnership label
//    when somebody paid. Check your scheduler can set it BEFORE you choose the scheduler.
// 5. Never post more than config/engine.json allows, and stop when a file called STOP is anywhere in the kit or its output (stopFile in src/files.mjs finds it). Look right before each post.
import { InputError } from "../../src/files.mjs";
const no = () => { throw new InputError("adapters/scheduler/connect-here.mjs hasn't been written yet."); };
export default () => ({ live: false, labels: false, find: no, send: no });
