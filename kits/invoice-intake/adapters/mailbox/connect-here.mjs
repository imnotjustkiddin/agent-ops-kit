// === CONNECT YOUR MAILBOX HERE ===
// 1. Write the two functions below. 2. In connections.json set "mailbox": "connect-here". 3. Run: node --test
//
// Use a mailbox that only gets bills, such as bills@yourcompany. Give this READ access and nothing else.
// If the permission screen offers "send", "delete" or "manage", say no.
//
// newMessages({ seen }) returns an array. Each message has:
//   id           the mail service's own id, letters, numbers and dashes, 40 characters at most
//   received     2026-12-01
//   from_name, from, subject, body     plain text, as they arrived
//   attachments  file names with "; " between two, or an empty string
//   `seen` is a Set of ids you already have. Leave those out.
// attachment(name, id) returns one file as a Buffer. id is the message it came with, because many bills are called
// "invoice.pdf". It's called only for senders on your supplier list.
// Throw if the mailbox can't be reached. An empty array means "I looked, and there's nothing new".
const no = () => { throw new Error("adapters/mailbox/connect-here.mjs hasn't been written yet. Nothing was fetched."); };
export const newMessages = async () => no();
export const attachment = async () => no();
