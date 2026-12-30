#!/usr/bin/env node
// The company brain: checks pages, answers with a source, sits an exam, takes in what you heard. Start with START-HERE.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as B from "./lib/brain.mjs";
import { report } from "./lib/report.mjs";
import { runDay } from "./lib/day.mjs";
import { readRows } from "./lib/rows.mjs";
import { carefulLine, loadFolder, todayFor, check, blocked, buildIndex, search, quiz, bundle, parseDate, needsYes, isHeld, recordYes, oddNumber, secretIn, INDEX } from "./lib/kb.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `How to use this:

  node kb.mjs demo                         one made-up day at Juniper Bakery, start to finish

Your pages:
  node kb.mjs check  <folder>              find stale pages, broken links and facts that disagree
  node kb.mjs ask    <folder> "question"   find the page and heading that answer a question
  node kb.mjs quiz   <folder>              run every question in questions.md and count the passes
  node kb.mjs index  <folder>              write INDEX.md, a list of every page
  node kb.mjs bundle <folder>              put the pages in one file to upload to an assistant

The brain:
  node kb.mjs answer  <folder> "question"  one answer with its source, or "Not in the brain."
  node kb.mjs exam    <folder>             mark finding the page and giving the answer, apart
  node kb.mjs capture <folder> heard.json  test what you heard, and put it up for a yes
  node kb.mjs seen    <folder> h1 h2 --name Mara      Mara read these, and nothing in them is private
  node kb.mjs seen    <folder> prices.md --name Mara  Mara read this page, every word. It can go in the upload
  node kb.mjs wanted  <folder> "question" --name Mara Mara read this question. It can show as a page to write
  node kb.mjs say     <folder> h1 yes --name Mara     file it. Or: no, or: edit "better words"
  node kb.mjs enact   <folder> rule-1      show a proposed rule, and check whether a person has put it on its page
  node kb.mjs undo    <folder> "prices.md > Bread" --name Mara     put back what the last change replaced
  node kb.mjs alarm   <folder>             what's overdue. Exits 1 when something is
  node kb.mjs report  <folder>             write brain-report.html

Extras:
  --today 2026-12-24    check as if it were this day
  --list heard.json     the list the item came from, if it has moved
  --answers file.csv    mark some other assistant's exam: columns question, answer, source
  --sheet               print the exam questions, without the answers, to paste into an assistant
  --anyway              bundle even though the check found problems (never works for passwords)

