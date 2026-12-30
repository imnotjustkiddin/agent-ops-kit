#!/usr/bin/env node
import { resetOutput } from "./output-safety.mjs";
// Runs a creator campaign's sheets as one system. Start with: node run.mjs demo
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCampaign, checkCampaign, verdict } from "./lib/sheets.mjs";
import { loadChain, checkChain, readyToPay, dueBy, usd, cents, nameOf, isDay } from "./lib/chain.mjs";
import { checkPages, notSeen, toRead } from "./lib/pages.mjs";
import { swappedFiles, fingerprint, checkedFacts, partOf, captionsBeside } from "./lib/trust.mjs";
import { readCut } from "./lib/cut.mjs";
import { todayList } from "./lib/today.mjs";
import { decide, startNext } from "./lib/next.mjs";
import { report } from "./lib/report.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `  node run.mjs demo                               Loop's whole campaign, from casting to the next one
  node run.mjs reset                              delete output/

  node run.mjs check my-campaign                  the sums, and one id through every sheet
  node run.mjs today my-campaign --date 2027-02-17   what to do, and what's late
  node run.mjs cut my-campaign --id A1 --file cuts/video.mp4 --captions captions.txt   read a cut before a person does
  node run.mjs payouts my-campaign                who can be paid, and who can't yet
  node run.mjs report my-campaign                 the campaign on one page
  node run.mjs decide my-campaign --id D1 --name You --on 2027-03-15
  node run.mjs next my-campaign --to my-next      start the next one from what you learned`;

// Looking back at an earlier day, later counts haven't happened, and the spending column has no dates, so it can't be used.
const sums = (f, o) => { const c = loadCampaign(f), results = o.counts(f), late = o.date && results.rows.some((r) => r.date > o.date); return checkCampaign(late ? { ...c, results: { ...results, rows: results.rows.filter((r) => r.week !== "TOTAL").map((r) => (r.date > o.date ? { ...r, ...Object.fromEntries(results.header.filter((h) => !["week", "date", "target"].includes(h)).map((h) => [h, ""])) } : r)) }, budget: { ...c.budget, rows: c.budget.rows.map((r) => ({ ...r, actual: "" })) } } : { ...c, results }); };
async function counts() {
  const pick = JSON.parse(fs.readFileSync(path.join(HERE, "connections.json"), "utf8")).bookings;
  if (!["sample", "connect-here"].includes(pick)) throw new Error(`connections.json says "${pick}". Use sample or connect-here.`);
  return (await import(`./adapters/bookings/${pick}.mjs`)).weeklyCounts;
}
const now = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

const JOBS = {
  check(f, o, say) {
    const c = loadChain(f, o.date ? { ...o, asOf: o.date } : o), { problems, people, fees, paid, line } = checkChain(c), s = sums(f, o), files = swappedFiles(c), all = [...s.problems, ...problems, ...[...files.bad, ...files.unseen].filter(([, t]) => !problems.some((p) => p.includes(t))).map(([a, t]) => `09-approval-log.csv, row ${a.row}: ${t}`), ...checkPages(c, s)];
    for (const p of all) say(`FIX   ${p}`); const rest = () => { for (const t of notSeen(c)) say(`ASK   ${t}`); if (!o.short && !o.brief) for (const t of toRead(c)) say(`READ  ${t}`); }; if (all.length) { say(`${all.length} to fix.`); if (!o.short) rest(); return 1; }
    say(`PASS. ${people.length} creators, ${people.map((p) => `${p} ${nameOf(c, p)}`).join(" and ")}, each with one id on every sheet.`); say(`Fees agreed ${usd(fees)}, budgeted ${usd(line)}, paid ${usd(paid)}.`); rest(); return 0;
  },
  today(f, o, say) {
    const day = o.date || now(), t = todayList(loadChain(f, { ...o, asOf: day }), day);
    for (const c of t.show) say(`${c.kind === "problem" ? "LATE " : "DO   "} ${c.title}. ${c.why}`); for (const w of t.wait) say(`WAIT  ${w}`); if (t.more.length) say(`And ${t.more.length} more after these.`); if (!t.show.length && !t.wait.length) say("Nothing today."); say(`I looked at the sheets as they stood on ${day}.${t.late.length ? "" : " Nothing is late."}`); return t.late.length ? 1 : 0;
  },
  cut(f, o, say) {
    const file = [path.join(f, o.file || ""), o.file || ""].find((p) => o.file && fs.existsSync(p) && fs.statSync(p).isFile()); if (!file) throw new Error("Add --file and the video that was sent."); const c = loadChain(f), a = c.approvals.find((x) => x.id === o.id); if (!a) throw new Error(`I can't find ${o.id || "(no --id)"} in 09-approval-log.csv. Give the cut a row first.`);
    const mark = fingerprint(file), beside = captionsBeside(file, c.approvals.filter((x) => x !== a).map((x) => path.basename(x.file || ""))), caps = o.captions ? [path.join(f, o.captions), o.captions].find((p) => fs.existsSync(p)) : /\.(txt|md|srt|vtt)$/i.test(file) ? file : beside[0];
    say(`${a.id}, ${a.piece}, version ${a.version || "(not written down)"}. Fingerprint ${mark}.${a.fingerprint && a.fingerprint !== mark ? ` The log says ${a.fingerprint}, so this is a different file.` : ""}`);
    if (!caps) { say("ASK   I can't watch or hear a video, so nobody has read what it claims. Ask the creator for the captions with times."); return 1; }
    if (caps !== file) { const w = fingerprint(caps); say(`Captions ${path.basename(caps)}. Fingerprint ${w}, which goes under words_fingerprint.${a.words_fingerprint && a.words_fingerprint !== w ? ` The log says ${a.words_fingerprint}, so the captions changed.` : ""}${beside.includes(caps) ? "" : " Save them beside the video with the same name, or nobody can check them later."}`); if (beside.length > 1) say(`There are ${beside.length} caption files beside this video: ${beside.map((x) => path.basename(x)).join(", ")}. I only read one. Keep the one that goes up.`); }
    const post = c.posts.find((p) => p.post_id === a.post_id), day = [o.date || a.received || now(), post?.posted || post?.due || ""].sort().at(-1), r = readCut(fs.readFileSync(caps, "utf8"), checkedFacts(c), day, partOf(a)); if (r.label) say(`FIX   ${r.label}`);
    for (const l of r.lines) say(l.fact ? `OK    ${l.fact}  "${l.text}"` : l.ask ? `ASK   "${l.text}" ${l.ask}` : l.label ? `LABEL "${l.text}"` : l.talk ? `OK    "${l.text}"` : `STORY "${l.text}"`);
    if (r.reads.length) say(`One question for the ${r.reads.length === 1 ? "STORY line" : `${r.reads.length} STORY lines`}: did it really happen like that, and does any of it promise something? I can't tell.`);
    say(`${r.asks.length} ${r.asks.length === 1 ? "line needs" : "lines need"} a person. This isn't a yes. A person ${{ video: "watches the video", frames: "looks at every frame", text: "reads it" }[partOf(a)]}, then gives one.`); return r.asks.length || r.reads.length || r.label ? 1 : 0;
  },
  payouts(f, o, say) {
    const c = loadChain(f, o.date ? { ...o, asOf: o.date } : o); let left = 0;
    for (const y of c.payouts) { const no = readyToPay(c, y), sum = usd(cents(y.amount)); if (!y.paid_on) left += cents(y.amount); say(`${y.paid_on ? "PAID " : no ? "HOLD " : "READY"} ${y.pay_id}  ${sum.padStart(6)}  ${nameOf(c, y.creator_id)}, ${y.for.toLowerCase()}. ${y.paid_on ? `${y.paid_by}, ${y.paid_on}` : no || `Due by ${y.due}. ${dueBy(c, y)?.unclear ? "I can't match that day to pay_plan, so read the signed deal first. " : ""}A person pays it.`}`); }
    say(`Still to pay: ${usd(left)}. This kit can't pay anyone.`); return 0;
  },
  report(f, o, say) {
    const day = o.date || now(), c = loadChain(f, o.date ? { ...o, asOf: day } : o), out = path.join(o.out || f, "campaign.html"); fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, report(c, sums(f, o), [...checkChain(c).problems, ...checkPages(c, sums(f, o))], day, o.title || path.basename(path.resolve(f)))); say(`Made ${path.basename(out)}. Open it in your browser.`); return 0;
  },
  decide(f, o, say) { const r = decide(f, { id: o.id, name: o.name, on: o.on }); say(r.again ? `${o.id} was already decided. Nothing changed.` : `${o.id}: ${r.d.decision} ${r.d.about}. ${o.name}, ${o.on}.`); return 0; },
  next(f, o, say) { if (!o.to) throw new Error("Add --to and a name for the new folder."); const r = startNext(f, o.to, path.join(HERE, "blank"), o.counts); say(`Made ${path.basename(o.to)}. The casting list starts from last time:`); for (const x of r.rows) say(`  ${x.creator_id}  ${x.creator.padEnd(14)}${x.last_time}`); if (r.note) say(r.note); if (r.happened.length) { say("Went wrong last time, and can't be undone. Plan for it:"); for (const x of r.happened) say(`  ${x}`); } say("Score them all again. A good result last time isn't a promise."); return 0; },
};

