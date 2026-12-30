#!/usr/bin/env node
import { resetOutput } from "./output-safety.mjs";
// The commands. "node run.mjs" on its own shows them.
import fs from "node:fs"; import path from "node:path"; import { InputError, ROOT, readJson, checkDate, plus, day, nice, stopFile } from "./src/files.mjs"; import * as P from "./src/pipeline.mjs";
const HELP = `
  node run.mjs demo                          Two whole batches, start to finish: made-up posts and results
  node run.mjs reset                         Clear the output folder and start again

  One step at a time (each says what to do next):
    find  write  shoot  edit  plan  learn    The stages, in order
    approve scripts|stills|posts|rules all --by "Your name"
    change P-C1-03-linkedin --text "New words" --people none --paid none --ai no --by "Your name"
    about P-C1-03-linkedin --people none --paid none --ai no --by "Your name"
                                             Who's in it, who paid, and any lifelike AI picture
    skip P-C1-05-x --by "Your name" --why "Too close to the Reel"
    skip scripts|stills|rules C1-05 --by "Your name"
    pick C1-03 A --by "Your name"            When a trial was too close to call
    days --to 2027-02-23                     Run the daily job for each day up to that date
    status                                   What needs you, and what has gone wrong
    trace S-ask-01                          Follow one id through the whole system
    undo-rule L-01                           Take back a rule the system learned

  Add --date 2027-01-04 to set today. Add --data my-folder to use other data.
`;
const args = process.argv.slice(2), flags = {}, rest = []; for (let i = 0; i < args.length; i++) args[i].startsWith("--") ? flags[args[i].slice(2)] = args[++i] ?? "" : rest.push(args[i]);
const say = (...a) => console.log(...a), [cmd, ...ids] = rest;
const out = path.resolve(flags.out || path.join(ROOT, "output")), clock = path.join(out, "clock.json");
const tell = r => { say(`${r.system.padEnd(6)} ${nice(r.at)}: ${{ ok: "done", partial: "done, with something left", failed: "FAILED", not_run: "nothing to do" }[r.state]}`); for (const [k, v] of [["did", r.did], ["skipped", r.skipped], ["needs you", r.needs], ["failed", r.failed]]) if (v.length) say(`  ${k}: ${v.length > 6 ? v.slice(0, 6).join("; ") + `; and ${v.length - 6} more` : v.join("; ")}`); };
const setClock = d => { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(clock, JSON.stringify({ today: d })); };

