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
const { InputError, listFiles, readJson, writeSafely } = await import("./src/files.mjs");
const { openCrew, stamp } = await import("./src/orchestrator.mjs");
const { loadTeam } = await import("./src/ask.mjs");
const { writeReport } = await import("./src/report.mjs");
const root = path.dirname(fileURLToPath(import.meta.url));

const SHORT = { "wrote the brief": "brief", "built it": "built", "built it again": "built again", "passed it": "reviewer passed it", "may go out alone": "may go out alone", "a person says yes first": "a person decides", "looked again a week later": "looked at again", "wrote a note": "note" };
const wrap = (s, pad, width = 96) => { const out = [""]; for (const w of s.split(" ")) { if ((out.at(-1) + w).length > width) out.push(""); out[out.length - 1] += (out.at(-1) ? " " : "") + w; } return out.map(l => pad + l).join("\n"); };

const ORDER = ["problem", "unblock", "send", "approve", "decide"];

const HELP = `Commands
  node run.mjs demo                                   Two made-up weeks, from start to finish
  node run.mjs run                                    One whole pass: take in, plan, build, review, release
  node run.mjs cards                                  What needs you
  node run.mjs yes CARD --by "Name"                   Say yes. The next run carries it out
  node run.mjs yes C-1 C-2 --by "Name"                Say yes to several you have each read
  node run.mjs no CARD --by "Name" --note "Why"       Say no
  node run.mjs change CARD --by "Name" --note "What"  Send it back, answer what it asks, or say how you worded it
  node run.mjs board                                  Every ticket and how it stands
  node run.mjs show T-242                             Everything that happened to one ticket
  node run.mjs cases                                  Replay every old mistake
  node run.mjs alarm                                  Is anything late, stuck or failed?
  node run.mjs retry T-242                            Give a failed ticket fresh attempts
  node run.mjs work --worker B                        A second worker, for another window

Options
  --now 2026-12-14T08:00  Pretend it is this time (sample tickets only)
  --all                   Print every step as it happens
  --out FOLDER            Keep the crew's files somewhere other than crew/
  --tickets FOLDER        Read sample tickets from another folder
  --ceiling 0.05          The most this run may cost, in dollars
  --again 2026-12-18      With yes: this exact page may go out again without asking, up to that day
  --lesson "short name"   With change: count this as a matter of taste
  --crash-after STEP      Pretend the computer dies after plan, build, review or release

Which model answers: set the environment variable TEAM_MODEL to scripted, anthropic or openai-compatible.`;

