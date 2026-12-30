// Run from the repo root with node --test kits/output-safety.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
for (const name of ["brand-voice", "creator-campaign", "invoice-intake", "follow-through", "sdr", "agent-team", "content-engine"]) {
  test(name + " preserves unowned files on first run and rerun", t => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kit-output-"));
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
    const folder = path.join(tmp, name);
    const output = name === "follow-through" ? "desk" : name === "agent-team" ? "demo" : "output";
    const source = path.join(here, name);
    fs.cpSync(source, folder, { recursive: true, filter: p => p !== path.join(source, output) });
    const target = path.join(folder, output);
    const marker = path.join(target, name === "sdr" ? "outbox/notes.txt" : name === "follow-through" ? "drafts/notes.txt" : "personal");
    function run() {
      return spawnSync(process.execPath, ["run.mjs", "demo"], { cwd: folder, encoding: "utf8", timeout: 120000,
        env: { PATH: process.env.PATH, HOME: tmp, TMPDIR: tmp } });
    }
    const mark = () => {
      fs.mkdirSync(path.dirname(marker), { recursive: true });
      fs.writeFileSync(marker, "keep");
    };
    function refused() {
      const result = run();
      assert.ifError(result.error);
      assert.notEqual(result.status, 0);
      assert.equal(fs.readFileSync(marker, "utf8"), "keep");
    }
    mark();
    refused();
    fs.rmSync(target, { recursive: true });
    for (let i = 0; i < 2; i++) {
      const result = run();
      assert.equal(result.status, 0, result.stderr);
    }
    mark();
    refused();
  });
}