const MARK = "made-by-the-demo.txt"; // it only ever clears a folder that has this in it
function demo(root, countsFrom) {
  if (root !== path.join(HERE, "output") && fs.existsSync(root) && fs.readdirSync(root).length && !fs.existsSync(path.join(root, MARK))) throw new Error(`${root} already has something in it, and the demo clears its folder first. Give it a new folder.`);
  resetOutput(root); const f = path.join(root, "campus-ride"); fs.cpSync(path.join(HERE, "loop-example"), f, { recursive: true }); fs.cpSync(path.join(HERE, "practice-cuts"), path.join(f, "cuts"), { recursive: true });
  fs.writeFileSync(path.join(root, MARK), "The demo made this folder, and clears it each time it runs.\n");
  const step = (n, t) => console.log(`\n${n}. ${t}`), say = (t) => console.log(`   ${t}`), o = { counts: countsFrom, short: true };
  const broken = (file, a, b, then) => { const p = path.join(f, file), was = fs.readFileSync(p, "utf8"); if (!was.includes(a)) throw new Error(`The demo expected "${a}" in ${file}.`); fs.writeFileSync(p, was.replace(a, b)); then(); fs.writeFileSync(p, was); };
  const no = (fn) => { try { fn(); } catch (e) { say(e.message); return; } throw new Error("That should have been refused, and it wasn't."); };
  step(1, "Will it pay? Do the sums add up, and does one id run through every sheet?"); say(verdict(sums(f, o))); JOBS.check(f, { ...o, short: false, brief: true }, say);
  step(2, "16 January. Ten days before the first video. What needs a person?"); JOBS.today(f, { ...o, date: "2027-01-16" }, say);
  step(3, "17 February. Nia's second video went up yesterday. Priya's hasn't. Who can be paid?"); JOBS.payouts(f, { ...o, date: "2027-02-17" }, say); JOBS.today(f, { ...o, date: "2027-02-17" }, say);
  step(4, "Break it. Give Nia's second video the approval that said no"); broken("11-posts.csv", "P3,C1,K1,A5", "P3,C1,K1,A1", () => JOBS.check(f, o, say));
  step(5, "Break it again. Pay Priya $950 for a $900 half"); broken("12-payouts.csv", "Y4,C2,K2,Second video,900", "Y4,C2,K2,Second video,950", () => { JOBS.check(f, o, say); say("And on 20 February, before the money went, the list says:"); JOBS.payouts(f, { ...o, date: "2027-02-20" }, say); });
  step(6, "Break it a third time. Somebody changes one word in Nia's video after Sam's yes"); broken("cuts/campusride_nia_video1_v2.txt", "borrow", "keep", () => JOBS.check(f, o, say));
  step(7, "And a yes that Sam didn't give. The name on it is Claude"); broken("09-approval-log.csv", "2027-01-18,2027-01-19,Sam", "2027-01-18,2027-01-19,Claude", () => JOBS.check(f, o, say));
  step(8, "Read Priya's first cut before Sam does"); JOBS.cut(f, { ...o, id: "A3", file: "cuts/campusride_priya_video1_v1.txt" }, say);
  step(9, "9 March. The campaign on one page"); JOBS.report(f, { ...o, date: "2027-03-09", out: root, title: "Campus Ride" }, say);
  step(10, "Start the next campaign before anybody has decided. It refuses"); no(() => startNext(f, path.join(root, "next-campaign"), path.join(HERE, "blank")));
  step(11, "15 March. Suppose Sam says yes to all three"); no(() => decide(f, { id: "D1", name: "", on: "2027-03-15" })); for (const id of ["D1", "D2", "D3"]) JOBS.decide(f, { id, name: "Sam", on: "2027-03-15" }, say);
  step(12, "Now the next campaign starts from this one"); JOBS.next(f, { to: path.join(root, "next-campaign") }, say);
  console.log(`\nDone. Nobody was messaged, nothing was posted and no money moved. Open ${path.join(path.relative(process.cwd(), root) || ".", "campaign.html")} in your browser.`); return 0;
}

