import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadVoice, checkDraft, figures, sentences, pattern } from "../lib/voice.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...p) => path.join(root, ...p);
const juniper = loadVoice(at("example-juniper"));
const today = "2026-12-10";
const check = (text, day = today, voice = juniper) => checkDraft(text, voice, day);
const says = (text, words, day) => check(text, day).some((p) => p.what.includes(words));
const clean = (text, day) => assert.deepEqual(check(text, day), []);
const draft = (name) => fs.readFileSync(at("example-juniper/drafts", name), "utf8");

test("the bad draft has 14 problems and one long sentence", () => {
  const problems = check(draft("before.md"));
  assert.equal(problems.filter((p) => p.level === "stop").length, 14);
  assert.equal(problems.filter((p) => p.level === "look").length, 1);
});

test("the good draft passes, until a claim runs out", () => {
  clean(draft("after.md"), "2026-12-18");
  assert.ok(says(draft("after.md"), "ran out on 2026-12-18", "2026-12-19"));
});

test("a right price on the wrong product is caught", () => {
  clean("A sourdough loaf is $9.");
  clean("A sourdough loaf is $9.00, and a box of rolls is $24.");
  assert.ok(says("A box of rolls is $9.", 'supports "$9"'));
  assert.ok(says("A loaf is $9.50.", 'supports "$9.50"'));
});

test("figures come out in one form", () => {
  const v = (t) => figures(t).map((f) => f.value);
  assert.deepEqual(v("$1,200.00 and 7:00 AM, 40 percent, December 18th, #1, 2,600 people"), ["$1200", "40%", "7am", "18 december", "#1", "2600"]);
  assert.equal(figures("only $22, today")[0].said, "$22");
});

test("words that need proof, and words we never say", () => {
  assert.ok(says("The best rolls you'll eat.", 'supports "best"'));
  assert.ok(says("Try the gluten-free loaf.", 'Never say "gluten free"'));
  assert.ok(says("GLUTEN FREE rolls", 'Never say "gluten free"'));
  clean("Everything is baked on site.");
});

test("banned words match endings and whole words only", () => {
  assert.ok(says("Artisanal bread.", 'use "artisan*"'));
  assert.ok(says("Rolls \u2014 warm ones.", "a long dash"));
  assert.ok(says("Rolls \u{1F600}", "an emoji"));
  assert.ok(!pattern("elevate").test("elevator"));
  clean("The person at the case is glad to help.");
});

test("quotes must be word for word", () => {
  clean('As Mara says, "Come by early, the rolls go first."');
  clean("As Mara says, \u201cCome by early, the rolls go first.\u201d");
  assert.ok(says('As Mara says, "Come early, the rolls go first."', "isn't in the voice bank"));
  clean('The sign says "sold out".');
});

test("exclamation marks and long sentences use the limits in the file", () => {
  assert.ok(says("Hello there!", "1 exclamation mark."));
  assert.ok(check(`${"word ".repeat(21)}.`).some((p) => p.level === "look"));
  clean(`${"word ".repeat(19)}word.`);
});

test("front matter, code and web addresses aren't treated as writing", () => {
  clean("---\nprice: $99\n---\n\nSee [the page](https://example.com/99).\n\n```\n$77\n```");
  assert.equal(sentences("One. Two.\n\nThree.")[2].line, 3);
  clean("1. Order in the shop.\n2. Pay.");
});

test("blank rows in my-voice are skipped, and a number still needs a claim", () => {
  const mine = loadVoice(at("my-voice"));
  assert.equal(mine.claims.length, 0);
  assert.equal(mine.lines.length, 0);
  assert.equal(check("It costs $5.", today, mine).length, 1);
});

test("a claim that's half filled in gets a plain error, not silence", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-"));
  fs.cpSync(at("my-voice"), dir, { recursive: true });
  const file = path.join(dir, "claims.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("[THE CLAIM, WITH ITS NUMBER]", "Tea is $3"));
  assert.throws(() => loadVoice(dir), /C1 has the date/);
});

test("the command line: exit codes and plain errors", () => {
  const run = (...a) => spawnSync(process.execPath, [at("check-draft.mjs"), ...a], { cwd: root, encoding: "utf8" });
  assert.equal(run("example-juniper/drafts/before.md", "--voice", "example-juniper").status, 1);
  assert.equal(run("example-juniper/drafts/after.md", "--voice", "example-juniper").status, 0);
  assert.equal(run("nothing.md").status, 2);
  assert.match(run("letter.docx").stderr, /plain text file/);
  assert.match(run("example-juniper/drafts/after.md", "--voice", "nowhere").stderr, /I can't find/);
});
