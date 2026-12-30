// SAMPLE: reads data/contacts.csv. Real code, made-up people.
import { readCsv, noDuplicates } from "../../src/files.mjs";
export default ctx => ({
  async list() {
    return noDuplicates(readCsv(ctx.file("contacts.csv"), ["id", "account_id", "first_name", "last_name", "title", "country"]), "id", "contacts.csv");
  },
});
