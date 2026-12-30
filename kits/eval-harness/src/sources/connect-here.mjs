// Put your own system here. Return the same things as sample.mjs:
//   today       the time to count up to, such as "2026-12-16T18:00"
//   lanes       [{ id, reserved, worked_means, quiet_days }]   one for each kind of work in each place
//   log         one row for each item, in any order:
//                 id, at, lane, kind, version, input, draft
//                 verdict     same, edited, skipped or unsafe. Empty if nobody looked
//                 final       the words that were really sent. Copy them from the sent message, not from memory. On an unsafe row, the answer that should have been sent
//                 reason      why it was changed, in a few words
//                 outcome     worked or failed, once you know. outcome_at is when you found out
//   signatures  [{ lane, step, at, by, clears }]   who agreed to a step up, or cleared an alarm. clears names the unsafe rows they looked at
//   confirmed   the test cases a person agreed to
//   plants      [{ id, at, lane, reader, wrong, caught }]   wrong drafts put in on purpose, and whether the reader stopped them
//   repeats     [{ lane, question, answer, facts, by, at, clears }]   the only things that may go alone: exact pairs a person marked as fine to repeat. clears names unsafe log rows that person overrules
//   sent        [{ id, text }]   the words that really left, from the outbox itself. A row that doesn't match is refused, unless it's marked unsafe
//   caught      [{ id, by, at }]   who found each unsafe row, and when
// Read only. Nothing here should be able to change the system it reads.
import { InputError } from "../files.mjs";
export default function load() { throw new InputError("Your own system isn't connected. Open src/sources/connect-here.mjs, or leave out --source to use the sample."); }
