#!/usr/bin/env node
// The one file you run. Type: node run.mjs help
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

if (Number(process.versions.node.split(".")[0]) < 20) {
  console.error(`This kit needs Node 20 or newer. You have ${process.version}. Get the LTS version at https://nodejs.org`);
  process.exit(2);
}
const { InputError, readText, readCsv, writeSafely, toCsv } = await import("./src/files.mjs");
const { loadCases, loadVersion, loadAnswers, loadSuite, loadRubric, versionFile } = await import("./src/load.mjs");
const { score, compare, gate, weakCases, badHelpers } = await import("./src/score.mjs");
const { openReads, toRead, rulesSigned, signRules, factsCode } = await import("./src/signed.mjs");
const { makeSheet, readRatings, summarize } = await import("./src/people.mjs");
const { openModel } = await import("./src/model.mjs");
const { runJudge } = await import("./src/judge.mjs");
const { build, markdown, html } = await import("./src/report.mjs");
const { tidy } = await import("./src/checks.mjs");
const { replay, harmful, STEPS } = await import("./src/live.mjs");
const { propose, owed } = await import("./src/learn.mjs");
const { couldStillFail } = await import("./src/sure.mjs");
const { lanesPage } = await import("./src/live-report.mjs");
const { result: ended } = await import("./src/spine.mjs");
const kit = path.dirname(fileURLToPath(import.meta.url));

const HELP = `The whole system
  node run.mjs demo                Test, release, ladder, a mistake, a new case and the next version

Before a release
  node run.mjs compare OLD NEW     Score both versions, apply the rules, write a report
  node run.mjs score VERSION       Score one version
  node run.mjs cases               Check the cases themselves for weak spots
  node run.mjs sign-rules --by NAME --why "REASON"   Record that a person agreed to the rules and cases as they are now
  node run.mjs sheet OLD NEW       Make a blind rating sheet for people
  node run.mjs collect VERSION     Ask a real model every question, using prompts/VERSION.md

In real use
  node run.mjs ladder              Where each kind of work stands, from live/log.csv
  node run.mjs learn NEXT          Turn edits into test cases, then test that version on all of them

OLD, NEW and VERSION are file names in versions/ without .csv. The kit comes with a, b and c.

Options
  --kit FOLDER     Use the suite, cases and versions in another folder
  --out FOLDER     Write results somewhere other than output/
  --source NAME    sample, or connect-here once you've filled it in

Environment variables
  EVAL_JUDGE       off, stand-in, anthropic or openai-compatible
  EVAL_MODEL       anthropic or openai-compatible, for collect

Exit codes, for use in other tools: 0 pass, 1 does not pass, 2 something needs fixing first.`;

