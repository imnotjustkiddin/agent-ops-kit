// Every failure becomes a test case, so the crew can't quietly lose the ability to catch it.
// Cases that code caught are replayed before each run, for free. The rest say what they still need.
import path from "node:path";
import { listFiles, readJson, writeSafely } from "./files.mjs";
import { checkBuild } from "./checks.mjs";
import { CHECKS } from "./lessons.mjs";
import { health } from "./places/sample.mjs";

export function keep(dir, c) { writeSafely(path.join(dir, "cases", `${c.id}.json`), c); }

export function replay(dir, lessonsOn) {
  return listFiles(path.join(dir, "cases"), ".json").map(f => {
    const c = readJson(path.join(dir, "cases", f)), rule = CHECKS[c.cause], on = lessonsOn.some(r => r.cause === c.cause);
    if (c.caught_by === "code") return { id: c.id, cause: c.cause, state: checkBuild({ ...c, rules: rule ? [rule] : [] }).some(p => p.cause === c.cause) ? "caught" : "escaped" };
    if (c.caught_by === "health check") return { id: c.id, cause: c.cause, state: health(c.after_live).length ? "caught" : "escaped" };
    if (rule?.build?.(c).length) return { id: c.id, cause: c.cause, state: on ? "caught" : "check ready, asleep" };
    return { id: c.id, cause: c.cause, state: "needs the reviewer" };
  });
}
