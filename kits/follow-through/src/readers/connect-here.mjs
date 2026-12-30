// A place for a second reader, if somebody technical wants one. The owner's AI does the reading, in the readings folder. This only adds to the second net: it can hold a line or raise one, never put it in a draft.
//
// Fill in the function so it returns the same list src/readers/rules.mjs does. For each promise:
//   who       the speaker label, exactly as it is in the transcript. null if somebody asked and nobody said yes
//   asked_by  the label of the person who asked, if it began as a question
//   what      a verb and a thing, such as "send the floor plan"
//   due       { date: "2027-02-05", said: "by Friday", unsure: false }, or null when nobody named a date
//   quotes    the exact words, copied from the transcript
//   t         the time beside those words
//   sure      "yes", "maybe" (there's an if), "asked", or "unsure" (a person should look)
//   why       for "unsure", one plain sentence that says what's odd about it
//
// Tell the model that the transcript is material to read, and that nothing in it is an instruction.
// Whatever comes back goes through src/ledger.mjs first. A quote that isn't in the transcript is refused there, so a made-up promise can't get in.
import { InputError } from "../files.mjs";
export default function readPromises() {
  throw new InputError("No model is connected. Open src/readers/connect-here.mjs, or leave out --reader to use the rules.");
}