async function days(x, from, to, each = async () => {}) { let n = 0; for (let d = plus(from, 0, 18); day(d) <= to; d = plus(d, 1, 18)) { const r = await P.oneDay(x, d); await each(d, r); setClock(day(d)); n++; if (r.failed.length) tell(r); } return n; }
async function demo() {
  reset(); const x = await P.open({ out, ...(flags.data ? { data: path.resolve(flags.data) } : {}) }), me = readJson(path.join(x.data, "person.json")), by = me.by, at = (d, h = 9) => plus(d, 0, h);
  const yes = now => { for (const p of x.s.read("posts").filter(p => p.status === "waiting")) { const d = me.posts[`${p.proof_id}/${p.lane}`]; if (d?.find && !p.text.includes(d.find)) throw new InputError(`data/person.json wants to change words that aren't in ${p.post_id}.`); P.approve(x, now, "posts", [p.post_id], d ? { by, verdict: d.verdict, why: d.why, ...(d.find ? { text: p.text.replace(d.find, d.put) } : {}) } : { by }); } };
  const each = async now => { for (const t of x.s.read("trials").filter(t => !t.winner)) { const k = x.s.read("cards").find(k => k.card_id === t.card_id), c = me.close_calls[k.proof_id]; if (c) await P.pick(x, now, t.card_id, c.pick, by, c.why); } yes(now); };
  say(`The example is lantern.example, a made-up site. The posts, proofs, questions, yeses and results are all invented.\nNothing is posted.\n`);
  for (const [n, d] of [[1, { find: "2027-01-04", shoot: "2027-01-05", edit: "2027-01-07", learn: "2027-02-23" }], [2, { find: "2027-02-23", shoot: "2027-02-24", edit: "2027-02-26", learn: "2027-04-14" }]]) {
    say(`BATCH ${n}`); const f = P.find(x, at(d.find, 10)); say(`  Find      ${f.did.join(", ")}. This pull would cost about $${f.cost.toFixed(2)}.`);
    const w = await P.writeBatch(x, at(d.find, 11)); const t = x.s.read("tests").at(-1); say(`  Plan      ${t.why}`); say(`  Write     ${w.did.length} cards passed the gate. ${w.refused} first tries were sent back:`); w.notes.forEach(q => say(`              ${q}`));
    P.approve(x, at(d.shoot), "scripts", ["all"], { by }); P.shootSheet(x, at(d.shoot)); say(`  Shoot     ${by} reads the scripts, says yes, and films them in one go.`);
    const e = P.editBatch(x, at(d.edit)); say(`  Edit      ${e.did.length} edits from one recording: ${e.did.join(", ")}`); [...e.needs.slice(0, -1), ...e.failed.map(q => "Not good enough: " + q)].forEach(q => say(`              ${q}`));
    P.approve(x, at(d.edit, 10), "stills", ["all"], { by }); await P.planTrials(x, at(d.edit, 11)); yes(at(d.edit, 12));
    await days(x, d.edit, d.learn, each); const ps = x.s.read("posts").filter(p => p.cycle === n); say(`  Publish   ${ps.filter(p => p.published_at).length} posts written to the outbox over the next weeks. ${ps.filter(p => p.was).length} edited, ${ps.filter(p => p.status === "skipped").length} skipped.`);
    for (const q of x.s.read("trials").filter(q => q.cycle === n)) say(`  Trial     ${q.card_id}: ${q.why}`);
    P.learn(x, at(d.learn, 20)); for (const b of x.s.read("scoreboard").filter(b => b.cycle === n)) say(`  Score     ${b.lane.padEnd(19)}${b.verdict}`);
    const ch = x.s.read("learned").filter(c => c.cycle === n && c.status === "waiting"); if (ch.length) { P.approve(x, at(d.learn, 21), "rules", ["all"], { by }); ch.forEach(c => say(`  Learn     ${c.rule_id}: ${c.rule ? c.rule.says + "." : { confirm: "It held a second time, so it stays.", drop: "It didn't hold, so it goes." }[c.kind]} ${c.why}`)); } P.boardPage(x, at(d.learn, 21)); P.queuePage(x, at(d.learn, 21)); say("");
  }
  const cs = x.s.read("cards"), k = cs.find(k => k.cycle === 2), k1 = cs.find(q => x.s.read("posts").some(p => p.post_id === k.on_post && p.card_id === q.card_id)); P.indexPage(x, at("2027-04-14", 22));
  say(`WHAT CHANGED BETWEEN THE TWO`); for (const n of [1, 2]) say(`  Batch ${n} opened on: ${cs.filter(k => k.cycle === n).flatMap(k => k.keep.map(i => k.hooks[i].kind)).sort().reduce((m, h) => (m[h] = (m[h] || 0) + 1, m), {}) && Object.entries(cs.filter(k => k.cycle === n).flatMap(k => k.keep.map(i => k.hooks[i].kind)).reduce((m, h) => (m[h] = (m[h] || 0) + 1, m), {})).map(([a, b]) => `${b} ${a}`).join(", ")}`);
  say(`  ${k.card_id} exists because ${k.asked_by.length} people asked under ${k1.card_id}, "${k1.title}".\n`); say(`Open output/index.html to see all of it. Try: node run.mjs trace ${k1.source_id}\nNothing was posted.`);
}
// Money already spent this month still counts after a reset.
function reset() { const stop = stopFile(ROOT, out); if (stop) throw new InputError(`There's a file called ${path.basename(stop)} in ${path.dirname(stop)}. That's the off switch, so I won't clear or run anything over it. Delete it yourself first.`); if (fs.existsSync(out)) { if (!fs.existsSync(clock) && fs.readdirSync(out).length) throw new InputError(`${out} has files this kit didn't make, so I won't clear it.`); const spent = readJson(path.join(ROOT, "config/adapters.json")).posts !== "sample" && fs.existsSync(path.join(out, "runs.json")) ? readJson(path.join(out, "runs.json")).filter(r => r.system === "pull") : []; resetOutput(out); if (spent.length) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, "runs.json"), JSON.stringify(spent)); } } else resetOutput(out); setClock(readJson(path.join(ROOT, "config/engine.json")).today); }

