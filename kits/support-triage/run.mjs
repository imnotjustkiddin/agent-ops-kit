#!/usr/bin/env node
// Runs the whole support desk. Start with START-HERE.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDesk, save, tick, cards, threadState, health, at, show } from "./lib/desk.mjs";
import { cleanFolder } from "./lib/private.mjs";
import { unread } from "./lib/reading.mjs";
import { report, numbersFor } from "./lib/report.mjs";
import { clip } from "./lib/threads.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `How to use this:

  node run.mjs demo                    a made-up week at Wickerby Kettle Co., start to finish
  node run.mjs unread --desk my-desk   the messages nobody has read yet, for readings.csv
  node run.mjs tick --desk my-desk     one pass over your own folder (run it every 15 minutes)
  node run.mjs clean --desk my-desk    take card numbers and unused columns out of your files
  node run.mjs report --desk my-desk   write the report again
  node run.mjs thread W07              everything that happened in one conversation
  node run.mjs health --desk my-desk   is the desk still running? Exits 1 if it stopped

Extras:
  --now "2026-12-10 09:00"   pretend it's this time
  --out my-out               write the results in another folder

The front half has its own tools. Run node triage.mjs to see them.`;

// The sample week runs from Monday 08:00 to the next Monday 10:00.
const FROM = "2026-12-07 08:00", TO = "2026-12-14 10:00";

export function demo(d) {
  const every = (d.policy.check_every_minutes ?? 15) * 60000, before = d.state.seen.length;
  if (!d.state.runs.last) for (let t = at(FROM); t <= at(TO); t += every) tick(d, t);
  else tick(d, at(TO));
  return d.state.seen.length - before;
}

function write(d, now) {
  save(d);
  const c = cards(d, now), file = path.join(d.out, "desk-report.html");
  fs.writeFileSync(file, report(d, now, d.policy.company || "Our company"));
  fs.writeFileSync(path.join(d.out, "to-send.md"), ["# Replies waiting for a person", "", "Nothing here has been sent. Copy a reply into your inbox, change what's wrong, and send it yourself.", "", ...c.customers.flatMap((k) => [`## ${k.id.slice(5)}. ${k.title}`, "", `They wrote: ${clip(k.said)}${k.about ? ` (${k.about})` : ""}`, "", ...(k.sofar.length ? ["Before that:", "", ...k.sofar.map((x) => `- ${x}`), ""] : []), `Answer by ${k.expires}. ${k.why}`, "", k.draft ? `~~~\n${k.draft}\n~~~` : `No draft. ${k.recommend}`, ""]), ...c.glance.flatMap((k) => [`## ${k.title}`, "", `${k.why} By ${k.expires}.`, "", ...k.messages.map((m) => `- ${m.id}, ${m.name}, "${m.subject}": ${m.body.replace(/\s+/g, " ").slice(0, 160)}`), ""])].join("\n"));
  return file;
}

