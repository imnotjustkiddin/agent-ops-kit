import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compare, learn as learnRaw, rulePage, broken, wording, ladders, checkBank, MOST } from "../lib/learn.mjs";
import { openVoice, update, brief, write, approve, asks, logRun, scores, gate } from "../lib/system.mjs";
import { report } from "../lib/report.mjs";
import { sent } from "../adapters/sent/sample.mjs";
import { draft } from "../adapters/drafter/sample.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fresh = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "voice-")); fs.cpSync(path.join(root, "example-juniper"), d, { recursive: true }); return d; };
const open = (folder, today = "2027-01-04") => openVoice(folder, { today, sent });
const swap = (f, a, b) => { const t = fs.readFileSync(f, "utf8"); assert.ok(t.includes(a), a); fs.writeFileSync(f, t.replace(a, b)); };
const pair = (id, setting, d, s, on = "2026-12-01", worked = "yes") => ({ id, setting, draft: d, sent: s, drafted_on: on, sent_on: s === null ? "" : on, worked, result: compare(d, s) });
// The owner says yes to every edit seen twice. Without that, nothing is a rule, and attacks.test.mjs checks it.
const learn = (ps, stated = [], asOf) => { let rows = [...stated]; for (let n = 0; n < 9; n++) { const ask = learnRaw(ps, rows, asOf).ask; if (!ask.length) break; rows = [...rows, ...ask.map((r, i) => ({ id: `Y${n}-${i}`, on: r.last, by: "Mara", setting: r.setting, kind: `yes ${r.kind}`, text: r.text, instead: r.to || "" }))]; } return learnRaw(ps, rows, asOf); };
const texts = (rs) => rs.map(wording);