const swept = (x, id) => { const w = x.s.read("posts").find(p => p.post_id === id)?.about?.cleared?.words || []; return w.length ? ` You said ${w.map(q => `“${q}”`).join(", ")} isn't a real person or a payment. That's written down with your name.` : ""; };
async function main() {
  if (!cmd || cmd === "help") return say(HELP); if (cmd === "demo") return demo(); if (cmd === "reset") { reset(); return say("Cleared. Start with: node run.mjs find"); }
  if (!fs.existsSync(clock)) reset(); const cfg = readJson(path.join(ROOT, "config/adapters.json")), real = cfg.scheduler !== "dry-run" || cfg.metrics !== "sample" || !readJson(path.join(ROOT, "config/goals.json")).practice, today = flags.date ? checkDate(flags.date) : real ? day(new Date()) : readJson(clock).today, /* a practice clock only moves when the daily job runs, so it can't notice that it didn't */ now = plus(today, 0, 9), x = await P.open({ out, ...(flags.data ? { data: path.resolve(flags.data) } : {}) }), next = t => say(`\nNext: ${t}`), who = { by: flags.by };
  if (["trace", "pick", "undo-rule", "change", "about"].includes(cmd) && !ids.length) throw new InputError(`Say which one: node run.mjs ${cmd} ${{ trace: "S-ask-01", pick: 'C1-03 A --by "Your name"', "undo-rule": "L-01", change: 'P-C1-03-linkedin --text "New words" --people none --paid none --ai no --by "Your name"', about: 'P-C1-03-linkedin --people none --paid none --ai no --by "Your name"' }[cmd]}`);
  switch (cmd) {
    case "find": { const r = P.find(x, now); tell(r); if (r.cost) say(`  This pull would cost about $${r.cost.toFixed(2)}.`); next("open output/cycle-" + (r.cycle || 1) + "/wall.html, then node run.mjs write"); break; }
    case "write": { const r = await P.writeBatch(x, now); tell(r); (r.notes || []).forEach(n => say("  sent back: " + n)); next(`read cards.html, then node run.mjs approve scripts all --by "Your name"`); break; }
    case "shoot": tell(P.shootSheet(x, now)); next("film it (the sample recording is ready), then node run.mjs edit"); break;
    case "edit": tell(P.editBatch(x, now)); next(`look at stills.html, then node run.mjs approve stills all --by "Your name"`); break;
    case "plan": tell(await P.planTrials(x, now)); next(`read queue.html, then node run.mjs approve posts all --by "Your name"`); break;
    case "approve": { const [what, ...which] = ids; if (!which.length) throw new InputError("Say which ones, or all. Like: approve scripts all --by \"Your name\""); const n = P.approve(x, now, what, which, who); say(`${n} approved by ${flags.by}.${what === "scripts" ? " That's also a yes that each line says what its proof says. The kit only matched the numbers." : what === "posts" ? " That's also a yes to who's in them, who paid and how the pictures were made." : ""}`); const own = what === "posts" ? x.s.read("posts").filter(p => p.own && p.status === "waiting") : []; if (own.length) say(`Left out, because each needs a yes of its own: ${own.map(p => `${p.post_id} (${p.ask})`).join("; ")}`); next({ scripts: "node run.mjs shoot", stills: "node run.mjs plan", posts: "node run.mjs days --to a later date", rules: "node run.mjs find --date the day you start again" }[what]); break; }
    case "change": if (!flags.text) throw new InputError("Give the new words: --text \"...\""); P.approve(x, now, "posts", ids, { ...who, text: flags.text, why: flags.why, about: P.declare(x, now, flags.text, { people: flags.people, paid: flags.paid, ai: flags.ai, by: flags.by, why: flags.why }) }); say(`Changed and approved. That lane's count goes back to zero.${swept(x, ids[0])}`); break;
    case "about": { const p = P.about(x, now, ids[0], { people: flags.people, paid: flags.paid, ai: flags.ai, by: flags.by, why: flags.why }); say(p.problems.length ? `Written down, and it's still held. ${p.problems.join(" ")}` : `Written down. ${ids[0]} is waiting for a yes.${swept(x, ids[0])}`); break; }
    case "skip": { const kind = ["scripts", "stills", "posts", "rules"].includes(ids[0]) ? ids.shift() : "posts"; if (!ids.length) throw new InputError("Say which ones to skip."); P.approve(x, now, kind, ids, { ...who, verdict: "skipped", why: flags.why }); say("Skipped."); break; }
    case "pick": { const t = await P.pick(x, now, ids[0], ids[1], flags.by, flags.why); say(t.why); break; }
    case "days": { if (!flags.to) throw new InputError("Say how far: --to 2027-02-23"); checkDate(flags.to); if (flags.to < today) throw new InputError(`It's already ${today}.`); say(`${await days(x, today, flags.to)} days run.`); P.indexPage(x, plus(flags.to, 0, 9)); next("node run.mjs status"); break; }
    case "learn": tell(P.learn(x, now)); next(`read scoreboard.html, then node run.mjs approve rules all --by "Your name"`); break;
    case "status": { const r = P.status(x, now); say(`${nice(now)}${real ? "" : ". That's the practice date, not today's"}.`); if (!r.show.length) say("Nothing needs you."); for (const c of r.show) say(`${c.kind.toUpperCase().padEnd(8)} ${c.title}\n         ${c.why}\n         My advice: ${c.recommend}`); if (r.wait.length) say(`${r.wait.length} more can wait until you've closed some of these.`); say(`\nApproved posts run for ${r.days_left} more days.`); for (const l of r.ladder) say(`  ${l.id.padEnd(20)} ${l.streak} of 20 in a row, ${l.step}`); break; }
    case "trace": { const t = P.trace(x, ids[0]), l = (a, b) => say(`${a.padEnd(11)} ${b}`); l("Came in", `${t.signal.kind}, ${nice(t.signal.found_at)}: “${t.signal.text}”`); if (t.on) l("Under", `${t.on.source_id}, ${t.on.times}x its usual views`); if (!t.cards.length) l("Became", "Nothing yet. It has no card."); t.cards.forEach(k => l("Card", `${k.card_id} ${k.title} (starts from ${k.source_id})`)); if (t.cards.length === 1) l("Proof", `${t.cards[0].proof} ${t.cards[0].page || ""}`); if (t.shaped && t.signal.kind !== "post") l("Same shape", `${t.shaped.source_id}, by ${t.shaped.account}. ${t.shaped.times}x its usual views. ${t.shaped.url}`); if (t.edits.length) l("Edits", t.edits.map(e => `${e.edit_id} ${e.seconds}s`).join(", ")); t.trials.forEach(q => l("Trial", q.why)); t.posts.forEach(p => l("Post", `${p.post_id}, ${p.status}${p.published_at ? " " + nice(p.published_at) : ""}`)); if (t.snapshots.length) l("Read", `${t.snapshots.length} times, at ${[...new Set(t.snapshots.map(q => q.hours))].join(", ")} hours`); if (t.scoreboard.length) l("Counted in", [...new Set(t.scoreboard.map(b => b.lane))].join(", ")); t.learned.forEach(c => l("Changed", `${c.rule_id}, ${c.status}: ${c.why}`)); t.next.forEach(q => l(q.order ? "Set aside" : "Led to", `${q.source_id}: “${q.text}”`)); break; }
    case "undo-rule": P.undo(x, ids[0]); say(`${ids[0]} is off. The next batch won't use it.`); break;
    default: throw new InputError(`I don't know "${cmd}". Run node run.mjs to see the commands.`);
  }
}
main().catch(e => { if (e instanceof InputError) { console.error("Stopped: " + e.message); process.exitCode = 1; } else throw e; });
