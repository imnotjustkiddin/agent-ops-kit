// SAMPLE: reads data/replies.jsonl, one reply per line, up to the kit's current time.
import { readJsonLines, InputError } from "../../src/files.mjs";
import { isDate } from "../../src/clock.mjs";
export default ctx => ({
  async fetch({ until }) {
    const all = readJsonLines(ctx.file("replies.jsonl"));
    for (const e of all) if (!isDate(e.received)) throw new InputError(`replies.jsonl: reply ${e.id || "with no id"} has no readable received date.`);
    return all.filter(e => e.received <= until);
  },
});