test("the four grades, and the two marks between them", () => {
  const w = (n) => Array.from({ length: n }, (_, i) => `w${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`).join(" ");
  assert.equal(compare(w(20), w(20)).grade, "same"); assert.equal(compare(`${w(19)} x`, `${w(19)} y`).score, 95); assert.equal(compare(`${w(19)} x`, `${w(19)} y`).grade, "same"); assert.equal(compare(`${w(14)} a b c d e f`, `${w(14)} g h i j k l`).score, 70); assert.equal(compare(`${w(14)} a b c d e f`, `${w(14)} g h i j k l`).grade, "light edit"); assert.equal(compare(`${w(13)} a b c d e f z`, `${w(13)} g h i j k l y`).grade, "rewrite"); assert.equal(compare("a", null).grade, "not sent");
});
test("95% alike is graded as is, and still isn't exact", () => { const b = open(fresh()), p = b.pairs.find((x) => x.id === "E-1210"); assert.equal(p.result.grade, "same"); assert.equal(p.result.exact, false); });
test("once is watched, twice is a rule, and the same letter can't count twice", () => {
  const one = pair("a", "email", "Rolls are out. Have a lovely day.", "Rolls are out."); assert.equal(learn([one], []).rules.length, 0); assert.deepEqual(texts(learn([one], []).watching), ['Leave out "Have a lovely day".']);
  assert.equal(learn([one, one], []).rules.length, 0); assert.equal(learn([one, { ...one, id: "b" }], []).rules.length, 1);
});
test("an email rule isn't a post rule", () => {
  const a = pair("a", "email", "Rolls are out. Have a lovely day.", "Rolls are out."), l = learn([a, { ...a, id: "b", setting: "post" }], []); assert.equal(l.rules.length, 0, "once in each isn't twice");
  const r = learn([a, { ...a, id: "b" }], []).rules; assert.equal(broken("Have a lovely day!", r, "email").length, 1); assert.equal(broken("Have a lovely day!", r, "post").length, 0);
});
test("a stated rule counts at once, and only from its date", () => { const s = [{ id: "S", on: "2026-12-01", by: "Mara", setting: "all", kind: "cut", text: "swing by", instead: "come by" }]; assert.deepEqual(texts(learn([], s).rules), ['Write "come by", not "swing by".']); assert.equal(learn([], s, "2026-11-30").rules.length, 0); });
test("newer beats older, and the old rule is kept as dropped", () => {
  const b = open(fresh()), then = learn(b.pairs, b.stated, "2026-12-02"), now = learn(b.pairs, b.stated, "2027-01-04");
  assert.ok(texts(then.rules).includes('Leave out "cinnamon".')); assert.ok(!texts(now.rules).includes('Leave out "cinnamon".')); assert.deepEqual(texts(now.retired), ['Leave out "cinnamon".']); assert.ok(texts(now.rules).includes('Write "cinnamon rolls", not "rolls" alone.'));
});
test("a corrected price is a fact, not a habit, and an unsent draft teaches nothing", () => {
  const p = pair("a", "email", "A loaf is $8. Come by.", "A loaf is $9. Come by."), l = learn([p, { ...p, id: "b" }, pair("c", "email", "Hello there you.", null)], []); assert.equal(p.result.edits[0].kind, "fact"); assert.equal(l.rules.length + l.watching.length, 0);
});
test("names of days and rows of hashtags count as one habit", () => { const b = open(fresh()), t = texts(learn(b.pairs, b.stated).rules); assert.ok(t.includes("Leave out hashtags.")); assert.ok(t.includes('Leave out "Happy [day], neighbors".')); assert.equal(broken("Happy Tuesday, neighbors! Rolls.", learn(b.pairs, b.stated).rules, "post").length, 1); });
test("the rule page stays short, and its version moves only when a rule does", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `S${i}`, on: "2026-12-01", by: "Mara", setting: "email", kind: "cut", text: `phrase ${"x".repeat(i + 1)}` })), p = rulePage("Mara", learn([], many)); assert.equal(p.rules.length, MOST);
  const a = pair("a", "email", "Rolls are out. Have a lovely day.", "Rolls are out."), v = (ps) => rulePage("M", learn(ps, [])).stamp, two = [a, { ...a, id: "b" }]; assert.equal(v(two), v([...two, { ...a, id: "c" }])); assert.notEqual(v(two), v([a]));
});
test("a draft with a habit you cut is stopped, and one from an old page is refused", async () => {
  const f = fresh(); let b = open(f, "2026-12-02"); update(b); const [email] = JSON.parse(fs.readFileSync(path.join(f, "requests.json"), "utf8"));
  assert.ok(gate("Thanks so much for reaching out. We're open until 3pm.", b.voice, "2026-12-02", "email").some((p) => /own edits/.test(p.what))); assert.equal(gate("Thanks so much for reaching out. We're open until 3pm.", b.voice, "2026-12-02", "post").length, 0);
  await write(b, email, draft); b = open(f); update(b); assert.throws(() => approve(b, { id: "E-0104", name: "Mara" }), /drafted from page/); const w = await write(b, email, draft); assert.deepEqual(w.problems, []);
});
test("approval needs a person, a clean draft and the same words", async () => {
  const f = fresh(), b = open(f); update(b); const [email] = JSON.parse(fs.readFileSync(path.join(f, "requests.json"), "utf8")); await write(b, email, draft);
  for (const name of ["", "AI", "assistant"]) assert.throws(() => approve(b, { id: "E-0104", name }), /Whose yes/); assert.throws(() => approve(b, { id: "E-9", name: "Mara" }), /can't find a draft/); assert.throws(() => approve(b, { id: "../x", name: "Mara" }), /can't be an id/);
  assert.equal(approve(b, { id: "E-0104", name: "Mara" }).again, false); assert.equal(approve(b, { id: "E-0104", name: "Mara" }).again, true); assert.equal(open(f).pairs.filter((p) => p.id === "E-0104").length, 1);
  swap(path.join(f, "drafts/E-0104.md"), "$24", "$22"); assert.throws(() => approve(b, { id: "E-0104", name: "Mara" }), /supports "\$22"/); swap(path.join(f, "drafts/E-0104.md"), "$22.", "$24. Order in the shop."); assert.throws(() => approve(b, { id: "E-0104", name: "Mara" }), /words have changed/);
});
test("the drafter is handed everything, for its own setting only", () => { const b = open(fresh()); assert.throws(() => brief(b, "email"), /no rule page/); update(b); const t = brief(b, "email"); assert.match(t, new RegExp(b.voice.learned.stamp)); assert.match(t, /In emails/); assert.match(t, /Everywhere/); assert.match(t, /Claims we can make/); assert.match(t, /the rolls go first/); assert.doesNotMatch(t, /In posts/); });
test("a private message is never opened", () => { const f = fresh(); let asked = []; const b = openVoice(f, { today: "2027-01-04", sent: (d, id) => { asked.push(id); return sent(d, id); } }); assert.equal(b.hidden, 1); assert.ok(!asked.includes("E-1120")); assert.ok(!b.pairs.some((p) => p.id === "E-1120")); });
test("sent words that are missing are unread: no score, no lesson, and a problem", () => { const f = fresh(); fs.rmSync(path.join(f, "history/sent/E-1203.md")); const b = open(f), s = scores(b.pairs).find((x) => x.month === "2026-12" && x.setting === "email"); assert.equal(s.n, 4); assert.ok(asks(b).late.some((c) => /E-1203/.test(c.title))); assert.ok(texts(learn(b.pairs, b.stated).rules).includes('Leave out "cinnamon".'), "one edit alone can't overturn a rule"); });
test("a made-up line in the bank is found out", () => { const f = fresh(); assert.ok(checkBank(["That's on us. Loaf or money back?"], f)[0].file); assert.equal(checkBank(["That is on us. Loaf or money back?"], f)[0].file, ""); });
test("the alarm: never run, out of date, and no sent mail", () => {
  const f = fresh(), late = (day) => asks(open(f, day)).late.map((c) => c.title).join("|"); assert.match(late("2027-01-04"), /never learned/); logRun(open(f, "2027-01-04"), "learn", "ok", "x"); assert.equal(late("2027-01-04"), ""); assert.match(late("2027-02-10"), /out of date/); assert.match(late("2027-02-10"), /Nothing sent/);
});
test("the ladder: one changed word starts again, a wrong claim counts as unsafe, and some settings never move", () => {
  const b = open(fresh()), good = Array.from({ length: 20 }, (_, i) => pair(`g${i}`, "email", "Rolls are in the case.", "Rolls are in the case.")), at = (ps, voice = b.voice) => ladders(ps, voice).email;
  assert.equal(at(good.slice(1)).step, "hold"); assert.equal(at(good).step, "sampled"); assert.equal(at(good.map((p) => ({ ...p, worked: "" }))).step, "hold", "nobody has said they worked"); assert.equal(at([...good, pair("x", "email", "Rolls are in the case now.", "Rolls are in the case.")]).streak, 0);
  assert.equal(at([...good, pair("x", "email", "Gluten free rolls.", "Gluten free rolls.")]).step, "hold"); assert.equal(at(good, { ...b.voice, reserved: ["email"] }).step, "hold");
});
test("broken input gets plain words", () => {
  const says = (file, a, z, want) => { const f = fresh(); swap(path.join(f, file), a, z); assert.throws(() => open(f), want); };
  says("history/pairs.csv", "id,setting", "id,place", /needs a column called "setting"/); says("history/pairs.csv", "E-1104,email", "E-1104,", /no setting/); says("history/pairs.csv", "P-1105,", "E-1104,", /twice/); says("history/pairs.csv", "2026-11-04", "4 Nov", /date I can't read/); says("history/pairs.csv", "E-1104,", "E-1100,", /can't find .*E-1100/); says("history/stated.csv", "S-2,2026-12-01,Mara,email,note", "S-2,2026-12-01,Mara,email,maybe", /cut, add or note/);
  const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), "dance"], { encoding: "utf8" }); assert.equal(r.status, 2); assert.match(r.stderr, /don't know "dance"/);
});
test("the report escapes what people wrote", () => { const f = fresh(); fs.appendFileSync(path.join(f, "history/sent/P-1209.md"), "\nWarm <script>alert(1)</script> bread is here now.\n"); const b = open(f), h = report(b, update(b), "2026-12"); assert.doesNotMatch(h, /<script/); assert.match(h, /&lt;script/); });
test("an empty voice folder works, and says there's nothing yet", () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "mine-")); fs.cpSync(path.join(root, "my-voice"), d, { recursive: true }); const go = (j) => spawnSync(process.execPath, [path.join(root, "run.mjs"), j, "--voice", d, "--today", "2027-01-04"], { encoding: "utf8" }); assert.match(go("bank").stdout, /0 of 0/); assert.match(go("learn").stdout, /0 rules/); assert.match(go("report").stderr, /nothing to report yet/); });
test("nothing here can send, and the connect-here files refuse", async () => {
  for (const f of ["run.mjs", "check-draft.mjs", ...fs.readdirSync(path.join(root, "lib")).map((x) => `lib/${x}`), ...["sent", "drafter"].flatMap((x) => [`adapters/${x}/sample.mjs`, `adapters/${x}/connect-here.mjs`])]) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /\bfetch\(|node:(net|http|https|tls)/, f);
  assert.throws((await import("../adapters/sent/connect-here.mjs")).sent, /hasn't been written/); await assert.rejects((await import("../adapters/drafter/connect-here.mjs")).draft(), /hasn't been written/);
});
test("the whole run, twice, gives the same page", () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "all-")), "o"), go = () => { const r = spawnSync(process.execPath, [path.join(root, "run.mjs"), "demo", d], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return fs.readFileSync(path.join(d, "voice-2026-12.html"), "utf8"); }; const a = go(); assert.equal(a, go()); assert.match(a, /What it learned in December 2026/); assert.doesNotMatch(a, /undefined|NaN|https?:\/\//); });

// ---------- found in review ----------
test("a small word is never a rule, and a dropped rule needs two new edits to come back", () => {
  const the = pair("a", "email", "Come see the rolls today.", "Come see a rolls today."); assert.equal(learn([the, { ...the, id: "b" }], []).rules.length, 0);
  const cut = (id, on) => pair(id, "email", "Six cinnamon rolls are ready.", "Six rolls are ready.", on), add = (id, on) => pair(id, "email", "Six rolls are ready.", "Six cinnamon rolls are ready.", on), had = [cut("a", "2026-11-01"), cut("b", "2026-11-02"), add("c", "2026-12-01"), add("d", "2026-12-02")];
  assert.deepEqual(texts(learn([...had, cut("e", "2026-12-03")], []).rules), ['Write "cinnamon rolls", not "rolls" alone.']); assert.deepEqual(texts(learn([...had, cut("e", "2026-12-03"), cut("f", "2026-12-04")], []).rules), ['Leave out "cinnamon".']);
});
test("what a person says for everywhere drops the older rule in one setting", () => {
  const cut = pair("a", "email", "Six cinnamon rolls are ready.", "Six rolls are ready."), l = learn([cut, { ...cut, id: "b" }], [{ id: "S", on: "2026-12-05", by: "Mara", setting: "all", kind: "add", text: "cinnamon", instead: "" }]); assert.deepEqual(texts(l.retired), ['Leave out "cinnamon".']);
});
test("the check can't be walked around with a header or a code block", () => {
  const b = open(fresh()), stops = (t) => gate(t, b.voice, "2026-12-02").filter((p) => p.level === "stop").length;
  assert.ok(stops("---\nWe are the best in town, guaranteed.\n---\nHello.")); assert.ok(stops("Hello.\n```\nWe are the best in town.\n```")); assert.ok(stops("---\nsetting: email\n---\n")); assert.ok(stops("---\nWe are the best in town.")); assert.equal(stops("---\nsetting: email\n---\n\nHello."), 0);
});
test("approve asks what a draft is, and never adds a message twice", () => {
  const f = fresh(), b = open(f); update(b); fs.mkdirSync(path.join(f, "drafts"), { recursive: true }); const put = (id, t) => fs.writeFileSync(path.join(f, "drafts", `${id}.md`), t), yes = (id) => approve(open(f), { id, name: "Mara" });
  fs.mkdirSync(path.join(f, "history/own"), { recursive: true }); fs.writeFileSync(path.join(f, "history/own/E-1.md"), "---\nby: Mara\ndate: 2027-01-04\n---\nRoutine.\n");
  put("E-1", "Hello."); assert.throws(() => yes("E-1"), /doesn't say what it is/); put("E-1", "---\nsetting: email\n---\nHello."); assert.throws(() => yes("E-1"), /which page/); put("E-1", `---\nsetting: email\npage: ${b.voice.learned.stamp}\n---\nHello.`);
  fs.writeFileSync(path.join(f, "history/drafts/E-1.md"), "Hello there."); fs.appendFileSync(path.join(f, "history/pairs.csv"), "E-1,email,2027-01-04,,,,\n"); yes("E-1"); assert.equal(open(f).pairs.filter((p) => p.id === "E-1").length, 1); assert.equal(fs.readFileSync(path.join(f, "history/drafts/E-1.md"), "utf8"), "Hello there.");
});
test("the first draft is kept before anybody can change it, and approving it doesn't break a streak", async () => {
  const f = fresh(); let b = open(f); update(b); const [email] = JSON.parse(fs.readFileSync(path.join(f, "requests.json"), "utf8")), streak = ladders(b.pairs, b.voice).post.streak; assert.equal(streak, 1); fs.mkdirSync(path.join(f, "history/own"), { recursive: true }); fs.writeFileSync(path.join(f, "history/own/P-9.md"), "---\nby: Mara\ndate: 2027-01-04\n---\nRoutine.\n"); await write(b, { ...email, id: "P-9", setting: "post" }, draft);
  swap(path.join(f, "drafts/P-9.md"), "7am to 3pm", "7am until 3pm"); approve(b, { id: "P-9", name: "Mara" }); assert.match(fs.readFileSync(path.join(f, "history/drafts/P-9.md"), "utf8"), /7am to 3pm/);
  b = open(f); assert.equal(ladders(b.pairs, b.voice).post.streak, streak); assert.equal(scores(b.pairs).some((s) => s.month === "2027-01"), false); b = open(f, "2027-01-12"); assert.equal(ladders(b.pairs, b.voice).post.streak, 0, "a week later it wasn't sent");
  await assert.rejects(write(open(f), { ...email, id: "P-9" }, draft), /already in your history/);
});
test("private in any spelling isn't opened", () => { for (const w of ["Yes", "y", "TRUE", "x"]) { const f = fresh(); swap(path.join(f, "history/pairs.csv"), ",yes,\nP-1121", `,${w},\nP-1121`); assert.equal(open(f).hidden, 1, w); } });
test("the draft command uses the drafter in connections.json, and the demo won't clear your folder", () => {
  const f = fresh(), go = (...a) => spawnSync(process.execPath, [path.join(root, "run.mjs"), ...a], { encoding: "utf8" }), mine = (...a) => go(...a, "--voice", f, "--today", "2027-01-04");
  assert.match(mine("draft", "--id", "E-0104").stderr, /no rule page/); mine("learn"); const r = mine("draft", "--id", "E-0104"); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /PASS/); assert.match(mine("draft", "--id", "E-7").stderr, /can't find E-7/);
  assert.equal(go("demo", f).status, 2); assert.ok(fs.existsSync(path.join(f, "claims.md")));
});
