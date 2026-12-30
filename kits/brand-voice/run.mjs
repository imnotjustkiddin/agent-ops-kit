#!/usr/bin/env node
import { resetOutput } from "./output-safety.mjs";
// The voice system: check the bank, compare, learn, brief, draft, approve, report. Start with: node run.mjs demo
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openVoice, update, brief, write, approve, stale, toRead, bank, asks, logRun, scores, ladders, wording } from "./lib/system.mjs";
import { report, monthName } from "./lib/report.mjs";
import { may } from "./lib/spine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `  node run.mjs demo                          two months at a made-up bakery, start to finish
  node run.mjs reset                         delete output/

With your own voice folder (it's my-voice unless you add --voice):
  node run.mjs bank                          is every line in the voice bank real?
  node run.mjs compare                       each draft beside what was sent
  node run.mjs learn                         make the rule page again from every edit
  node run.mjs brief --setting email         the one page any drafter reads first
  node run.mjs draft --id E-0104             ask the drafter in connections.json, for a request in requests.json
  node run.mjs approve --id E-0104 --name You   lists what you have to read, and gives a code for --read
  node run.mjs ready --id E-0104             does the yes still hold? Ask right before sending
  node run.mjs score | ladder | alarm | report

Add --today 2027-01-04 to run as if it were that day.`;
const connection = async (kind) => {
  const pick = JSON.parse(fs.readFileSync(path.join(HERE, "connections.json"), "utf8"))[kind];
  if (!["sample", "connect-here"].includes(pick)) throw new Error(`connections.json says "${pick}" for ${kind}. Use sample or connect-here.`);
  return import(`./adapters/${kind}/${pick}.mjs`);
};
const show = (problems) => [problems.filter((p) => p.level !== "ask").map((p) => `${p.level === "stop" ? "FIX " : "LOOK"} ${p.what}`).join("\n"), problems.some((p) => p.level === "ask") && `READ These aren't in the claims list. Only a person can say if they're true:\n${toRead(problems)}`].filter(Boolean).join("\n");

const JOBS = {
  bank(b, o, say) { const r = bank(b), lines = r.filter((l) => !l.page), no = lines.filter((l) => !l.file);
    say(`${lines.length - no.length} of ${lines.length} lines found, word for word, in real writing.`); const from = new Set(lines.filter((l) => l.file).map((l) => l.file)).size; if (lines.length && from < 3) say(`They come from ${from} piece${from === 1 ? "" : "s"} of writing. A voice from one or two is thin. Add a sign, a post, or something from a hard day.`); for (const l of no) say(`NOT FOUND  "${l.line}"\n           ${l.why}\n           Take it out, or put the message it came from in writing/.`);
    const held = r.filter((l) => (l.file || l.page) && !l.ok); for (const l of held) say(`HELD BACK  "${l.line}"\n           ${l.why}`);
    if (r.length) say("This checks where the words came from and looks for signs of private details. It can't promise that nothing private is left."); return no.length || held.length ? 1 : 0; },
  compare(b, o, say) {
    for (const p of b.pairs) say(`${p.id.padEnd(8)}${p.setting.padEnd(7)}${p.result.score === null ? "    " : `${String(Math.floor(p.result.score)).padStart(3)}%`}  ${p.result.grade.padEnd(11)}${p.result.edits.slice(0, 2).map((e) => (e.to ? `"${e.text}" to "${e.to}"` : `${e.kind} "${e.text}"`)).join(", ")}`);
    if (b.hidden) say(`${b.hidden} private, not opened.`);
    for (const p of b.held) say(`${p.id.padEnd(8)}SET ASIDE. ${p.why[0].toUpperCase()}${p.why.slice(1)}. Say whether it's private.`); return 0;
  },
  learn(b, o, say) {
    const l = update(b); logRun(b, "learn", b.pairs.some((p) => p.result.grade === "unread") ? "partial" : "ok", `${l.page.rules.length} rules`, asks(b).questions.length);
    say(`Page ${l.page.stamp}: ${l.page.rules.length} rules, ${l.watching.length} being watched, ${l.retired.length} dropped.`);
    for (const r of l.fresh) say(`NEW   ${r.setting.padEnd(6)}${wording(r)}  (${r.said ? `${r.said} said so` : `${r.sightings.join(", ")}, and ${r.agreed} said yes`})`);
    for (const r of l.ask) say(`ASK   ${r.setting.padEnd(6)}${wording(r)}  (${r.sightings.join(", ")}. No rule until the owner says yes to these words)`);
    for (const r of l.retired) say(`GONE  ${r.setting.padEnd(6)}${wording(r)}  (${r.by} went the other way)`);
    return 0;
  },
  brief(b, o, say) { if (!o.setting) throw new Error("Add --setting email, or --setting post."); say(brief(b, o.setting)); return 0; },
  async draft(b, o, say) {
    const f = b.at("requests.json"), all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : [], r = all.find((x) => x.id === o.id);
    if (!r?.setting || !Array.isArray(r.facts)) throw new Error(`I can't find ${o.id || "that request"} in ${f}. It needs an id, a setting and a list of facts. example-juniper/requests.json shows two.`);
    const w = await write(b, r, (await connection("drafter")).draft); say(w.text); say(w.problems.length ? show(w.problems) : "PASS. Every fact I can see matches your claims list. Read it before you approve it."); return w.problems.some((p) => p.level === "stop") ? 1 : 0;
  },
  ready(b, o, say) { const why = stale(b, o.id); say(why ? `STOP. ${why}` : `The yes to ${o.id} still holds. A person sends it.`); return why ? 1 : 0; },
  approve(b, o, say) { const r = approve(b, { id: o.id, name: o.name, read: o.read }); say(r.again ? `${o.id} was already approved. Nothing changed.` : `${o.id} approved by ${o.name}. Now ${o.name} sends it. The kit can't. The yes runs out after ${r.until}.${r.kept ? "" : " There's no untouched first draft, so this one won't be learned from."}`); return 0; },
  score(b, o, say) { for (const s of scores(b.pairs)) say(`${monthName(s.month).padEnd(15)}${s.setting.padEnd(7)}${s.average === null ? "  -" : `${s.average}% kept`}   ${s.same} as is, ${s["light edit"]} light, ${s.rewrite} rewritten, ${s["not sent"]} not sent`); return 0; },
  ladder(b, o, say) { for (const [s, l] of Object.entries(ladders(b.pairs, b.voice))) { const m = may(l, "next"); say(`${s.padEnd(14)}${l.streak} of ${l.rules.bar} in a row sent with no change. ${m.auto ? "Spot checks." : "A person reads every one."}`); } return 0; },
  alarm(b, o, say) { const a = asks(b); for (const c of a.late) say(`PROBLEM  ${c.title}. ${c.why}`); for (const c of a.questions) say(`ASK      ${c.title} ${c.why}`); if (!a.late.length) say("Nothing is late."); return a.late.length ? 1 : 0; },
  report(b, o, say) {
    const month = o.month || [...new Set(b.pairs.map((p) => p.drafted_on.slice(0, 7)))].at(-1);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) throw new Error("There's nothing to report yet, or the month isn't written like 2026-12.");
    const l = update(b), file = path.join(o.out || b.folder, `voice-${month}.html`); fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, report(b, l, month)); say(`Made ${path.basename(file)}. Open it in your browser.`); return 0;
  },
};