Try this first:  node kb.mjs demo`;

async function main(argv) {
  const flags = {};
  const plain = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--today") flags.today = argv[++i] || "missing";
    else if (["--name", "--answers", "--list"].includes(argv[i])) { flags[argv[i].slice(2)] = argv[++i]; if (!argv[i]) throw new Error("--name, --answers and --list need something after them."); }
    else if (argv[i] === "--sheet") flags.sheet = true;
    else if (argv[i] === "--managers") throw new Error("There's no switch for managers' pages. I can't check who is asking, so a switch would open them for anyone. Keep those pages in a folder only managers can open, and ask there.");
    else if (argv[i] === "--replace") flags.replace = true;
    else if (argv[i] === "--anyway") flags.anyway = true;
    else if (argv[i].startsWith("--") && argv[i] !== "--help") throw new Error(`I don't know the option ${argv[i]}. Run node kb.mjs to see the choices.`);
    else plain.push(argv[i]);
  }
  const [command, folder, ...rest] = plain;
  if (!command || command === "--help" || command === "help") { console.log(HELP); return 0; }
  if (command === "demo") return demo();
  const brain = ["answer", "exam", "capture", "seen", "wanted", "say", "enact", "undo", "alarm", "report"].includes(command);
  if (!brain && !["check", "ask", "quiz", "index", "bundle"].includes(command)) { console.error(`I don't know "${command}".\n\n${HELP}`); return 2; }
  if (!folder) { console.error(`Which folder? For example: node kb.mjs ${command} example`); return 2; }

  const kb = loadFolder(folder);
  const today = todayFor(kb, flags.today);
  if (kb.settings.pretend_today && !flags.today) console.log(`(Practice folder. Pretending today is ${kb.settings.pretend_today}. Delete pretend_today from kb.json to use the real date.)\n`);

  // A new yes at the top of a rules page is fingerprinted now, so its words can't change under it later.
  if (!brain) for (const p of recordYes(kb, today)) console.log(`Noted: ${p.meta.enacted_by} said yes to ${p.file} on ${p.meta.enacted_on}. If its words change, it stops being used.\n`);
  if (brain) return theBrain(command, folder, kb, today, rest, flags);

  if (command === "check") {
    const problems = check(kb, today);
    for (const p of problems) console.log(`${{ stop: "FIX ", look: "LOOK", secret: "FIX " }[p.level]}  ${p.file}, line ${p.line}\n      ${p.what}\n      ${p.fix}\n`);
    const labels = kb.settings.readers === "managers" ? 0 : kb.pages.filter((p) => p.meta.who_can_read === "managers").length;
    if (labels) console.log(`NOTE  ${labels} ${labels === 1 ? "page is" : "pages are"} marked for managers in a folder that other people may open. The mark keeps ${labels === 1 ? "it" : "them"} out of answers, the index and the upload. It isn't a lock. Move ${labels === 1 ? "it" : "them"} to a folder only managers can open.\n`);
    const unread = kb.pages.filter((p) => p.meta.status === "current" && p.meta.who_can_read === "everyone" && !isHeld(kb, p, today) && needsYes(kb, p, today));
    if (unread.length) console.log(`NOTE  No named person has read these since they last changed, so they stay out of the upload: ${unread.map((p) => p.file).join(", ")}. Somebody reads each one, every word, looking for codes and anything private. Then use seen.\n`);
    if (!kb.settings.careful) console.log("NOTE  Nobody has listed the topics where a wrong answer hurts someone. Add careful to kb.json, like the example does.\n");
    const fixes = problems.filter((p) => p.level !== "look").length;
    console.log(`${kb.pages.length} pages checked. ${fixes} to fix. ${problems.length - fixes} to look at.`);
    if (!fixes) console.log("PASS. This checks dates, links, the facts you listed, and that each rules page still has the words somebody said yes to. It can't tell you whether a page is true, whether a code or something private is on it in plain words, or whether two pages clash in different words. A person has to read for those.");
    return fixes ? 1 : 0;
  }

  if (command === "ask") {
    const question = rest.join(" ").trim();
    if (!question) { console.error(`Put your question in double quotes: node kb.mjs ask ${folder} "When do we close?"`); return 2; }
    const all = search(kb, question, { readers: kb.settings.readers || "everyone" }), hits = all.filter((h) => !isHeld(kb, h.page, today) && !secretIn(h.text) && !carefulLine(kb, h.page, `${h.heading}\n${h.text}`, today)?.why), care = all.map((h) => carefulLine(kb, h.page, `${h.heading}\n${h.text}`, today)).find((c) => c?.why);
    if (care) console.log(`There's a line that touches ${care.topic}. ${care.why}, so I haven't shown it. ${care.who} decides.\n`);
    else if (all.length > hits.length) console.log("There's a page about it that nobody's yes covers now, or that has a code on it, so I haven't shown it. Ask the person who decides.\n");
    if (!hits.length && care) return 1;
    if (!hits.length) {
      console.log("Not in the files.\nNo page matches enough of the words in your question. Try other words. If the answer should be here, ask the person who knows and add a page.");
      return 1;
    }
    hits.forEach((h, i) => {
      const stale = parseDate(h.page.meta.review_by) < today ? "  STALE, check with the owner first." : "", c = carefulLine(kb, h.page, `${h.heading}\n${h.text}`, today), decides = c ? `\n   This touches ${c.topic}. ${c.who} decides.` : "", unread = needsYes(kb, h.page, today) ? "\n   Nobody has read this page since it last changed. Check with the owner first." : "";
      console.log(`${i + 1}. ${h.file} > ${h.heading} (line ${h.line})\n   Owner: ${h.page.meta.owner}. Updated ${h.page.meta.updated}.${stale}${unread}${decides}\n${h.text.split("\n").filter((l) => l.trim()).slice(0, 8).map((l) => `   | ${l}`).join("\n")}\n`);
    });
    console.log("These are the closest pages, word for word. They may not answer it. Read them before you answer anyone.");
    return 0;
  }

  if (command === "quiz") {
    const results = quiz(kb);
    if (!results.length) { console.error("questions.md has no questions filled in yet."); return 1; }
    for (const r of results) console.log(`${r.pass ? "pass" : "MISS"}  ${r.question}\n      expected ${r.expected}, got ${r.got}`);
    const passed = results.filter((r) => r.pass).length;
    console.log(`\n${passed} of ${results.length} questions found the right page.`);
    return passed === results.length ? 0 : 1;
  }

  if (command === "index") {
    const out = path.join(folder, INDEX);
    fs.writeFileSync(out, buildIndex(kb, today));
    console.log(`Wrote ${out}. It lists ${kb.pages.filter((p) => p.meta.status !== "retired").length} pages.`);
    return 0;
  }

  const problems = check(kb, today);
  if (problems.some((p) => p.level === "secret")) { console.error("Stopped. A page holds what looks like a password, key or private number. Run check to see where, and take it out."); return 1; }
  if (blocked(problems) && !flags.anyway) { console.error("Stopped. The check found problems, and an assistant would repeat them. Run check and fix them, or add --anyway."); return 1; }
  const { text, pages, left } = bundle(kb, today);
  if (!pages.length) { console.error("Nothing to bundle. A page goes in when it's marked current, everyone may read it, and a named person has read its exact words. Run check to see which are waiting."); return 1; }
  fs.mkdirSync("upload", { recursive: true });
  const out = path.join("upload", `${path.basename(path.resolve(folder))}.md`);
  fs.writeFileSync(out, text);
  console.log(`Wrote ${out} with ${pages.length} pages.`);
  console.log("Read it before you upload it. No check can spot a private story about a person, or a code in plain words.");
  if (left.length) console.log(`Left out: ${left.map((p) => `${p.file} (${p.meta.status !== "current" ? p.meta.status : p.meta.who_can_read !== "everyone" ? p.meta.who_can_read : needsYes(kb, p, today) ? "no named person has read these exact words" : p.lines.some(secretIn) ? "it has a code on it" : "late or unchecked, on a topic that can hurt someone"})`).join(", ")}`);
  return 0;
}

