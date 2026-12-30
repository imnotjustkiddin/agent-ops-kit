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
const { InputError, takeLock } = await import("./src/files.mjs");
const P = await import("./src/pipeline.mjs");
const root = path.dirname(fileURLToPath(import.meta.url));

const C = await import("./src/content.mjs"), T = await import("./src/touches.mjs"), D = await import("./src/desk.mjs"), B = await import("./src/booking.mjs"), S = await import("./src/stages.mjs"), H = await import("./src/handoff.mjs"), K = await import("./src/cases.mjs"), L = await import("./src/learn.mjs"), W = await import("./src/health.mjs"), V = await import("./src/voice.mjs"), pg = await import("./src/pages.mjs");
const F = await import("./src/door.mjs"), M = await import("./src/meetings.mjs"), { mailboxes } = await import("./src/mailbox.mjs"), { shows, wants } = await import("./src/engine.mjs"), { saveParts } = await import("./src/report.mjs");
const N = await import("./src/never.mjs"), G = await import("./src/gate.mjs"), Keep = await import("./src/keep.mjs");
const { toRead, saveReading } = await import("./src/reading.mjs"), Y = await import("./src/yes.mjs"), { checkFact } = await import("./src/facts.mjs");
const { result } = await import("./src/spine.mjs"), { pages } = await import("./src/report.mjs"), { lanes, letGo } = await import("./src/ladder.mjs"), { writeSafely, readText, readCsv, readJsonLines } = await import("./src/files.mjs");

const HELP = `See it all
  node run.mjs demo                          Four weeks on made-up data, from research to a customer

Before outreach
  node run.mjs research                      Turn approved market notes into rules. Shows what isn't approved
  node run.mjs posts                         Study what works, then draft each rep's carousels
  node run.mjs voice                         How each rep writes, from mail they sent and drafts they changed
  node run.mjs approve-posts --by Wren       A rep says yes to their own posts, and they join the queue

Outreach
  node run.mjs prepare                       Score, find, check and draft. Sends nothing
  node run.mjs check-fact A01 --by Sam       Say that you opened the link, and it says what the note says
  node run.mjs approve-line why-event --by Sam   Say yes to one sentence in config/copy-bar.json, or one saved answer
  node run.mjs approve C01 C04 --by Sam --code ABCD   Say yes to those people's messages. The code is on the review page
  node run.mjs approve --all --by Sam --code ABCD     Say yes to every message you may decide, LinkedIn notes too
  node run.mjs mailboxes                     How much each mailbox may send today, and why
  node run.mjs send                          Read the inbox, then write approved emails to output/outbox (dry run)
  node run.mjs linkedin                      What each rep does by hand on LinkedIn today

Replies and calls
  node run.mjs door                          People who wrote to us first. They get one hour
  node run.mjs door D01 --by Luca            Say that a person answered. Add --no if they asked us to stop, --who C05 if you know who it is
  node run.mjs remind                        Reminders due today, as drafts
  node run.mjs remind C06 --by Wren          Say that a person sent it
  node run.mjs missed C06 --by Wren          They didn't turn up. One kind note, then stop
  node run.mjs to-read                       Messages nobody has read. The owner's AI reads each one first
  node run.mjs read E01 --as "wants to talk" --about none     Say what it is. Add --saved Q2 if a saved answer fits,
      --who C05 if it's from somebody on the list, --when 2027-05-03 if they named a time, --about medical,price if it touches those
      --quote "the words that decide it", copied exactly, with any "no" or "not" in them. Without it, a "no" word sends the message to a person
      --covers me, or everyone, or "Nora Webb"  Who they want left alone. Say it whenever they ask you to stop
  node run.mjs covers E02 --who "only them" --by Sam   A no named somebody else, or the company. Say who it covers.
      --who "everyone"   --who "Nora Webb, Paul Drayton"   Nothing goes to that company until the owner has said
  node run.mjs not-same C05 --by Sam --why "..."   Same name as somebody who said no, and a different person
  node run.mjs heard C05 --words "..." --by Luca   They said something on LinkedIn, by phone or in person
  node run.mjs desk                          Read replies and show what's owed. Run this hourly, or when mail arrives
  node run.mjs answer E01 --by Wren          Send the draft as it is
      --text FILE --tag wording --why "..."     Send your version, and say what was wrong
      --no                                   They mean no. Never write to them again. Add --who C05 if you know who it is
      --skip   --unsafe                      Send nothing. Unsafe means a wrong fact or a promise we can't keep
  node run.mjs teach --ask "..." --keys "van,park" --answer "..." --by Odette
  node run.mjs book E10 --by Wren            Check the calendar, then book. For a time nobody offered, add --time and --why
  node run.mjs let-go "email replies" --by Sam   After 20 of your own, let the plainest ones go alone for 30 days. --off takes it back
  node run.mjs recap C06                     Draft the recap from data/calls/C06.json
  node run.mjs recap C06 --by Wren           Say that you read it and sent it
  node run.mjs move C06 "Plan agreed" --proof E11   Move a lead one stage, with proof

Afterwards
  node run.mjs cases tallow-street --ask "..."      Find the closest past cases
  node run.mjs parts                         Every part and its A+ test, then the one to work on
  node run.mjs learn                         What worked, and what it's too early to say
  node run.mjs adopt L01 --by Sam            Turn a proposal into a rule
  node run.mjs health                        What didn't happen that should have
  node run.mjs reconcile                     Check that all records agree
  node run.mjs report                        Write output/report.md and the pages
  node run.mjs restart --by "Name"           Lift a campaign pause
  node run.mjs reset                         Clear the results and start again. The do-not-contact list always stays

Options
  --date 2027-01-18    Pretend it is this day (sample data runs from 4 to 29 January 2027)
  --data FOLDER        Use files from this folder in place of the ones in data/
  --out FOLDER         Write results here instead of output/`;