const MARK = "made-by-the-demo.txt"; // it only ever clears a folder that has this in it
async function demo(root) {
  if (root !== path.join(HERE, "output") && fs.existsSync(root) && fs.readdirSync(root).length && !fs.existsSync(path.join(root, MARK))) throw new Error(`${root} already has something in it, and the demo clears its folder first. Give it a new folder.`);
  resetOutput(root); fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(path.join(root, MARK), "The demo made this folder, and clears it each time it runs.\n");
  const folder = path.join(root, "juniper"), { sent } = await import("./adapters/sent/sample.mjs"), { draft } = await import("./adapters/drafter/sample.mjs");
  fs.cpSync(path.join(HERE, "example-juniper"), folder, { recursive: true });
  const step = (n, t) => console.log(`\n${n}. ${t}`), say = (t) => console.log(String(t).split("\n").map((l) => `   ${l}`).join("\n")), on = (today) => openVoice(folder, { today, sent });
  const no = (f) => { try { f(); } catch (e) { say(e.message); return; } throw new Error("That should have been refused, and it wasn't."); };
  const [email, post] = JSON.parse(fs.readFileSync(path.join(folder, "requests.json"), "utf8"));

  step(1, "Is every line in the voice bank something Mara really said or wrote?");
  JOBS.bank(on("2026-12-02"), {}, say);
  const bankFile = path.join(folder, "voice-bank.md"), real = fs.readFileSync(bankFile, "utf8");
  fs.writeFileSync(bankFile, real.replace("\n\n## Habits", "\n| 7 | Every roll is a little hug. | Suggested by an assistant | 2026-12-02 | Posts |\n\n## Habits"));
  say("Now slip in a line that an assistant made up:"); JOBS.bank(on("2026-12-02"), {}, say); fs.writeFileSync(bankFile, real);
  step(2, "An assistant drafts an email with no rule page. This is what everybody gets");
  let b = on("2026-12-02"), w = await write(b, email, draft, { page: false }); say(w.text.split("\n")[0]); say(show(w.problems));
  step(3, "2 December. Compare eight drafts with what Mara sent, and learn from the edits");
  JOBS.compare(b, {}, say); JOBS.learn(b, {}, say);
  step(4, "The same assistant, the same question. It reads the page first, and one rule turns out to be too wide");
  w = await write(b, email, draft); say(w.text.split("\n")[0]); say(w.problems.length ? show(w.problems) : "PASS. Nothing to fix.");
  step(5, "4 January. Eight more drafts. Twice, Mara put \"cinnamon\" back, so that rule goes");
  b = on("2027-01-04"); JOBS.alarm(b, {}, say); JOBS.learn(b, {}, say);
  step(6, "Mara goes to approve the email from step 4. It was written from the old page, so it's refused");
  no(() => approve(b, { id: email.id, name: "Mara" }));
  step(7, "Draft it again from today's page. Then a person says yes, and a person sends it");
  for (const r of [email, post]) { w = await write(b, r, draft); say(`${r.id}: ${w.text.split("\n")[0]}`); if (w.problems.length) say(show(w.problems)); }
  const mine = path.join(folder, "drafts", `${email.id}.md`), good = fs.readFileSync(mine, "utf8");
  say("Now slip last year's price into the email, and let an assistant try to approve it:"); fs.writeFileSync(mine, good.replace("$24", "$22"));
  no(() => approve(b, { id: email.id, name: "Mara" })); fs.writeFileSync(mine, good); no(() => approve(b, { id: email.id, name: "Mara's assistant" }));
  no(() => approve(b, { id: email.id, name: "" }));
  JOBS.approve(b, { id: email.id, name: "Mara" }, say); let code = "";
  try { approve(b, { id: post.id, name: "Mara" }); } catch (e) { say(e.message); code = /--read (\w+)/.exec(e.message)?.[1]; }
  say("Mara reads that one line, looks at the ovens and says yes:"); JOBS.approve(b, { id: post.id, name: "Mara", read: code }, say); JOBS.approve(b, { id: email.id, name: "Mara" }, say);
  step(8, "Is it getting closer? Emails and posts are scored apart");
  b = on("2027-01-04"); const done = { ...b, pairs: b.pairs.filter((p) => p.drafted_on < "2027-01-01") };
  JOBS.score(done, {}, say); JOBS.ladder(done, {}, say);
  step(9, "What needs a person, and the month on one page");
  JOBS.alarm(done, {}, say); JOBS.report(done, { month: "2026-12", out: root }, say);
  console.log(`\nDone. Nothing was sent. Open ${path.join(path.relative(process.cwd(), root) || ".", "voice-2026-12.html")} in your browser.`);
  return 0;
}

async function main(argv) {
  const [job, ...rest] = argv, o = {};
  if (!job || job === "--help") { console.log(HELP); return job ? 0 : 2; }
  if (job === "demo") return demo(path.resolve(rest[0] || path.join(HERE, "output")));
  if (job === "reset") { resetOutput(path.join(HERE, "output"), { record: false }); console.log("Generated output cleared."); return 0; }
  if (!Object.hasOwn(JOBS, job)) throw new Error(`I don't know "${job}".\n\n${HELP}`);
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i].replace(/^--/, "");
    if (!rest[i].startsWith("--") || !["voice", "today", "setting", "id", "name", "read", "month", "out"].includes(k)) throw new Error(`I don't know the option ${rest[i]}.\n\n${HELP}`);
    if (!rest[i + 1] || rest[i + 1].startsWith("--")) throw new Error(`--${k} needs something after it.`);
    o[k] = rest[i + 1];
  }
  const now = new Date(), today = o.today || new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10), { sent } = await connection("sent");
  return JOBS[job](openVoice(o.voice || "my-voice", { today, sent }), o, console.log);
}
main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 2; });