async function theBrain(command, folder, kb, today, rest, flags) {
  const log = B.openLog(folder), held = B.heldRules(kb, log, today);
  // The words of anything unread live in the owner's list, not in the log. This finds the list again.
  const listed = () => { const f = flags.list || (log.list && path.join(folder, log.list)); if (!f || !fs.existsSync(f)) return []; try { const x = JSON.parse(fs.readFileSync(f, "utf8")); return Array.isArray(x) ? x : []; } catch { return []; } };
  if (command === "answer") {
    const q = rest.join(" ").trim(); if (!q) { console.error(`Put your question in double quotes: node kb.mjs answer ${folder} "When do we close?"`); return 2; }
    const a = B.answer(kb, q, today, { held, readers: kb.settings.readers || "everyone" }); B.noteAsked(log, q, a, today); B.saveLog(folder, log);
    console.log(a.file === "nothing" ? `${a.text} Ask ${a.ask}.\n${a.why}${a.careful ? "" : " I've counted it, and kept none of the words. If it's about the business and not about anybody, tell the owner. They can add it to the pages to write."}` : `${a.text}\nSource: ${a.source}${a.rest ? `\nThe rest of that section: ${a.rest}` : ""}${a.notes.map((n) => `\n${n}`).join("")}`); return a.file === "nothing" ? 1 : 0;
  }
  if (command === "exam") {
    if (flags.sheet) { console.log(["Answer each question from the pages only. Give me a table with three columns: question, answer, source.", "Write the source as file.md > Heading. If the pages don't answer it, write: Not in the brain.", "", ...B.readExam(kb).map((r) => r.question)].join("\n")); return 0; }
    const rows = B.exam(kb, today, flags.answers ? readRows(flags.answers, ["question", "answer", "source"]) : null), e = B.writeExam(log, rows, today, flags.answers ? path.basename(flags.answers) : ""); B.saveLog(folder, log);
    printExam(e); return e.all.right === e.all.of ? 0 : 1;
  }
  if (command === "capture") {
    if (!rest[0]) throw new Error("Which file? For example: node kb.mjs capture my-knowledge-base heard.json");
    let items; try { items = JSON.parse(fs.readFileSync(rest[0], "utf8")); } catch (e) { throw new Error(`I can't read ${rest[0]}: ${e.message}`); }
    if (!Array.isArray(items)) throw new Error(`${rest[0]} should be a list, starting with [ and ending with ].`);
    log.list = path.relative(folder, rest[0]);
    for (const r of B.capture(folder, log, items, today)) console.log(`${r.id.padEnd(5)} ${r.did.padEnd(13)} ${r.why}${r.did === "known" ? " If this one changes it, use a new id and a heading that says what's new." : ""}${r.lost ? `\n      It would take off the page: ${r.lost.join(" / ")}` : ""}`);
    B.saveLog(folder, log); console.log("\nA person reads each one before anything else happens. Until then the log and the report hold no words from it, because no check can spot a private story.\nThe words are still in your list. Delete anything private from there yourself."); return 0;
  }
  if (command === "wanted") { B.clearQuestions(folder, log, { who: flags.name, questions: rest }); B.saveLog(folder, log); console.log("It's on the list of pages to write."); return 0; }
  if (command === "seen" && rest.some((x) => x.endsWith(".md"))) {
    B.pagesRead(folder, { who: flags.name, files: rest }, today);
    for (const p of kb.pages.filter((x) => rest.includes(x.file))) p.lines.forEach((l, i) => { if (i >= p.bodyStart && oddNumber(l)) console.log(`LOOK AGAIN  ${p.file}, line ${i + 1}: this number isn't a price, a date, a time or a count.`); });
    console.log(`${rest.join(", ")}: read by ${flags.name}. If a word changes, it needs reading again.`); return 0;
  }
  if (command === "seen") { B.markRead(folder, log, { who: flags.name, ids: rest }, today, listed()); B.saveLog(folder, log); console.log(`${rest.length} marked as read by ${flags.name}. Their words can now show in the report.`); return 0; }
  if (command === "undo") { B.undo(folder, log, { address: rest.join(" "), who: flags.name }, today); B.saveLog(folder, log); console.log(`The older words are back at ${rest.join(" ")}.`); return 0; }
  if (command === "say" && /^rule-/.test(rest[0] || "")) { if (rest[1] !== "no") throw new Error("A rule isn't turned on with a yes. A person puts it on its page by hand. See enact."); B.enact(folder, log, rest[0], { who: flags.name, yes: false, reason: rest.slice(2).join(" ") }, today); B.saveLog(folder, log); console.log(`${rest[0]} is turned down.`); return 0; }
  if (command === "say") { const [item, what, ...text] = rest, r = B.answerCard(folder, log, { item, what, text: text.join(" "), reason: text.join(" "), who: flags.name, replace: flags.replace }, today, listed()); B.saveLog(folder, log); console.log(r.nothing || (r.address ? `Written: ${r.address}` : `${item} is marked "${r.did}".`)); return 0; }
  if (command === "enact") {
    // No command turns a rule on. A program can fake a keyboard and type a name, so the only way in is a person's hand on the page.
    const p = log.proposals.find((x) => x.id === rest[0]), i = p && B.wordsOf(log, p.item, listed());
    if (p && B.closeByHand(folder, log, p.id, today, listed())) { B.saveLog(folder, log); console.log(p.state === "on" ? `${p.id} is on. ${p.by} put it on ${p.file}.` : `${p.id} is ${p.state}.`); return 0; }
    throw new Error(`A person has to turn a rule on, by hand. No command does it. ${p ? `They open ${p.file} and put this in:\n\n## ${i.heading}\n\n${i.text}\n\nThen, at the top of the page, they write their own name after enacted_by: and today's date after enacted_on:.` : "Propose it first with capture."}`);
  }
  if (command === "alarm") { const a = B.alarms(folder, log, today); B.saveLog(folder, log); for (const x of a) console.log(`${x.who}: ${x.what}`); console.log(a.length ? `\n${a.length} for somebody to look at.` : "Nothing is overdue."); return a.length ? 1 : 0; }
  const out = path.join(folder, "brain-report.html"); fs.writeFileSync(out, report(folder, log, today)); B.saveLog(folder, log); console.log(`Wrote ${out}. Open it in a browser.`); return 0;
}

function printExam(e) {
  for (const r of e.rows.filter((x) => x.why)) console.log(`${r.foundPage ? "page ok " : "NO PAGE "} ${r.rightAnswer ? "right" : "WRONG"}  ${r.question}\n      It said: ${r.got || "(nothing)"}\n      ${r.why}${r.set === "fresh" ? " (fresh, so don't fix the page for this one)" : ` ${r.fix}`}`);
  console.log(`\nFound the right page:  ${e.all.found} of ${e.all.of}\nGave the right answer: ${e.all.right} of ${e.all.of}`);
  if (e.fresh.of) console.log(`Fresh questions only:  ${e.fresh.found} found, ${e.fresh.right} right, of ${e.fresh.of}`);
}

function demo() {
  const d = runDay(HERE, path.join(HERE, "out")), file = path.join(HERE, "out", "brain-report.html"), [a, b] = d.log.exams, count = (x) => Object.values(d.log.heard).filter((h) => h.did === x).length;
  fs.writeFileSync(file, report(d.folder, d.log, d.today, "Juniper Bakery: the brain", { all: true }));
  if (d.again) console.log("This day has already run, so nothing was done twice. Delete the out folder to start it over.\n");
  console.log(`(Practice. A made-up day at Juniper Bakery, 4 January 2027, on a copy of example/.)

People asked it ${d.log.asked.length} things. ${d.log.asked.filter((x) => x.found).length} answered with a source, ${d.log.asked.filter((x) => !x.found).length} not in the brain.
It heard ${Object.keys(d.log.heard).length} things. ${count("filed")} filed after Mara said yes, ${count("known")} already there, ${count("dropped")} not kept, ${count("ask")} to ask about.

                          before the fixes   after
  Found the right page       ${String(a.all.found).padStart(2)} of ${a.all.of}         ${b.all.found} of ${b.all.of}
  Gave the right answer      ${String(a.all.right).padStart(2)} of ${a.all.of}         ${b.all.right} of ${b.all.of}
  Right, fresh ones only      ${a.fresh.right} of ${a.fresh.of}           ${b.fresh.right} of ${b.fresh.of}

Open ${path.relative(".", file)} in a browser.`);
  return 0;
}

try { process.exitCode = await main(process.argv.slice(2)); }
catch (e) { console.error(e.message); process.exitCode = 2; }
