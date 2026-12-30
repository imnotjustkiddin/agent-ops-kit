// Put your own calendar, mail, recorder and task list here. Read only: the kit never needs permission to send.
//
// Return the same shapes as src/sources/sample.mjs:
//   transcripts  [{ place, ref, start, saved, minutes, recording, lines: [{ t, who, text }] }]   from every place they land
//   calendar     [{ id, start, minutes, title, call: true, invited: [emails] }]   and free: ["2027-02-04T10:00"]
//   people       [{ name, email, company, kind }]   kind is client, lead, supplier or us
//   inbox        [{ id, at, from, subject, text, attachments: [names] }]
//   sent         [{ id, at, to: [emails], subject, text, attachments: [names] }]   read attachments back from the sent copy
//   drafts       [{ id, at, to: [emails], subject, text }]
//   tasks        [{ id, title, state, note }]
//   claims       [{ call, owner }]   calls that another job already looks after
//   decisions    [{ at, card, answer }]   what you decided about a card
//
// GOING-LIVE.md says which one to connect first.
import { InputError } from "../files.mjs";
export default function load() {
  throw new InputError("Your own accounts aren't connected. Open src/sources/connect-here.mjs, or leave out --source to use the sample week.");
}