function main(argv) {
  const flags = {}, plain = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--") && argv[i] !== "--help") {
      const k = argv[i].slice(2); if (!["desk", "out", "now"].includes(k)) throw new Error(`I don't know the option --${k}. Run node run.mjs to see the choices.`);
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`--${k} needs something after it.`);
      flags[k] = argv[++i];
    } else plain.push(argv[i]);
  }
  const [command, item] = plain;
  if (!command || ["--help", "help"].includes(command)) { console.log(HELP); return 0; }
  if (!["demo", "unread", "tick", "clean", "report", "thread", "health"].includes(command)) { console.error(`I don't know "${command}".\n\n${HELP}`); return 2; }
  const sample = command === "demo" || !flags.desk;
  if (["unread", "tick", "clean"].includes(command) && !flags.desk) throw new Error(command + " needs your own folder: node run.mjs tick --desk my-desk. To see the sample week, run node run.mjs demo.");
  const desk = sample ? path.join(HERE, "week") : flags.desk, out = flags.out || path.join(sample ? path.join(HERE, "out") : desk, sample ? "week" : "out");
  // The owner's folder is a working copy, so card numbers are taken out of the files too, not only skipped.
  const cleaned = ["clean", "unread", "tick"].includes(command) ? cleanFolder(desk, { columns: command === "clean" }) : [];
  for (const line of cleaned) (command === "unread" ? console.error : console.log)(line);
  if (command === "clean") { console.log(cleaned.length ? "Your original export still has them. Delete it when you're done." : "Nothing to take out."); return 0; }
  const d = openDesk({ kit: HERE, desk, out }), local = new Date();
  const now = flags.now ? at(flags.now) : sample ? at(TO) : at(new Date(local - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", " "));
  const rel = (f) => path.relative(".", f);

  if (command === "unread") { console.log(unread(d.messages.filter((m) => !d.state.seen.includes(m.id)), d.readings).join("\n") || "Everything has been read."); return 0; }
  if (command === "health") { const x = health(d, now); console.log(x.say); return x.ok ? 0 : 1; }
  if (command === "thread") {
    const t = Object.values(d.state.threads).find((x) => x.id === item || x.events.some((e) => e.message === item));
    if (!t) throw new Error(d.state.seen.length ? `There's no conversation "${item || ""}".` : "Nothing has run yet. Start with node run.mjs demo.");
    const st = threadState(d, t, now); console.log(`${t.id}  ${t.name}: ${t.subject}\n${t.kind}, ${st.state === "waiting on them" && st.check ? "replied, is this one done?" : st.state}${st.how ? `. ${st.how}` : ""}${st.reopened ? "  Came back after we answered." : ""}\n`);
    for (const e of t.events) {
      console.log(`${e.at}  ${e.dir === "in" ? `${t.name} wrote` : `${e.who} sent ${{ ack: "a we've-got-it", ask: "a question", answer: "an answer" }[e.does]}`}\n    ${e.body.replace(/\s*\n\s*/g, " ")}`);
      const w = t.work.find((x) => x.message === e.message); if (!w) continue;
      for (const c of w.caught) console.log(`    check sent back a draft: ${c.why.join(" ")}`);
      if (w.draft) console.log(`    draft${w.from.length ? ` from ${w.from.join(", ")}` : ", a fixed reply"}: ${w.did || "waiting"}`);
      if (w.note) console.log(`    ${w.note}`);
      for (const l of w.learned || []) console.log(`    learned: ${l.say}`);
    }
    return 0;
  }
  if (command === "report") { if (!d.state.runs.last) throw new Error("Nothing has run yet, so there's nothing to report."); console.log(`Wrote ${rel(write(d, now))}`); return 0; }
  if (command === "tick") {
    const before = d.state.seen.length, r = tick(d, now), f = write(d, now), blind = unread(d.messages.filter((m) => d.state.seen.indexOf(m.id) >= before), d.readings).length;
    if (blind) console.log(`${blind} of the new messages had no reading, so a person reads ${blind === 1 ? "it" : "them"} within the hour. Run unread first next time.`);
    console.log(r.state === "not_run" ? "Nothing new. No work done, and nothing spent." : `${r.did.length} new things handled. ${r.needs.length} for a person to look at. Open ${rel(f)}`);
    return 0;
  }
  const fresh = demo(d), f = write(d, now), N = numbersFor(d, now), s = d.state;
  if (!fresh) console.log("This week has already run, so nothing was done twice. Delete out/week to start it over.\n");
  console.log(`(Practice. A made-up week, ${FROM} to ${TO}.)\n
The desk looked ${s.runs.count} times. ${s.runs.empty} found nothing new and stopped there.

  ${String(N.conversations).padStart(2)} conversations, from ${s.seen.length} messages
  ${String(N.drafted).padStart(2)} drafts: ${N.same} sent as written, ${N.edited} edited, ${N.skipped} turned down, ${N.drafted - N.same - N.edited - N.skipped} still waiting
  ${String(N.caught).padStart(2)} sent back by the check, ${N.held} of them left for a person to write
  ${String(s.alarms.length).padStart(2)} alarms: ${s.alarms.filter((a) => a.level === "safety").length} for safety, ${N.late} for a customer kept waiting
  ${String(s.book.rules.length).padStart(2)} wording rule learned from the same edit made twice
  ${String(s.gaps.filter((g) => g.asked.length > 1).length).padStart(2)} missing article found from questions nobody could answer
  ${String(N.reopened).padStart(2)} came back after we answered

Now: ${N.open + N.us + N.check} waiting on us, ${N.them} waiting on them, ${N.solved} solved.
Nothing was sent. Open ${rel(f)} in a browser.
Then read one whole story:  node run.mjs thread W07`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
