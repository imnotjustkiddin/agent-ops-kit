// SAMPLE: looks up a stored answer in data/verification.json. It does not contact a mail server.
import { readJson } from "../../src/files.mjs";
export default ctx => {
  const table = readJson(ctx.file("verification.json"));
  return { async check(email) { return table[email] || { status: "unknown", checked_on: null }; } };
};
