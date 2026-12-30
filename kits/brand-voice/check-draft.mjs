#!/usr/bin/env node
// Checks a draft for banned words, claims without proof and made-up quotes. Start with START-HERE.md.
import fs from "node:fs";
import { loadVoice, sentences, readDay } from "./lib/voice.mjs";
import { gate } from "./lib/gate.mjs";
import { toRead } from "./lib/system.mjs";

const HELP = `How to use this:

  node check-draft.mjs <draft> --voice <folder>

Try these:
  node check-draft.mjs example-juniper/drafts/before.md --voice example-juniper
  node check-draft.mjs example-juniper/drafts/after.md --voice example-juniper

The draft must be a .md or .txt file. Without --voice, it uses the folder my-voice.
Add --today 2026-12-24 to check as if it were that day.
Add --setting email (or post) to check it against what your edits taught, too.`;

function main(argv) {
  let folder = "my-voice", draft = null, day = null, setting = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--voice") folder = argv[++i];
    else if (argv[i] === "--setting") setting = argv[++i];
    else if (argv[i] === "--today") day = argv[++i];
    else if (argv[i].startsWith("--") && argv[i] !== "--help") throw new Error(`I don't know the option ${argv[i]}.\n\n${HELP}`);
    else if (!draft) draft = argv[i];
    else throw new Error("One draft at a time, please. If the file name has spaces, put it in double quotes.");
  }
  if (!draft || draft === "--help") { console.log(HELP); return draft ? 0 : 2; }
  if (argv.includes("--setting") && !setting) throw new Error("--setting needs a word after it, like email or post.");
  if (!folder) throw new Error("--voice needs a folder name after it.");
  if (!/\.(md|txt)$/i.test(draft)) throw new Error("The draft must end in .md or .txt. In Word or Google Docs, copy the words into a new plain text file.");
  if (!fs.existsSync(draft)) throw new Error(`I can't find ${draft}. Check the spelling and the folder.`);
  let voice = loadVoice(folder);
  if (setting && !voice.learned) console.log("There's no rule page yet, so your edits aren't checked. Run: node run.mjs learn\n");
  else if (setting && !voice.learned.rules.some((r) => r.setting === setting.toLowerCase())) console.log(`Your edits haven't made a rule for "${setting}" yet.\n`);
  const now = new Date();
  const today = day || voice.pretendToday || new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (!readDay(today)) throw new Error(`"${today}" isn't a date I can read. Write it like 2026-12-24.`);
  voice = loadVoice(folder, today);
  if (!day && voice.pretendToday) console.log(`(Practice. Pretending today is ${today}.)\n`);
  if (!voice.claims.length) console.log("Your claims list is empty, so every number will be flagged. Fill in claims.md.\n");

  const text = fs.readFileSync(draft, "utf8");
  if (!sentences(text).length) throw new Error(`${draft} has no text in it.`);
  const problems = gate(text, voice, today, setting);
  for (const p of problems.filter((x) => x.level !== "ask")) console.log(`${p.level === "stop" ? "FIX " : "LOOK"}  line ${p.line}\n      ${p.what}\n      ${p.fix}\n`);
  const fixes = problems.filter((p) => p.level === "stop").length;
  if (problems.some((p) => p.level === "ask")) console.log(`READ  These aren't in the claims list. Only a person can say if they're true:\n${toRead(problems)}\n`);
  const reads = problems.filter((p) => p.level === "ask").length;
  console.log(`${fixes} to fix. ${problems.length - fixes - reads} to look at. ${reads} only a person can check.`);
  if (!fixes && reads) console.log(`NOT A PASS. Nothing on your lists is wrong with it, but ${reads === 1 ? "one line isn't" : `${reads} lines aren't`} in your claims list word for word.`);
  else if (!fixes) console.log("PASS. Every fact I can see matches your claims list. Now read it out loud. A script can't hear whether it sounds like you.");
  return fixes ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch (e) { console.error(e.message); process.exitCode = 2; }