try {
  const text = { type: "string" }, { values: v, positionals } = parseArgs({ allowPositionals: true, options: { by: text, note: text, lesson: text, now: text, out: text, tickets: text, ceiling: text, worker: text, "crash-after": text, again: text, all: { type: "boolean" }, help: { type: "boolean" } } });
  const [command = "help", id, ...others] = positionals;
  if (v["crash-after"] && !["plan", "build", "review", "release"].includes(v["crash-after"])) throw new InputError("--crash-after takes plan, build, review or release.");
  if (v.ceiling !== undefined && !/^\d+(\.\d+)?$/.test(v.ceiling)) throw new InputError("--ceiling takes a number of dollars, such as 0.05.");
  if (v.now && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v.now)) throw new InputError(`"${v.now}" is not a time. Write it like 2026-12-07T08:00.`);
  if (v.worker && !/^[\w-]{1,20}$/.test(v.worker)) throw new InputError("--worker takes a short name made of letters and numbers.");
  const team = loadTeam(root, { provider: process.env.TEAM_MODEL, ceiling: v.ceiling === undefined ? undefined : Number(v.ceiling) }, readJson), pretend = team.provider === "scripted", sample = team.sources === "sample";
  if (v.now && !sample) throw new InputError("--now only works with the sample tickets. Your own crew uses the real time.");
  const part = async (kind, name) => { if (!/^[\w-]+$/.test(name) || !fs.existsSync(path.join(root, "src", kind, `${name}.mjs`))) throw new InputError(`team.json: there is no file src/${kind}/${name}.mjs.`); return import(`./src/${kind}/${name}.mjs`); };
  const model = async () => (await part("models", team.provider)).default(team.providers[team.provider], process.env, pretend ? { root } : {});
  const source = await part("sources", team.sources), placeKind = await part("places", team.places), folder = path.resolve(v.tickets || path.join(root, team.tickets));
  if (v.tickets && !fs.existsSync(folder)) throw new InputError(`Can't find the folder ${v.tickets}.`);

  // The sample has its own calendar. Each run is four hours after the last one unless you say otherwise.
  const clock = dir => { if (!sample) return null; if (v.now) return v.now; const last = listFiles(path.join(dir, "results"), ".json").map(f => readJson(path.join(dir, "results", f)).at).sort().at(-1); return last ? stamp(new Date(Date.parse(last) + (["run", "work"].includes(command) ? 4 : 1) * 36e5)) : team.sample_now; };
  const open = async (dir, now, { log, thinks = true } = {}) => openCrew({ root, dir, team, model: thinks ? await model() : null, places: placeKind.open(root, dir), fetchTickets: at => source.fetchTickets(folder, at), now, worker: v.worker || "crew", sleep: pretend ? async () => {} : undefined, crashAfter: v["crash-after"], log });
  const dir = path.resolve(v.out || path.join(root, "crew")), shown = d => { const s = path.relative(process.cwd(), d) || "."; return s.startsWith("..") ? d : s; };
  const quiet = () => open(dir, clock(dir), { thinks: false });

  async function pass(at, now, what = "run") {
    const steps = new Map(), crew = await open(at, now, { log: (rec, by, did, detail) => { if (v.all || did === "pretend crash") console.log(`${rec.id}  ${by.padEnd(9)} ${did}${detail ? `. ${detail.replace(/\n/g, "\n                 ")}` : ""}`); if (!steps.has(rec.id)) steps.set(rec.id, { title: rec.title, did: [] }); steps.get(rec.id).did.push(did === "sent it back" ? `${by === "code" ? "a check" : `the ${by}`} sent it back` : SHORT[did] || (["code", "planner", "builder", "reviewer"].includes(by) ? did : `${by} ${did}`)); } });
    const r = await crew[what]();
    if (!v.all) for (const [t, s] of steps) { console.log(`  ${t}  ${s.title}`); console.log(wrap(s.did.join(" > "), "         ")); }
    if (!r.gate.length && what === "run") console.log("  Nothing new, nothing answered, nothing in the queue. The model wasn't called and it cost nothing.");
    for (const f of r.failed) console.log(`  FAILED: ${f}`);
    console.log(`\n  This run: ${r.state.replace("_", " ")}. ${r.calls} model calls, $${r.cost_usd.toFixed(4)}${pretend ? " (pretend money)" : ""}. Cards for ${team.people[0]}: ${r.cards.shown}${r.cards.held_back ? `, and ${r.cards.held_back} held back (this week's limit is ${r.cards.limit})` : ""}.${r.quick.shown ? ` Quick checks: ${r.quick.shown}${r.quick.held_back ? `, and ${r.quick.held_back} waiting` : ""}.` : ""}`);
    return { crew, r, file: writeReport(at, crew, r, { pretend }) };
  }
  const ticketFile = c => { if (!/^T-\d+$/.test(id || "") || !fs.existsSync(path.join(dir, "tickets", `${id}.json`))) throw new InputError(`Which ticket? There is no "${id || ""}". Type: node run.mjs board`); return c.load(id); };
  const answer = async verdict => { if (!id) throw new InputError(`Which card? Type: node run.mjs ${verdict} C-243 --by "Your name"`); const c = await quiet(); for (const x of [id, ...others]) { c.answer(x, { by: v.by, verdict, note: v.note, lesson: v.lesson, again: v.again }); console.log(`${x}: ${verdict}. The next run carries it out. Type: node run.mjs run`); } };

  const commands = {
    help() { console.log(HELP); },
    async run() { console.log(`Using ${pretend ? "the scripted stand-in (free, offline)" : `${team.provider}, which may cost money`}\n`); const { r, file } = await pass(dir, clock(dir)); console.log(`  Report: ${shown(file)}`); if (r.state === "failed") process.exitCode = 1; },
    async work() { const { r, file } = await pass(dir, clock(dir), "work"); console.log(`  Report: ${shown(file)}`); if (r.state === "failed") process.exitCode = 1; },
    async cards() {
      const open = (await quiet()).look("cards").filter(c => ["shown", "answered"].includes(c.state)).sort((a, b) => Boolean(a.quick) - Boolean(b.quick) || (a.quick || "").localeCompare(b.quick || "") || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
      let group;
      if (!open.length) console.log("Nothing needs you.");
      for (const c of open) { if (c.quick && c.quick !== group) { group = c.quick; console.log(`--- Quick checks: ${group} (${open.filter(x => x.quick === group).length}) ---\n`); } console.log(`${c.id}  ${c.kind}: ${c.title}${c.state === "answered" ? "  (answered, waiting for the next run)" : ""}\n${wrap(c.why, "  ")}\n${c.steps.map((s, i) => `  ${i + 1}. ${s}\n`).join("")}${c.draft ? c.draft.split("\n").map(l => `  | ${l}`).join("\n") + "\n" : ""}  Suggested: ${c.recommend}\n  Answer by ${c.expires.slice(0, 10)}: node run.mjs yes ${c.id} --by "${team.people[0]}"\n`); }
    },
    yes: () => answer("yes"), no: () => answer("no"), change: () => answer("change"),
    async board() { const all = (await quiet()).tickets(); if (!all.length) console.log("No tickets yet. Type: node run.mjs run"); for (const t of all) console.log(`${t.id}  ${t.status.padEnd(9)} ${(t.risk || "").padEnd(5)}  ${t.title}\n                    ${t.ending || (t.waiting ? `${t.waiting.who}: ${t.waiting.about}, since ${t.waiting.since.slice(0, 10)}` : `next step: ${t.step}`)}`); },
    async show() { const t = ticketFile(await quiet()); console.log(`${t.id}  ${t.title}\n${t.status}${t.ending ? `. ${t.ending}` : ""}\n`); for (const x of t.trail) console.log(`${x.at.replace("T", " ")}  ${x.by.padEnd(9)} ${x.what}${x.cost_usd ? ` ($${x.cost_usd.toFixed(4)})` : ""}${x.detail ? "\n" + x.detail.split("\n").map(l => `                    ${l}`).join("\n") : ""}${x.evidence ? "\n" + x.evidence.map(r => `                    ${r.id} before: ${r.before ? "true" : "not true"}, after: ${r.after ? "true" : "not true"}. ${r.must}`).join("\n") : ""}`); },
    async cases() { const c = (await quiet()).cases(); if (!c.length) console.log("No old mistakes yet. The first failure makes the first one."); for (const x of c) console.log(`${x.state.padEnd(20)} ${x.id}`); if (c.some(x => x.state === "escaped")) process.exitCode = 1; },
    async alarm() { const a = (await quiet()).alarms(); if (!a.length) console.log("Nothing is late, stuck or failed."); for (const x of a) console.log(`ALARM  ${x}`); if (a.length) process.exitCode = 1; },
    async retry() { const c = await quiet(); ticketFile(c); if (!await c.retry(id)) throw new InputError(`Another worker has ${id}. Wait for it to finish, then try again.`); console.log(`${id} may try again. Type: node run.mjs run`); },
    async demo() {
      if (!pretend) throw new InputError("The demo only works with the stand-in. Unset TEAM_MODEL first.");
      const at = path.resolve(v.out || path.join(root, "demo")), mark = path.join(at, "made-by-the-demo.txt");
      if (fs.existsSync(at) && !fs.existsSync(mark) && fs.readdirSync(at).length) throw new InputError(`${shown(at)} has files that the demo didn't make. Choose another folder with --out.`);
      resetOutput(at); writeSafely(mark, "The demo deletes this folder and makes it again each time.\n");
      let last;
      for (const p of readJson(path.join(root, "data", "demo.json")).passes) {
        console.log(`\n${p.say}\n`); last = await pass(at, p.now);
        const cards = () => last.crew.look("cards").filter(c => c.state === "shown");
        for (const a of p.answers) { const c = cards().find(c => (!a.ticket || c.ticket === a.ticket) && (!a.about || c.about === a.about)); if (!c && a.if_asked) continue; if (!c) throw new Error(`The demo expected a card for ${a.ticket || a.about}.`); last.crew.answer(c.id, { by: "Mara", verdict: a.verdict, note: a.note }); console.log(`  Mara answers ${c.id} (${c.title}): ${a.verdict}${a.note ? `. "${a.note}"` : ""}`); }
      }
      const all = last.crew.tickets(); console.log(`\nAt the end: ${all.filter(t => t.status === "done").length} done, ${all.filter(t => t.status === "closed").length} closed, ${all.length} tickets in all.\n\nOpen these in a browser:\n  ${shown(path.join(at, "reports", "2026-12-07T0800.html"))}  Monday morning, when most of it goes wrong\n  ${shown(last.file)}  a week later`);
    },
  };
  if (v.help) commands.help();
  else if (!Object.hasOwn(commands, command)) throw new InputError(`There is no command called "${command}". Type: node run.mjs help`);
  else await commands[command]();
} catch (e) {
  if (e instanceof InputError || String(e.code).startsWith("ERR_PARSE_ARGS")) { console.error(`\nStopped: ${e.message}`); process.exitCode = 2; }
  else { console.error("\nStopped by a problem in the code. Every ticket is saved, so you can run it again.\n", e); process.exitCode = 3; }
}
