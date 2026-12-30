// Made-up posts saved in files, as if read once in December 2026. It reads the files. It never goes online.
// Every account, link, number and caption is invented.
import fs from "node:fs"; import path from "node:path"; import { readJson, day, InputError } from "../../src/files.mjs";
export default ctx => {
  const dir = path.join(ctx.data, "posts"), all = () => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : (() => { throw new InputError(`There's no posts folder in ${ctx.data}.`); })();
  const file = now => all().filter(f => f.slice(0, 10) <= day(now)).at(-1), extra = (f, none) => fs.existsSync(path.join(ctx.data, f)) ? readJson(path.join(ctx.data, f)) : none;
  return {
    plan: now => ({ results: file(now) ? readJson(path.join(dir, file(now))).length : 0 }),
    pull: now => { if (!file(now)) throw new InputError(`The sample posts were saved on ${all()[0]?.slice(0, 10) || "no day at all"}, so there are none for ${day(now)}. Use a later date, or connect your own.`); const posts = readJson(path.join(dir, file(now))); return { from: "posts/" + file(now), posts, asked: Array.isArray(posts) ? [...new Set(posts.map(p => p?.ownerUsername))] : [] }; },
    views: () => extra("pulls.json", {}),             // { shortCode: { "48": views, "168": views, "720": views } }. Empty here: each post was read once
    media: code => extra("media.json", {})[code] || null,    // { seconds, words_per_second, cuts, first_spoken }, and only what somebody measured
    reading: code => extra("readings.json", {})[code] || null,
    saved: () => extra("saved.json", []),             // posts we'd taken notes on before this pull
  };
};
