import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadFolder, todayFor, check, blocked, search, quiz, bundle, buildIndex, parseDate, finderFor, slug } from "../lib/kb.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (name) => path.join(root, name);
const today = parseDate("2026-12-10");
const top = (extra = {}) => `---\n${Object.entries({ title: "T", owner: "Ana", updated: "2026-12-01", review_by: "2027-03-01", status: "current", who_can_read: "everyone", ...extra }).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n\n`;

function folder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kb-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const problemsIn = (files) => check(loadFolder(folder(files)), today);
const says = (problems, words) => problems.some((p) => p.what.includes(words));
const facts = (row) => `# Key facts\n\n| Fact | Value | Words | Home | Also fine |\n| --- | --- | --- | --- | --- |\n${row}\n`;

test("the finished example passes", () => {
  const kb = loadFolder(at("example"));
  assert.deepEqual(check(kb, todayFor(kb)), []);
});

test("the broken folder has exactly the seven planted mistakes", () => {
  const kb = loadFolder(at("practice-broken"));
  const problems = check(kb, todayFor(kb));
  assert.equal(problems.length, 7);
  for (const words of ["Nobody owns", "went stale 9 days ago", "password", "goes nowhere", "not the heading", "this says $8", "this says Tuesday"]) assert.ok(says(problems, words), words);
});

test("a page is fine on its review date and stale the day after", () => {
  const files = { "a.md": `${top({ review_by: "2026-12-10" })}# T\n\nHi.` };
  assert.ok(!says(problemsIn(files), "stale"));
  files["a.md"] = `${top({ review_by: "2026-12-09" })}# T\n\nHi.`;
  assert.ok(says(problemsIn(files), "went stale 1 day ago"));
});

test("impossible dates are refused", () => {
  assert.equal(parseDate("2026-02-31"), null);
  assert.equal(parseDate("24/12/2026"), null);
  assert.ok(parseDate("2028-02-29"));
  assert.ok(says(problemsIn({ "a.md": `${top({ updated: "2027-01-01" })}Hi.` }), "in the future"));
});

test("contradictions: caught, allowed by exception, and ignored on retired pages", () => {
  const home = `${top()}Refunds within 30 days.`;
  const row = (also) => facts(`| Refund window | 30 days | refunds within | home.md | ${also} |`);
  assert.ok(says(problemsIn({ "home.md": home, "b.md": `${top()}We give refunds within 14 days.`, "key-facts.md": row("none") }), "this says 14 day"));
  assert.ok(!blocked(problemsIn({ "home.md": home, "b.md": `${top()}We give refunds within 14 days.`, "key-facts.md": row("14 days") })));
  assert.ok(!blocked(problemsIn({ "home.md": home, "b.md": `${top({ status: "retired" })}Refunds within 14 days.`, "key-facts.md": row("none") })));
  assert.ok(!blocked(problemsIn({ "home.md": home, "b.md": `${top()}Refunds within thirty working hours.`, "key-facts.md": row("none") })));
});

test("the home page must state its own fact", () => {
  assert.ok(says(problemsIn({ "home.md": `${top()}Ask us.`, "key-facts.md": facts("| Price | $5 | mug is | home.md | none |") }), "meant to state"));
});

test("values are recognized and compared in one form", () => {
  assert.deepEqual(finderFor("7am").find("Open 7:00 AM, close 3 pm"), ["7am", "3pm"]);
  assert.deepEqual(finderFor("$1,200").find("It costs $1200.00"), ["$1200"]);
  assert.deepEqual(finderFor("18 December").find("by December 18th"), ["18 december"]);
  assert.deepEqual(finderFor("two ovens").find("our 2 ovens and 3 big ovens"), ["2 oven", "3 oven"]);
  assert.equal(finderFor("Mara decides"), null);
});

test("links: good, missing file, missing heading, other sites, subfolders", () => {
  const files = { "a.md": `${top()}# One Thing\n\n[ok](sub/b.md#two) [site](https://example.com) [self](#one-thing)`, "sub/b.md": `${top()}## Two\n\n[up](../a.md) [bad](a.md)` };
  const problems = problemsIn(files).filter((p) => p.what.includes("link"));
  assert.equal(problems.length, 1);
  assert.equal(problems[0].file, "sub/b.md");
  assert.equal(slug("What time we open & close?"), "what-time-we-open--close");
});

test("search names the page and heading, and says nothing when it should", () => {
  const kb = loadFolder(at("example"));
  const hit = search(kb, "Is anything gluten free?")[0];
  assert.equal(hit.file, "allergens.md");
  assert.equal(hit.heading, "Gluten");
  assert.equal(fs.readFileSync(at("example/allergens.md"), "utf8").split("\n")[hit.line - 1], "## Gluten");
  assert.deepEqual(search(kb, "wifi network name"), []);
  assert.deepEqual(search(kb, "the of and"), []);
  assert.ok(quiz(kb).every((r) => r.pass));
});

test("managers' pages stay out of search and the bundle unless asked for", () => {
  const kb = loadFolder(at("example"));
  assert.ok(!search(kb, "flour supplier late").some((h) => h.file === "suppliers.md"));
  assert.equal(search(kb, "flour supplier late", { readers: "managers" })[0].file, "suppliers.md");
  const { text } = bundle(kb, today);
  assert.ok(!text.includes("suppliers.md") && !text.includes("Summer hours"));
  assert.ok(text.includes("===== FILE: refunds.md ====="));
});

test("the index lists live pages and marks stale ones", () => {
  const index = buildIndex(loadFolder(at("example")), parseDate("2027-01-15"));
  assert.match(index, /\[Holiday pre-orders\]\(holiday-orders\.md\).*2026-12-31 \(stale\)/);
  assert.ok(!index.includes("old-hours.md"));
});

test("template blanks can't be marked current", () => {
  assert.ok(says(problemsIn({ "a.md": `${top()}Call [NAME] first.` }), "blank from the template"));
  assert.ok(!says(problemsIn({ "a.md": `${top()}See [FAQ](a.md).` }), "blank from the template"));
});

test("the command line: exit codes, and no bundle with a password even when forced", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "kb-run-"));
  const run = (...args) => spawnSync(process.execPath, [at("kb.mjs"), ...args], { cwd, encoding: "utf8" });
  assert.equal(run("check", at("example")).status, 0);
  assert.equal(run("check", at("practice-broken")).status, 1);
  assert.equal(run("check", "no-such-folder").status, 2);
  assert.equal(run("dance").status, 2);
  assert.equal(run("ask", at("example"), "wifi network").status, 1);
  assert.equal(run("bundle", at("practice-broken"), "--anyway").status, 1);
  assert.ok(!fs.existsSync(path.join(cwd, "upload")));
  assert.equal(run("bundle", at("example")).status, 0);
  assert.ok(fs.existsSync(path.join(cwd, "upload", "example.md")));
});

test("Windows line endings read the same", () => {
  assert.ok(!blocked(problemsIn({ "a.md": `${top()}# T\n\nHi.`.replace(/\n/g, "\r\n") })));
});
