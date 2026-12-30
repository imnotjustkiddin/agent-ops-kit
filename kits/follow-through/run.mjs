#!/usr/bin/env node
import { resetOutput } from "./output-safety.mjs";
// The one file you run. Type: node run.mjs help
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

if (Number(process.versions.node.split(".")[0]) < 20) {
  console.error(`This kit needs Node 20 or newer. You have ${process.version}. Get the LTS version at https://nodejs.org`);
  process.exit(2);
}
const { InputError, readJson, writeSafely } = await import("./src/files.mjs");
const { checkTime, niceTime, nice, day } = await import("./src/time.mjs");
const { run, fresh } = await import("./src/desk.mjs");
const { page, groups } = await import("./src/report.mjs");
const { when } = await import("./src/ledger.mjs");
const { told } = await import("./src/words.mjs");
const kit = path.dirname(fileURLToPath(import.meta.url));

const HELP = `Commands
  node run.mjs demo              Play the whole made-up week, five runs, from a clean start
  node run.mjs run --now TIME    One run, as if it were TIME, such as 2027-02-02T17:30
  node run.mjs reset             Forget everything in the desk folder

Options
  --out FOLDER      Keep the ledger and drafts somewhere other than desk/
  --data FOLDER     Read another folder laid out like sample/
  --source NAME     sample, or connect-here once you've filled it in
  --reader NAME     rules, or connect-here once you've filled it in

Nothing in this folder can send a message. Exit codes: 0 fine, 1 something was refused, 2 something needs fixing first.`;
const WEEK = ["2027-02-02T17:30", "2027-02-02T19:30", "2027-02-03T17:30", "2027-02-04T17:30", "2027-02-05T12:00"];

try {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { now: { type: "string" }, out: { type: "string" }, data: { type: "string" }, source: { type: "string", default: "sample" }, reader: { type: "string", default: "rules" }, help: { type: "boolean" } } });
  const command = v.help ? "help" : positionals[0] || "help", out = path.resolve(v.out || path.join(kit, "desk")), file = path.join(out, "state.json");
  const plug = async (folder, name, ok) => { if (!ok.includes(name)) throw new InputError(`There is no ${folder.slice(0, -1)} called "${name}". Use ${ok.join(" or ")}.`); return (await import(`./src/${folder}/${name}.mjs`)).default; };

  async function once(now, state) {
    const load = await plug("sources", v.source, ["sample", "connect-here"]), read = await plug("readers", v.reader, ["rules", "connect-here"]), world = await load(path.resolve(v.data || path.join(kit, "sample"))), data = path.resolve(v.data || path.join(kit, "sample")), conf = f => readJson(fs.existsSync(path.join(data, f)) ? path.join(data, f) : path.join(kit, f)); // Your own folder can have its own voice, playbooks and settings.
    const voice = conf("voice.json"); if (!world.people.some(p => p.kind === "us" && p.name.split(" ")[0] === voice.name.split(" ")[0])) throw new InputError(`voice.json signs off as "${voice.name}", and nobody on your side in people.json has that name. Put your own name in voice.json.`);
    if (state.runs.length && now < state.runs.at(-1).at) throw new InputError(`The last run was at ${state.runs.at(-1).at}. A run can't go back in time. Use a later time, or reset.`);
    const r = await run({ world, state, now, read, voice, playbooks: conf("playbooks.json"), settings: conf("settings.json") });
    writeSafely(file, r.state); // The state first. If the computer stops here, the next run rebuilds the rest.
    writeSafely(path.join(out, "today.html"), page({ state: r.state, now, people: world.people }));
    for (const d of r.state.drafts) writeSafely(path.join(out, "drafts", `${d.id}.txt`), `To: ${d.to.join(", ")}\nSubject: ${d.subject}\n${d.stale ? "OUT OF DATE. DON'T SEND THIS ONE" : "NOT SENT"}\n\n${d.text}\n`);
    const forms = path.join(out, "to-read");
    if (fs.existsSync(forms)) {
      const saved = fs.mkdtempSync(path.join(out, ".previous-forms-"));
      fs.renameSync(forms, path.join(saved, "to-read"));
    } for (const f of r.forms) writeSafely(path.join(out, "to-read", `${f.call}.json`), f); // One form for each call your AI hasn't read.
    writeSafely(path.join(out, "last-run.json"), r.result);
    console.log(`\n${niceTime(now)}   ${r.result.state}`);
    for (const x of r.result.did) console.log(`  did    ${x}`); for (const x of r.result.skipped) console.log(`  skip   ${x}`); for (const x of r.result.failed) console.log(`  REFUSE ${x}`); 
    const jobs = groups(r.state), titles = new Set(jobs.flatMap(g => g.cards.map(c => c.title))), rest = jobs.filter(g => g.cards[0].waiting);
    for (const x of r.result.needs.filter(x => !titles.has(x))) console.log(`  you    ${x}`); for (const g of jobs.filter(g => !g.cards[0].waiting)) console.log(`  you    ${g.name}: ${g.say}. First: ${g.cards[0].title}`); if (rest.length) console.log(`  later  ${rest.map(g => g.name).join(", ")}`);
    return r;
  }
  const OURS = ["state.json", "today.html", "last-run.json", "drafts", "to-read"];
  // A folder you chose with --out may already hold a "drafts" folder of your own. Never clear one this kit didn't make.
  const checkOut = () => {
    if (!OURS.some(f => fs.existsSync(path.join(out, f)))) return;
    let ours = false; try { ours = Array.isArray(readJson(file).promises); } catch { /* missing or not ours */ }
    if (!ours) throw new InputError(`${out} already has files with names this kit uses, and this kit didn't make them. Choose an empty folder with --out.`);
  };
  const reset = () => { resetOutput(out, { record: command === "demo" }); };
  const commands = {
    help: () => console.log(HELP),
    reset() { reset(); console.log("The desk is empty."); },
    async run() { const r = await once(checkTime(v.now, "--now"), fs.existsSync(file) ? readJson(file) : fresh()); process.exitCode = r.result.state === "failed" ? 1 : 0; console.log(`\nOpen ${path.join(out, "today.html")}`); },
    async demo() {
      reset(); let s = fresh(), last; for (const t of WEEK) { last = await once(t, s); s = last.state; }
      const today = day(WEEK.at(-1)), open = s.promises.filter(p => p.state === "open").sort((a, b) => a.by.localeCompare(b.by));
      console.log(`\nThe ledger on ${nice(today)}`); for (const p of open) console.log(`  ${when(p, today).padEnd(14)} ${p.side === "ours" ? "you " : "them"}  ${told(p)}`);
      console.log(`\n${s.calls.length} conversations logged, ${s.promises.filter(p => ["open", "kept", "declined"].includes(p.state)).length} promises, ${s.promises.filter(p => p.state === "kept").length} kept, ${s.drafts.length} drafts, 0 sent by this kit.\n\nOpen ${path.join(out, "today.html")}`);
    }
  };
  if (!Object.hasOwn(commands, command)) throw new InputError(`There is no command called "${command}". Type: node run.mjs help`);
  if (command !== "help") checkOut();
  await commands[command]();
} catch (e) {
  if (e instanceof InputError || String(e.code).startsWith("ERR_PARSE_ARGS")) { console.error(`\nStopped: ${e.message}`); process.exitCode = 2; }
  else { console.error("\nStopped by a problem in the code:\n", e); process.exitCode = 3; }
}