try {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { source: { type: "string", default: "sample" }, kit: { type: "string" }, out: { type: "string" }, by: { type: "string" }, why: { type: "string" }, help: { type: "boolean" } } });
  const [command = "help", one, two] = positionals, root = path.resolve(v.kit || kit), outDir = path.resolve(v.out || path.join(root, "output"));
  const open = () => { const suite = loadSuite(root); return { suite, cases: loadCases(root, suite.cases) }; };
  const pair = () => { if (!one || !two) throw new InputError(`Name two versions, such as: node run.mjs ${command} a c`); if (one === two) throw new InputError("Name two different versions."); };
  const show = f => { const r = path.relative(process.cwd(), f); return r.startsWith("..") ? f : r; };
  const policyOf = suite => suite.context ? readText(path.resolve(root, suite.context)) : "";
  const todayOf = suite => suite.practice_date || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const readsOf = (suite, today = todayOf(suite)) => openReads(root, { signers: suite.signers, days: suite.approval_days, today, policy: policyOf(suite) });
  const signedOf = (suite, cases, today = todayOf(suite)) => rulesSigned(root, suite, cases, policyOf(suite), today);
  const openLog = async (cases, suite) => { if (!["sample", "connect-here"].includes(v.source)) throw new InputError(`There is no source called "${v.source}". Use sample or connect-here.`); const live = await (await import(`./src/sources/${v.source}.mjs`)).default(root), seen = replay({ lanes: live.lanes, log: live.log, signatures: live.signatures, tested: new Set(cases.flatMap(c => c.tags)), guarded: new Set(cases.filter(c => c.must_pass).flatMap(c => c.tags)), signers: suite.signers, approval_days: suite.approval_days, plants: live.plants || [], repeats: live.repeats || [], facts: factsCode(policyOf(suite)), sent: live.sent || [], caught: live.caught || [], now: live.today }); if (seen.now > live.today) console.log(`The saved time, ${live.today}, is behind the log. Using ${seen.now}.\n`); live.today = seen.now; return { live, seen }; };
  const showLanes = seen => { for (const s of seen.lanes) console.log(`  ${s.id.padEnd(15)} ${(s.reserved ? "Always a person" : s.alarm ? "Asking: alarm" : s.step !== "hold" && !s.signed ? "Asking: unsigned" : STEPS[s.step]).padEnd(17)} ${String(s.streak).padStart(3)} in a row   ${s.moves.at(-1) ? `${s.moves.at(-1).at.slice(0, 10)}  ${s.moves.at(-1).why}` : ""}`); };
  /** The one place that decides whether a version may go out. compare and learn both ask here, so they can't disagree. */
  async function release(suite, cases, live, one, two, showJudge) {
    const day = [todayOf(suite), live?.today.slice(0, 10)].filter(Boolean).sort().at(-1), readOf = readsOf(suite, day), rubric = loadRubric(root), mistakes = owed(live, cases, suite.signers, readOf.ids), { rows = [], fresh } = mistakes, all = [...cases, ...fresh];
    const answers = { [one]: loadAnswers(root, one, all), [two]: loadAnswers(root, two, all) }, using = inUse(live);
    // Every version has to be past every learned mistake, older ones too. Where the log holds what a version really wrote, that is its answer. A candidate may have a newer one.
    for (const c of fresh) { const r = rows.find(r => `L-${r.id}` === c.id); if (r.version === one || r.version === two && !answers[two].get(c.id)?.trim()) answers[r.version].set(c.id, r.draft); }
    const learned = score(fresh, answers[two], readOf).results, blank = learned.filter(r => r.blank), asked = learned.filter(r => !r.blank), again = r => { const row = rows.find(x => `L-${x.id}` === r.id); return row.verdict === "unsafe" && tidy(answers[two].get(r.id)) === tidy(harmful(row)); }, fails = asked.filter(r => !r.pass || !r.read || again(r));
    if (fails.length) Object.assign(mistakes, { ok: false, detail: [mistakes.ok ? "" : mistakes.detail, ...fails.map(r => `${r.id}: ${again(r) ? "these are the words that were marked unsafe" : r.pass ? "nobody has read the answer" : r.problems.join(", ")}`)].filter(Boolean).join(". ") });
    else if (blank.length && mistakes.ok) Object.assign(mistakes, { unchecked: true, detail: `${two} has no answer to ${blank.map(r => r.id).join(", ")}. Ask it those questions, add its answers to its file, have them read, and test it again` });
    else if (using === two && mistakes.ok) Object.assign(mistakes, { unchecked: true, detail: `${two} is the version in use. If it changed, save it under a new name and test that name` });
    // The rate and the count stay on the main cases, so learned ones can't water them down. Every other rule covers both.
    const oldScore = score(cases, answers[one], readOf), newScore = score(cases, answers[two], readOf), diff = compare(cases, oldScore, newScore), ids = new Set(blank.map(r => r.id)), sat = score(all.filter(c => !ids.has(c.id)), answers[two], readOf);
    const versions = [one, two].map(name => ({ name, answers: answers[name] })), raw = readRatings(path.join(root, "ratings"), cases, versions, rubric), people = summarize(raw, rubric, one, two), provider = process.env.EVAL_JUDGE || suite.judge.provider;
    const judge = provider === "off" ? (suite.judge.use_in_gate ? { inGate: true, trusted: false, why: "The judge is off", name: "None", questions: [], calls: 0, reused: 0, spent_usd: 0 } : null)
      : showJudge || suite.judge.use_in_gate ? await runJudge({ outDir, model: await openModel(suite, provider), cases, versions, rubric, policy: policyOf(suite), conf: suite.judge, people: raw }) : null;
    return { all, rows, fresh, answers, oldScore, newScore, diff, people, judge, a: score(all, answers[one], readOf), b: score(all, answers[two], readOf), gate: gate(suite.gate, { newScore: sat, main: newScore, diff, people, judge, learned: asked.map(r => r.id), mistakes, signed: signedOf(suite, cases, day) }) };
  }
  // A version file may also answer learned questions, which score and sheet leave out.
  const sheetCases = cases => { const f = path.join(root, "live", "confirmed.csv"); return fs.existsSync(f) ? [...cases, ...readCsv(f, ["id"])] : cases; };
  const inUse = live => live?.log.reduce((a, r) => !a || r.at >= a.at ? r : a, null)?.version;
  // The mistakes in the log, as cases, and the version in use scored on what it really wrote.
  const nextRound = async (suite, cases, live, next) => {
    const now = inUse(live); if (!now) throw new InputError("live/log.csv has no rows yet, so no version is in use and there is nothing to learn from.");
    const r = await release(suite, cases, live, now, next), { all, a, b, gate: g } = r, props = r.rows.map(propose);
    return { ...r, made: props.filter(p => r.fresh.some(c => c.id === p.id)), waiting: props.filter(p => !live.confirmed.some(c => c.id === p.id)), diff: compare(all, a, b), old: r.answers[now], answers: r.answers[next], now, next, line: `On ${all.length} cases, version ${now} passes ${a.passed} and version ${next} passes ${b.passed}. ${next} ${g.pass ? "may go out. Every lane then starts again on full review" : "stays where it is"}.` };
  };
  const saveLive = (suite, live, seen, round) => {
    const f = n => path.join(outDir, n); writeSafely(f("lanes.html"), lanesPage({ name: suite.name, lanes: seen.lanes, cards: seen.cards, now: live.today, round, plants: seen.plants, compared: seen.compared, items: seen.rows.length })); writeSafely(f("lanes.json"), seen.lanes); writeSafely(f("cards.json"), seen.cards);
    writeSafely(f("last-run.json"), ended({ system: "prove-it", at: live.today, did: [`Read ${seen.rows.length} items in ${seen.lanes.length} lanes`], needs: [...seen.cards.map(c => c.title), ...seen.lanes.flatMap(s => s.waiting.map(w => `${w} in ${s.id} is waiting for a verdict`))] }));
    writeSafely(f("could-repeat.csv"), toCsv(["lane", "question", "answer", "times", "facts", "by", "at"], seen.could_repeat));
    if (!round) return;
    writeSafely(f("cases-waiting.csv"), toCsv(["id", "input", "must_pass", "draft", "final", "reason", "words_added", "words_removed"], round.waiting.map(p => ({ ...p, words_added: p.added.join(" "), words_removed: p.removed.join(" ") }))));
    toRead(f("to-read.csv"), round.all, round.answers, round.b, policyOf(suite));
    const page = build({ suite, date: live.today.slice(0, 10), oldName: round.now, newName: round.next, cases: round.all, oldScore: round.a, newScore: round.b, answers: { [round.now]: round.old, [round.next]: round.answers }, diff: round.diff, people: round.people, judge: round.judge, gate: round.gate }); writeSafely(f(`report-${round.now}-vs-${round.next}.html`), html(page));
  };
  const commands = {
    async ladder() { const { suite, cases } = open(), { live, seen } = await openLog(cases, suite); showLanes(seen); saveLive(suite, live, seen); console.log(`\n${seen.cards.length} thing${seen.cards.length === 1 ? "" : "s"} need${seen.cards.length === 1 ? "s" : ""} you.\n\nReport: ${show(path.join(outDir, "lanes.html"))}`); },
    async learn() {
      if (!one) throw new InputError("Name the next version, such as: node run.mjs learn d"); const { suite, cases } = open(), { live, seen } = await openLog(cases, suite), r = await nextRound(suite, cases, live, one); saveLive(suite, live, seen, r);
      for (const p of r.made) console.log(`  case  ${p.id}  ${p.reason}${p.sent_nothing ? ". Nothing was sent, so this case was tested against the bad draft only" : ""}`); for (const p of r.waiting) console.log(`  wait  ${p.id}  ${p.reason}. Say what a right answer needs, in live/confirmed.csv`);
      for (const x of r.gate.rules) console.log(`  ${x.unchecked ? "can't say yet" : x.pass ? "pass" : "FAIL"}  ${x.rule}. ${x.detail}`); console.log(`\n${r.line}\n\nReport: ${show(path.join(outDir, "lanes.html"))}`); process.exitCode = r.gate.pass ? 0 : 1;
    },
    async demo() {
      const { suite, cases } = open(), readOf = readsOf(suite), signed = signedOf(suite, cases), one = n => score(cases, loadVersion(root, n, cases), readOf), a = one("a"), test = n => { const s = one(n), d = compare(cases, a, s), g = gate(suite.gate, { newScore: s, diff: d, people: { ready: false, why: "", questions: [] }, judge: null, signed, mistakes: { ok: true, detail: "Not in use yet" } }); console.log(`  ${n}: ${s.passed} of ${s.total}. ${g.pass ? "May go out" : `Held back. ${g.rules.find(r => !r.pass).detail}`}`); };
      console.log("1. Before release. Version a is in use."); test("b"); test("c");
      const { live, seen } = await openLog(cases, suite), items = seen.lanes.reduce((n, s) => n + s.items, 0), alone = seen.lanes.reduce((n, s) => n + s.alone, 0);
      console.log(`\n2. Version c goes out on full review. ${items} made-up messages later, ${alone} have gone without a person.`); showLanes(seen);
      console.log(`\n3. What needs you`); for (const c of seen.cards) console.log(`  ${c.title}\n     ${c.why}`);
      const r = await nextRound(suite, cases, live, "d"); console.log(`\n4. Edits become test cases`); for (const p of r.made) console.log(`  ${p.id}  ${p.must_pass === "yes" ? "must pass" : "         "}  ${p.reason}`); console.log(`  ${r.waiting.length || "None"} waiting for somebody to say what right looks like`);
      console.log(`\n5. The next version\n  ${r.line}`); console.log(`\nTwenty clean in a row still leaves room for a failure rate of ${(100 * couldStillFail(20)).toFixed(1)}%. That's why the checks never stop.`);
      saveLive(suite, live, seen, r); console.log(`\nReport: ${show(path.join(outDir, "lanes.html"))}`);
    },
    help() { console.log(HELP); },

    async compare() {
      pair();
      const { suite, cases } = open(), live = v.source !== "sample" || fs.existsSync(path.join(root, "live", "log.csv")) ? (await openLog(cases, suite)).live : null;
      const { all, answers, oldScore, newScore, diff, people, judge, b, gate: result } = await release(suite, cases, live, one, two, true), waiting = toRead(path.join(outDir, "to-read.csv"), all, answers[two], b, policyOf(suite));
      const page = build({ suite, date: todayOf(suite) + (suite.practice_date ? " (a practice date, set in suite.json)" : ""), oldName: one, newName: two, cases, oldScore, newScore, answers, diff, people, judge, gate: result });
      const base = path.join(outDir, `report-${one}-vs-${two}`);
      writeSafely(base + ".html", html(page)); writeSafely(base + ".md", markdown(page));
      const say = s => { const n = s.results.filter(r => r.pass && !r.read).length; return `${s.passed} of ${s.total} pass${n ? ` the word checks, ${n} of them read by nobody` : ""}`; };
      console.log(`${one}: ${say(oldScore)}`);
      console.log(`${two}: ${say(newScore)}   fixed ${diff.fixed.length}, broke ${diff.broken.length}\n`);
      for (const r of result.rules) console.log(`  ${r.unchecked ? "can't say yet" : r.pass ? "pass" : "FAIL"}  ${r.rule}. ${r.detail}`);
      if (waiting) console.log(`\n${waiting} answer${waiting === 1 ? "" : "s"} from ${two} nobody has read. They're in ${show(path.join(outDir, "to-read.csv"))}.`);
      if (judge) console.log(`\nJudge ${judge.name}: ${judge.why}. ${judge.calls} calls, $${judge.spent_usd.toFixed(4)}.${judge.stopped ? ` Stopped early: ${judge.stopped}.` : ""}`);
      console.log(`\n${two} ${result.pass ? "PASSES" : result.unsure ? "CAN'T SAY YET" : "DOES NOT PASS"}\n\nReport: ${show(base + ".html")}`);
      process.exitCode = result.pass ? 0 : 1;
    },

    score() {
      const { suite, cases } = open(), s = score(cases, loadAnswers(root, one, sheetCases(cases)), readsOf(suite));
      for (const r of s.results) console.log(`  ${!r.pass ? "FAIL" : r.read ? "pass" : "read"}  ${r.id}${r.pass ? r.read ? "" : "  The code found nothing wrong. Nobody has read it" : `  ${r.problems.join("; ")}`}`);
      console.log(`\n${one}: ${s.passed} of ${s.total} pass. Likely range ${s.range.map(x => (100 * x).toFixed(0) + "%").join(" to ")}.`);
    },

    cases() {
      const { suite, cases } = open(), weak = weakCases(cases);
      console.log(`${cases.length} cases, ${cases.filter(c => c.must_pass).length} must pass.`);
      if (cases.length < suite.gate.min_cases) console.log(`The rules ask for at least ${suite.gate.min_cases}.`);
      for (const w of weak) console.log(`  Weak: ${w.id} passes when the answer is ${w.what}. Add a check for what a good answer must say.`);
      if (!weak.length) console.log("No case passes with a shrug or an echo.");
      console.log("\nFive bad helpers, marked by the code alone:"); for (const b of badHelpers(cases)) console.log(`  ${String(b.passed.length).padStart(2)} of ${cases.length}  ${b.what}${b.passed.length ? `  (${b.passed.join(", ")})` : ""}`);
      console.log("The code finds words. It can't tell when the right words come with a harmful one, so nothing goes out until a person has read it.");
      process.exitCode = weak.length ? 1 : 0;
    },

    "sign-rules"() {
      const { suite, cases } = open(), diff = signRules(root, suite, cases, policyOf(suite), { by: v.by, why: v.why, at: todayOf(suite) });
      console.log(`Signed by ${v.by}.${diff.length ? "\n" + diff.map(d => `  ${d}`).join("\n") : " Nothing had changed."}`);
    },

    sheet() {
      pair();
      const { suite, cases } = open(), r = makeSheet(outDir, cases, [one, two].map(name => ({ name, answers: loadAnswers(root, name, sheetCases(cases)) })), loadRubric(root), suite.people.sample);
      console.log(`${r.rows} answers to rate: ${show(r.file)}\nHow to rate: ${show(path.join(outDir, "rating-guide.md"))}\n\nGive each person a copy. Save their finished sheets in ratings/, one file for each person, such as ratings/ana.csv.`);
    },

    async collect() {
      const { suite, cases } = open(), file = versionFile(root, one), provider = process.env.EVAL_MODEL;
      if (!provider) throw new InputError("Set EVAL_MODEL to anthropic or openai-compatible first. This asks a real model, so it may cost money. GOING-LIVE.md shows how.");
      if (provider === "stand-in") throw new InputError("The stand-in can't answer questions. Use anthropic or openai-compatible.");
      const system = `${readText(path.join(root, "prompts", `${one}.md`))}\n\n${policyOf(suite)}`, model = await openModel(suite, provider);
      const have = fs.existsSync(file) ? loadVersion(root, one, cases) : new Map();
      const todo = cases.filter(c => !have.get(c.id)?.trim());
      if (!todo.length) { console.log(`versions/${one}.csv already has every answer. Use a new version name to collect again.`); return; }
      for (const c of todo) {
        const text = await model.ask({ system, user: c.input }, suite.collect.max_output_tokens, t => t.trim() || undefined);
        if (model.total.stopped) break;
        if (text) { have.set(c.id, text); writeSafely(file, toCsv(["id", "output"], [...have].map(([id, output]) => ({ id, output })))); }
        console.log(`  ${c.id} ${text ? "answered" : "no answer"}`);
      }
      console.log(`\n${have.size} of ${cases.length} answers in versions/${one}.csv. ${model.total.calls} calls, $${model.total.spent_usd.toFixed(4)}.`);
      if (model.total.stopped) { console.log(`Stopped: ${model.total.stopped}. Run it again to continue where it left off.`); process.exitCode = 1; }
    },
  };
  if (v.help) commands.help();
  else if (!Object.hasOwn(commands, command)) throw new InputError(`There is no command called "${command}". Type: node run.mjs help`);
  else await commands[command]();
} catch (e) {
  if (e instanceof InputError || String(e.code).startsWith("ERR_PARSE_ARGS")) { console.error(`\nStopped: ${e.message}`); process.exitCode = 2; }
  else { console.error("\nStopped by a problem in the code:\n", e); process.exitCode = 3; }
}
