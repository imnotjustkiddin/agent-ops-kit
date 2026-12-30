import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chooseSender, LIVE_ENV } from "../src/sendgate.mjs";

const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const json = f => JSON.parse(fs.readFileSync(path.join(KIT, "config", f), "utf8"));
const real = { id: "spring", sender: { from: "sam@loop-bikes.test" } }, connected = { accounts: "connect-here", writer: "template" };

test("the settings that ship with the kit choose the dry-run sender", () => {
  assert.equal(chooseSender({ sending: json("sending.json"), campaign: json("campaign.json"), adapters: json("adapters.json"), env: {}, flag: false }), "dry-run");
});

test("of the eight combinations of the three live settings, only all three together open the gate", () => {
  let opened = 0;
  for (const file of [false, true]) for (const env of [false, true]) for (const flag of [false, true]) {
    let got;
    try { got = chooseSender({ sending: { mode: file ? "live" : "dry-run" }, campaign: real, adapters: connected, env: env ? { [LIVE_ENV]: "spring" } : {}, flag }); } catch { got = "refused"; }
    if (got === "live") { opened++; assert.ok(file && env && flag); }
  }
  assert.equal(opened, 1);
});

test("all three settings are still refused with sample data, a sample clock or a made-up sender", () => {
  const all = { sending: { mode: "live" }, env: { [LIVE_ENV]: "spring" }, flag: true, campaign: real, adapters: connected };
  assert.throws(() => chooseSender({ ...all, adapters: { accounts: "sample" } }), /sample data/);
  assert.throws(() => chooseSender({ ...all, campaign: { ...real, sample_clock: "2027-01-12T09:30" } }), /sample_clock/);
  assert.throws(() => chooseSender({ ...all, campaign: { id: "spring", sender: { from: "sam@loop.example" } } }), /made-up/);
  assert.throws(() => chooseSender({ ...all, env: { [LIVE_ENV]: "true" } }), /Still missing/);
});

test("the live sender is a stub that refuses", async () => {
  const live = (await import("../adapters/sender/live.mjs")).default;
  assert.throws(() => live({}), /does not include a live sender/);
});

test("no file in the kit contains code that can reach a network", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = [path.join(KIT, "run.mjs"), ...walk(path.join(KIT, "src")), ...walk(path.join(KIT, "adapters"))].filter(f => f.endsWith(".mjs"));
  assert.ok(files.length > 15);
  // If you connect a real provider, this test fails on purpose. Name the file here after you have reviewed it.
  const reviewed = [];
  for (const f of files) {
    if (reviewed.includes(path.relative(KIT, f))) continue;
    const code = fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, ""); // Comments can mention anything.
    assert.doesNotMatch(code, /(?<!\.|\w|async )fetch\s*\(|XMLHttpRequest|WebSocket|sendmail|smtp|["'](node:)?(https?|http2|net|tls|dgram|dns|child_process)(\/\w+)?["']/i, f);
  }
});