async function main(argv) {
  const [job, ...rest] = argv; if (!job || job === "--help") { console.log(HELP); return job ? 0 : 2; }
  if (job === "demo") return demo(path.resolve(rest[0] || path.join(HERE, "output")), (await import("./adapters/bookings/sample.mjs")).weeklyCounts);
  if (job === "reset") { resetOutput(path.join(HERE, "output"), { record: false }); console.log("Generated output cleared."); return 0; }
  if (!Object.hasOwn(JOBS, job)) throw new Error(`I don't know "${job}".\n\n${HELP}`);
  const [folder, ...more] = rest, o = { counts: await counts() }; if (!folder || folder.startsWith("--")) throw new Error(`Which campaign folder?\n\n${HELP}`);
  for (let i = 0; i < more.length; i += 2) { const k = more[i].replace(/^--/, ""); if (!more[i].startsWith("--") || !["date", "id", "name", "on", "to", "out", "title", "file", "captions"].includes(k)) throw new Error(`I don't know the option ${more[i]}.\n\n${HELP}`); if (!more[i + 1] || more[i + 1].startsWith("--")) throw new Error(`--${k} needs something after it.`); o[k] = more[i + 1]; }
  if (o.date && !isDay(o.date)) throw new Error(`"${o.date}" isn't a date I can read. Write it like 2027-02-17.`);
  return JOBS[job](folder, o, console.log);
}
main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 2; });
