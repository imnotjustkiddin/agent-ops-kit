// SAMPLE: reads data/accounts.csv. Real code, made-up companies.
import { readCsv, noDuplicates } from "../../src/files.mjs";
export default ctx => ({
  async list() {
    return noDuplicates(readCsv(ctx.file("accounts.csv"), ["id", "name", "domain", "city", "country", "employees", "industry", "signal", "signal_source", "signal_date"]), "id", "accounts.csv");
  },
});