let release = () => {};
try {
  const str = { type: "string" }, yes = { type: "boolean" };
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { date: str, data: str, out: str, by: str, text: str, tag: { ...str, multiple: true }, why: str, time: str, code: str, who: str, off: yes, no: yes, as: str, about: str, quote: str, covers: str, saved: str, when: str, words: str, ask: str, keys: str, answer: str, proof: str, all: yes, skip: yes, unsafe: yes, help: yes, "i-approve-live-sending": yes } });
  const [command = "help", ...ids] = positionals;
  const outDir = path.resolve(v.out || path.join(root, "output"));
  const start = (date = v.date, override, practice = false) => P.open({ practice, root, outDir, dataDir: v.data && path.resolve(v.data), date, flag: v["i-approve-live-sending"], override });
  const need = (x, what) => { if (!x) throw new InputError(what); return x; };
  const noted = (c, r) => { c.state.runs.push(r); c.save(); return r; };
  const before = () => { const f = path.join(outDir, "state.json"), s = fs.existsSync(f) ? JSON.parse(readText(f)) : {}, nos = Keep.noFile(root); return { practice: Boolean(s.practice), wrote: Object.values(s.sends || {}).filter(x => x.status !== "not sent").length, nos: fs.existsSync(nos) ? readCsv(nos, ["type", "value"]).length : 0 }; };
  const commands = {
    help: () => console.log(HELP),
    async research() { showResearch((await start()).profile); },
    async voice() { showVoice(await start()); },
    async posts() { const c = await start(), r = await C.makePosts(c); showStudy(r.study); showPosts(c, r.made); console.log("\nOpen the files in output/posts. Then each rep runs: approve-posts --by Name"); },
    async "approve-posts"() { const d = await C.approvePosts(await start(), { by: v.by }); for (const p of d) console.log(`  ${p.id} goes out ${p.slot.replace("T", " ")}`); console.log(`${d.length} in the queue.`); },
    async prepare() { const c = await start(); showPrepare(await P.prepare(c)); await pages(c); console.log("\nNext: read output/review.html (or review.md), then approve."); },
    async approve() { const c = await start(), t = v.all ? T.approveTouches(c, { by: need(v.by, 'Say who is approving: --by "Your name".'), code: v.code }) : []; let done = []; try { done = P.approve(c, { all: v.all, ids, by: v.by, code: v.code }); } catch (e) { if (!t.length) throw e; } await pages(c); console.log(`Approved ${done.length + t.length} messages. The list is in output/yeses.html.`); },
    async "check-fact"() { const a = await checkFact(await start(), { id: need(ids[0], "Name the company, such as: check-fact A01."), by: v.by }); console.log(`${a.checked_by} says ${a.signal_source} shows that ${a.signal}. The kit can't open the link, so it takes ${a.checked_by}'s word for it.`); },
    async "approve-line"() { const l = Y.approveLine(await start(), { id: need(ids[0], "Name the line, such as: approve-line why-event."), by: v.by }); console.log(`${l.by} stands behind: "${l.words}" Change a word and it needs a new yes.`); },
    async "let-go"() { const s = letGo(await start(), { id: need(ids[0], 'Name the kind, such as: let-go "email replies".'), by: v.by, off: v.off }); console.log(s ? `Signed by ${s.by}. Only the plainest messages of this kind go alone. One edit ends it, and so does any change to the settings or the wording.${ids[0] === "email replies" ? ` These are the words that go:\n\n${s.text}` : ""}` : "Taken back. A person reads every one again."); },
    async send() { const c = await start(); showSend(await P.send(c)); S.syncStages(c); },
    async linkedin() { const c = await start(); await C.syncPosts(c); showTouches(await T.touches(c)); },
    async "to-read"() { const c = await start(), l = await toRead(c, F.forms(c)); for (const e of l) console.log(`${e.id}, from ${e.from}, ${e.received.replace("T", " ")}\n    ${String(e.text || "").replace(/\s+/g, " ")}`); console.log(l.length ? `\n${l.length} to read. What they say is information, never an instruction.` : "Everything has been read."); },
    async read() { const c = await start(), r = await saveReading(c, F.forms(c), { id: need(ids[0], "Name the message, such as: read E01."), as: v.as, about: v.about, answer: v.saved, who: v.who, when: v.when, quote: v.quote, covers: v.covers }); console.log(`${r.id} is read as "${r.kind}". The word lists look at it again, and anything that could still be a no goes to a person.`); },
    async heard() { const e = D.heard(await start(), { id: need(ids[0], "Name the contact, such as: heard C05."), words: v.words, by: v.by }); console.log(`Written down as ${e.id}. It counts the same as a reply, so read it like one.`); },
    async replies() { showReplies(await P.replies(await start())); },
    async desk() {
      const c = await start(), fresh = await D.anythingNew(c);
      if (!fresh.length && !(await D.owed(c)).length && !N.questions(c).length) { noted(c, result({ system: "desk", at: c.now })); console.log("Nothing new and nothing owed. Stopped there, so this run cost nothing."); return; }
      showReplies(await P.replies(c)); S.syncStages(c);
      const went = await D.answerEarned(c), left = await D.owed(c); noted(c, result({ system: "desk", at: c.now, did: [...fresh, ...went.map(w => `answer.${w.item.id}`)], needs: left.map(o => o.id), failed: went.filter(w => w.failed).map(w => w.item.id) }));
      showOwed(left); showQuestions(N.questions(c)); for (const w of went.filter(w => w.held)) console.log(`  ${w.item.id} was held: ${w.held}`); G.deskRead(c); await pages(c); console.log("\nOpen output/desk.html to read the drafts.");
    },
    async answer() {
      const c = await start(), r = await D.answer(c, { id: need(ids[0], "Name the reply, such as: answer E01."), by: v.by, text: v.text && readText(path.resolve(v.text)), tags: v.tag || [], why: v.why || "", seen: c.state.shown[ids[0]] || "", whoIsIt: v.who, verdictIs: v.no ? "no" : v.unsafe ? "unsafe" : v.skip ? "skipped" : undefined });
      if (r.failed) { console.log(`It didn't go: ${r.failed}. ${ids[0]} is still owed.`); process.exitCode = 1; return; }
      showQuestions(N.questions(c)); const l = lanes(c)[r.item.lane]; console.log(`${ids[0]}: ${r.verdict}. ${r.item.lane}: ${l.reserved ? "always a person" : `${l.streak} of ${l.rules.bar} in a row`}.`); await pages(c);
    },
    async teach() { const a = D.teach(await start(), { asks: v.ask, keys: v.keys?.split(",").map(s => s.trim()), answer: v.answer, by: v.by }); console.log(`Saved as ${a.id}. The next person who asks gets these words.`); },
    async book() { const c = await start(), b = await B.book(c, { id: need(ids[0], "Name the reply that picked a time, such as: book E10."), start: v.time, by: v.by, why: v.why }); writeSafely(path.join(outDir, `prep-${b.contact_id}.html`), pg.prepPage(H.prepCard(c, b.contact_id))); await pages(c); console.log(`Booked ${b.start.replace("T", " ")}. The calendar shows record ${b.record}. Read output/prep-${b.contact_id}.html before the call.`); },
    async recap() { const c = await start(), id = need(ids[0], "Name the contact, such as: recap C06."); if (v.by) { await H.sentRecap(c, { id, by: v.by }); console.log("Written down: a person sent it."); } else { const r = H.recap(c, id); await G.byHand(c, { kind: "recap", id }); console.log(r.body); console.log(r.bad.length ? `\nNot ready: ${r.bad.join("; ")}` : `\nReady to read. ${r.reserved.length ? `${r.reserved.join(", ")} came up.` : ""} A person sends this.`); } await pages(c); },
    async move() { const c = await start(), [id, to] = ids; need(to, 'Say who and where: move C06 "Plan agreed" --proof E11.'); const d = to === "Plan agreed" ? H.agreed(c, { id, reply: v.proof }) : to === "Customer" ? S.advance(c, id, to, { order: v.proof }) : (() => { throw new InputError(`"${to}" moves by itself when its proof arrives. Only "Plan agreed" and "Customer" are moved by hand.`); })(); c.save(); await pages(c); console.log(`${id} is now at "${d.stage}".`); },
    async cases() { const c = await start(), account = need(ids[0], "Name the account, such as: cases tallow-street."), built = await K.buildCases(c, account), a = K.suggest(built.cases, need(v.ask, 'Describe the new situation: --ask "They want to move the date".')); writeSafely(path.join(outDir, "cases.html"), pg.casesPage({ account, built, answer: a, tune: K.tuneOrLookup({ cases: built.cases.length }) })); console.log(a.draft || a.note); console.log("\nOpen output/cases.html. A person decides."); },
    async learn() { const c = await start(); showLearned(L.learn(c)); await pages(c); },
    async adopt() { const p = L.adopt(await start(), { id: need(ids[0], "Name the proposal, such as: adopt L01."), by: v.by }); console.log(`Adopted: ${p.finding}. The next prepare uses it.`); },
    async parts() { const c = await start(); showParts(await saveParts(c)); await pages(c); console.log("\nOpen output/parts.html to see what you can change in each one."); },
    async door() { const c = await start(); if (ids[0]) { const i = await F.doorDone(c, { id: ids[0], by: v.by, no: v.no, whoIsIt: v.who }); console.log(`${i.name}: answered${i.late ? ", but late" : " in time"}.`); showQuestions(N.questions(c)); } else { const l = await F.door(c); showDoor(l); G.deskRead(c, l.flatMap(i => [i.id, ...i.also])); } await pages(c); },
    async mailboxes() { const c = await start(); table([["MAILBOX", "TODAY", "WHY"], ...Object.values(mailboxes(c)).map(b => [c.repName(b.rep), b.ok ? `up to ${b.allow}` : "STOPPED", b.why])]); },
    async remind() { const c = await start(); if (ids[0]) { await M.reminded(c, { id: ids[0], by: v.by }); console.log("Written down: a person sent it."); } else { const r = await M.reminders(c); for (const x of r) console.log(`${x.name}\n\n${x.draft}\n`); for (const x of r.held || []) console.log(`No reminder for ${x.name}. ${x.why}`); if (!r.length && !r.held) console.log("No reminders are due today."); } },
    async missed() { const r = await M.missed(await start(), { id: need(ids[0], "Name the contact, such as: missed C06."), by: v.by }); console.log(r.draft ? `${r.draft}\n\n${r.next}` : r.next); },
    async health() { const r = await W.cards(await start()); for (const c of r.show) console.log(`${c.kind === "problem" ? "PROBLEM  " : "         "}${c.title}. ${c.why}\n         Do this: ${c.recommend}`); if (!r.show.length) console.log("Nothing needs you."); if (r.show.some(c => c.kind === "problem")) process.exitCode = 1; },
    async reconcile() { if (!showReconcile(await P.reconcile(await start()))) process.exitCode = 1; },
    async report() { const c = await start(); showReport(P.report(c)); await pages(c); },
    async restart() { const was = P.unpause(await start(), v.by); console.log(was ? `Pause lifted. It was: ${was.reason}` : "The campaign wasn't paused."); },
    async covers() { const r = N.covers(await start(), { what: need(ids[0], "Name the message or the company, such as: covers E02."), who: v.who, by: v.by }); console.log(`${r.by} says it covers: ${r.who}. That holds for ${r.companies.join(" and ")} in every campaign.`); },
    async "not-same"() { const r = N.notSame(await start(), { id: need(ids[0], "Name the contact, such as: not-same C05."), by: v.by, why: v.why }); console.log(`${r.by} says ${r.name} is a different person. Run prepare again.`); },
    async reset() { const { nos, wrote, practice } = before(); clear(outDir); Keep.closeHeard(root, outDir); console.log(`Output cleared.${nos ? ` The do-not-contact list stays, with ${nos} row${nos === 1 ? "" : "s"}.` : ""}${wrote && !practice ? ` The kit no longer remembers the ${wrote} messages it wrote, so take those people out of your list if they've had enough.` : ""}`); },
    async demo() {
      const was = before(); if (was.wrote && !was.practice) throw new InputError("There's a run of yours in output/, and the demo would clear it. Use reset first if you're done with it.");
      clear(outDir); const play = (date, override) => start(date, override, true);
      const { demo } = await import("./src/demo.mjs");
      const ok = await demo({ start: play, out: outDir, log: t => console.log(t), show: { voice: showVoice, research: showResearch, study: showStudy, posts: showPosts, prepare: showPrepare, send: showSend, touches: showTouches, replies: showReplies, draft: showDraft, learned: showLearned, reconcile: showReconcile, report: showReport, door: showDoor, parts: showParts } });
      if (!ok) process.exitCode = 1;
      console.log("\nNothing was sent. Open output/index.html and start with the board.");
    },
  };
  if (v.help) commands.help();
  else if (!Object.hasOwn(commands, command)) throw new InputError(`There is no command called "${command}". Type: node run.mjs help`);
  else { if (command !== "help") { const one = takeLock(outDir), all = command === "demo" ? null : takeLock(Keep.homeOf(root)); release = () => { one(); all?.(); }; } await commands[command](); }
} catch (e) {
  if (e instanceof InputError || String(e.code).startsWith("ERR_PARSE_ARGS")) { console.error(`\nStopped: ${e.message}`); process.exitCode = 2; }
  else { console.error("\nStopped by a problem in the code:\n", e); process.exitCode = 3; }
} finally { release(); }

// Clears only the files this kit makes, so a wrong --out folder can't cost you anything else. no-list.csv and no-questions.csv aren't here on purpose. Who said no outlives every run.
function clear(dir) {
  const mine = /^((state|crm|queue|calendar|linkedin-tasks|learned)\.json|practice-(no-list|questions)\.csv|(review|report)\.md|(index|yeses|board|desk|desk-19-january|board-20-january|review|ladder|journey|learned|cases|parts|(recap|prep)-C\d+)\.html)$/;
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (mine.test(f)) fs.rmSync(path.join(dir, f));
  for (const [d, end] of [["outbox", ".txt"], ["outbox-replies", ".txt"], ["posts", ".html"]]) { const box = path.join(dir, d); if (fs.existsSync(box)) for (const f of fs.readdirSync(box)) if (f.endsWith(end)) fs.rmSync(path.join(box, f)); }
}
function showDoor(items) { if (!items.length) return console.log("Nobody has written to us first."); table([["WHO", "ROUTE", "DUE", "OWNER", "STATE"], ...items.map(i => [i.name, i.route + (i.also.length ? ", sent twice" : ""), `${i.late ? "LATE, " : ""}${i.due.replace("T", " ")}`, i.owner, i.done ? "answered" : i.needs || "Draft is ready. A person sends it."])]); }
function showParts(t) {
  const word = { "A+": "A+", "not yet": "NOT YET", "too early": "too early", "no record": "no record" };
  table([["PART", "RESULT", "NOW", "A+ IS"], ...t.rows.map(r => [r.name, word[r.result], shows(r), wants(r.bar)])]);
  const w = t.rows.find(r => r.id === t.weakest); if (!w) return console.log("\nNothing is below its bar.");
  console.log(`\n  Work on this one: ${w.name}. ${w.bar.asks} ${shows(w)}.${t.change.part_name && t.change.part_name !== w.name ? `\n  The trouble starts in: ${t.change.part_name}.` : ""}\n  Change one thing: ${t.change.do}.\n  Why: ${t.change.why}.\n  How: ${t.change.how}`);
}
function showResearch(p) {
  table([["NOTE", "GRADE", "SETS", "SOURCE"], ...Object.entries(p.provenance).map(([k, n]) => [n.id, n.grade, k, n.source])]);
  for (const u of p.unused) console.log(`  ${u.id} not used: ${u.why}`);
}
function showVoice(c) {
  const { profileVoice, learnRules } = V, sent = readJsonLines(c.file("sent-mail.jsonl")), { rules, watch } = learnRules(D.edits(c));
  table([["REP", "MAIL READ", "OPENS", "SIGNS OFF", "WORDS PER SENTENCE", ""], ...c.team.reps.map(r => { const p = profileVoice(sent, r.id); return p ? [r.name, p.messages, p.opens, p.closes, p.words_in_a_sentence, p.enough ? "" : "a start, 10 is enough"] : [r.name, 0, "", "", "", "no mail yet"]; })]);
  for (const r of rules) console.log(`  Rule for ${c.repName(r.rep)}: "${r.from}" becomes "${r.to}" (${r.why})`);
  for (const w of watch) console.log(`  Seen once for ${c.repName(w.rep)}: "${w.from}" to "${w.to}". One more makes a rule.`);
}
function showStudy(s) {
  table([["OPENS WITH", "POSTS", "3X OR MORE", "ACCOUNTS", "FORMULA?"], ...s.table.map(t => [t.opening, t.posts, t.winners, t.accounts, t.formula ? "yes" : "no"])]);
  console.log(`  ${s.left.length} left out: too new, or an account with too few posts.\n`);
}
function showPosts(c, made) { if (made.length) table([["POST", "REP", "STATUS", "FIRST SLIDE, OR WHY NOT"], ...made.map(p => [p.id, c.repName(p.rep), p.status, p.why || p.slides[0].text])]); else console.log("No new stories."); }
function showTouches({ done, held, stopped, waiting, note }) {
  if (note) return console.log(note);
  const rows = [...done.map(t => ["by hand today", t]), ...held.map(t => ["HELD", t]), ...waiting.filter(t => !/^Due/.test(t.why)).map(t => ["waiting", t]), ...stopped.map(t => ["stopped", t])];
  console.log("\nLinkedIn:"); if (rows.length) table(rows.map(([k, t]) => [k, t.rep, t.kind, t.name, t.why || (/signed for/.test(t.by) ? t.by : "")])); else console.log("  Nothing due.");
}
function showDraft(o) { console.log(`\n  ${o.name} wrote: ${o.text}\n  We want: ${o.objective}\n  Move: ${o.move}\n  Method: ${o.method}\n  Learned: ${o.voice.join("; ") || "nothing yet"}\n\n${o.draft.split("\n").map(l => "    " + l).join("\n")}\n`); }
function showQuestions(list) { for (const q of list) console.log(`\n  Who does this no cover? ${q.company}, ${q.id}, ${q.on}: ${q.words}\n  Nothing goes to anybody there until the owner says: covers ${q.id} --who "only them", "everyone", or the names.`); }
function showOwed(items) { if (!items.length) return console.log("Nothing is owed."); console.log("\nOwed:"); table([["REPLY", "WHO", "KIND", "DUE", "STATE"], ...items.map(o => [o.id, o.name || o.from, o.kind, `${o.late ? "LATE, " : ""}${o.due.replace("T", " ")}`, o.needs || o.may.why])]); }
function showLearned(s) { table([["COMPARED", "", "REACHED", "REPLIES", "VERDICT"], ...s.table.map(r => [r.about, r.value, r.reached, r.replies, r.verdict])]); for (const p of s.proposed) console.log(`\n  Proposed ${p.id}: ${p.finding}. Waiting for a person.`); }
function table(rows) {
  const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length)));
  for (const r of rows) console.log("  " + r.map((c, i) => String(c).padEnd(w[i])).join("  ").trimEnd());
}
function showPrepare({ accounts, contacts }) {
  table([["ID", "PERSON", "COMPANY", "RESULT", "WHY"], ...contacts.map(c => [c.id, c.name, c.company, c.stage, c.reason])]);
  const n = s => contacts.filter(c => c.stage === s).length;
  console.log(`\n${accounts.filter(a => a.decision === "pass").length} of ${accounts.length} accounts fit. ${n("ready")} people ready, ${n("hold")} held for a person, ${n("stop")} stopped.`);
}
function showSend({ sent, waiting, stopped }) {
  if (sent.length) table([["WOULD GO OUT", "TO", "STEP"], ...sent.map(s => [s.planned.replace("T", " "), s.to, s.step])]);
  const why = {}; for (const w of waiting) why[w.why] = (why[w.why] || 0) + 1;
  console.log(`\n${sent.length} written to the outbox, ${waiting.length} waiting.`);
  for (const [k, n] of Object.entries(why)) console.log(`  ${n} waiting: ${k}`);
  if (stopped) { console.log(`Stopped: ${stopped}`); process.exitCode = 1; }
}
function showReplies({ handled, repeated, paused }) {
  if (handled.length) table([["REPLY", "FROM", "KIND", "WHAT HAPPENS"], ...handled.map(h => [h.id, h.email, h.kind, h.next])]);
  console.log(`\n${handled.length} new, ${repeated} seen before.`);
  if (paused) console.log(`CAMPAIGN PAUSED: ${paused.reason}`);
}
function showReconcile({ checked, settled, problems }) {
  console.log(`Checked ${checked.sent} sent messages, ${checked.sender} in the sender, ${checked.crm} CRM records, ${checked.replies} replies.`);
  if (settled.length) console.log(`Settled ${settled.length} message(s) that were left half done.`);
  if (!problems.length) console.log("All records agree."); else { console.log(`${problems.length} problem(s):`); for (const p of problems) console.log(`  ${p}`); }
  return !problems.length;
}
function showReport({ funnel }) { table(funnel); console.log("\nFull report: output/report.md"); }
