// Four weeks in a few seconds. Every person, company and message is made up, and the "people" who decide are played by this file.
import * as P from "./pipeline.mjs";
import { makePosts, approvePosts, syncPosts, credible } from "./content.mjs";
import { touches, approveTouches } from "./touches.mjs";
import { owed, answer, teach } from "./desk.mjs";
import { deskRead } from "./gate.mjs";
import { book, sayTime } from "./booking.mjs";
import { syncStages, advance } from "./stages.mjs";
import { prepCard, recap, sentRecap, agreed } from "./handoff.mjs";
import { buildCases, suggest, tuneOrLookup } from "./cases.mjs";
import { learn, adopt } from "./learn.mjs";
import { cards } from "./health.mjs";
import { lanes } from "./ladder.mjs";
import { result } from "./spine.mjs";
import { scoreAccount } from "./score.mjs";
import { compileProfile } from "./research.mjs";
import { prepPage, casesPage, deskPage } from "./pages.mjs";
import { pages, saveParts } from "./report.mjs";
import { door, doorDone } from "./door.mjs";
import { reminders, reminded } from "./meetings.mjs";
import { readText, writeSafely } from "./files.mjs";
import { waitingCode } from "./yes.mjs";
import { compare } from "./voice.mjs";
import path from "node:path";

export async function demo({ start, out, show, log }) {
  const say = t => log(`\n=== ${t} ===`), yes = c => ({ by: "Sam", code: waitingCode(c) }), streak = c => { const l = lanes(c)["email replies"]; return `${l.streak} of ${l.rules.bar}`; };
  const morning = async at => { const c = await start(at); await syncPosts(c); const r = await P.replies(c); syncStages(c); c.state.runs.push(result({ system: "desk", at: c.now, did: r.handled.map(h => h.id) })); deskRead(c); return { c, r }; };
  let c = await start("2027-01-04T09:00");

  say("Mon 4 Jan. Research becomes rules");
  show.research(c.profile);
  say("Mon 4 Jan. What works for this buyer, and a page for each rep");
  const made = await makePosts(c); show.study(made.study); show.posts(c, made.made);
  for (const r of c.team.reps) await approvePosts(c, { by: r.name });
  log("Each rep said yes to their own posts. They go out one a day, on Mondays, Tuesdays and Thursdays.");

  say("Mon 4 Jan. How each rep writes");
  show.voice(c);

  c = await start("2027-01-12"); await syncPosts(c);
  say("Tue 12 Jan. Who has earned the right to invite people?");
  for (const r of c.team.reps) { const g = credible(c, r.id); log(`  ${g.ok ? "OPEN" : "HELD"}  ${g.why}`); }
  say("Tue 12 Jan. Find people, check them, draft, approve, send");
  show.prepare(await P.prepare(c)); await pages(c);
  log(`\nThe demo says yes for you, because the people are made up: ${P.approve(c, { all: true, ...yes(c) }).length} messages.`);
  show.send(await P.send(c)); show.touches(await touches(c)); syncStages(c);
  c = await start("2027-01-13"); say("Wed 13 Jan. The rest of the first messages"); show.send(await P.send(c)); await touches(c); syncStages(c);

  let m = await morning("2027-01-14T09:00"); c = m.c;
  say("Thu 14 Jan. Replies first, then LinkedIn"); show.replies(m.r); show.touches(await touches(c)); await pages(c);
  log(`An invite never goes without a yes. Sam reads them and says yes: ${approveTouches(c, yes(c)).length}.`); show.touches(await touches(c));
  say("Thu 14 Jan. Nineteen in a row, and then an edit");
  log(`Email replies sent with no change: ${streak(c)}.`);
  const ines = (await owed(c)).find(o => o.id === "E01"), sent = ines.draft.replace("Thanks for getting back to me.", "Good to hear from you.").replace("If you'd rather read first, that's fine.", "If you'd rather read it first, that's fine too.");
  const down = await start("2027-01-14T09:10", { replySender: { send: async () => { throw new Error("mailbox did not answer"); }, lookup: async () => ({ status: "not sent" }), list: async () => [] } });
  const tried = await answer(down, { id: "E01", by: "Wren", text: sent, tags: ["wording"] });
  log(`First try to answer ${ines.name}: ${tried.failed}. Still owed: ${tried.still_owed ? "yes" : "no"}.`);
  c = await start("2027-01-14T09:20");
  const did = await answer(c, { id: "E01", by: "Wren", text: sent, tags: ["wording"], why: "I'd never write thanks for getting back to me" });
  log(`Second try went. Wren changed the draft, so ${Math.round(did.diff.share * 100)}% of the words survived: ${compare(ines.draft, sent).kind}.`);
  log(`Email replies sent with no change: ${streak(c)}. One edit, back to zero.`);
  await answer(c, { id: "E03", by: "Odette", text: "Hello Omar,\n\nOur price list has a public library rate. I'll call you at eleven and we can go through it.\n\nOdette" });
  log("Omar asked about price. Odette answered that one in her own words, because price is never automatic.");
  const again = await makePosts(c); show.posts(c, again.made); await approvePosts(c, { by: "Luca" });

  c = await start("2027-01-14T11:10"); say("Thu 14 Jan. Three people write to us first"); show.replies(await P.replies(c));
  show.door(await door(c)); for (const [id, by] of [["D01", "Luca"], ["D03", "Odette"], ["D04", "Sam"]]) await doorDone(c, { id, by });
  log("Bea sent the form twice and gets one answer. Femi asked about price, so Odette writes that herself. Ivan already knows Sam, so he stays with Sam.");

  m = await morning("2027-01-15T12:00"); c = m.c;
  say("Fri 15 Jan. A message to somebody who accepted"); show.replies(m.r);
  await answer(c, { id: "E06", by: "Wren", verdictIs: "skipped", why: "It tried to give the kit orders" }); await answer(c, { id: "E07", by: "Sam", verdictIs: "skipped", why: "Nobody we wrote to" });
  show.touches(await touches(c)); log(`Wren reads the message and says yes: ${approveTouches(c, { by: "Wren", code: waitingCode(c) }).length}.`); show.touches(await touches(c));

  m = await morning("2027-01-18"); c = m.c; say("Mon 18 Jan. Follow-ups to people who stayed quiet"); show.send(await P.send(c)); show.touches(await touches(c));

  m = await morning("2027-01-19T10:30"); c = m.c;
  say("Tue 19 Jan. Colin answers, and the draft has learned"); show.replies(m.r);
  let items = await owed(c); const colin = items.find(o => o.id === "E08"); show.draft(colin);
  writeSafely(path.join(out, "desk-19-january.html"), deskPage({ now: c.now, items }));
  await answer(c, { id: "E08", by: "Wren" }); log(`Wren sent it as written. Email replies: ${streak(c)}.`);
  log(`Grace asked something new: "${items.find(o => o.id === "E09").text}" ${items.find(o => o.id === "E09").needs}`);
  teach(c, { asks: "Do you need somewhere to park a van?", keys: ["van", "park", "parking"], answer: "No van. We come by cargo bike, so a door we can wheel it through is enough.", by: "Odette" });
  await answer(c, { id: "E09", by: "Odette" }); log(`Odette answered it once. The next person who asks gets the same words. Email replies: ${streak(c)}.`);

  m = await morning("2027-01-20T09:30"); c = m.c;
  say("Wed 20 Jan. A time, a calendar check, a booking"); show.replies(m.r);
  const b = await book(c, { id: "E10", by: "Wren" }); log(`Booked ${sayTime(b.start)}. The calendar shows record ${b.record}.`);
  writeSafely(path.join(out, "prep-C06.html"), prepPage(prepCard(c, "C06"))); await pages(c);
  writeSafely(path.join(out, "board-20-january.html"), readText(path.join(out, "board.html"))); log("The prep card is in prep-C06.html. Wren takes the call. The kit doesn't.");

  c = await start("2027-01-20T15:00"); for (const r of await reminders(c)) { log(`The call is tomorrow, so a reminder is drafted for ${r.name}. Wren reads it and sends it.`); await reminded(c, { id: r.contact_id, by: "Wren" }); }

  m = await morning("2027-01-21T15:10"); c = m.c;
  say("Thu 21 Jan. After the call"); show.touches(await touches(c));
  const r = recap(c, "C06"); log(`Recap drafted from Wren's note. Still unknown: ${r.gaps.join(", ")}. ${r.reserved.join(", ")} came up, so a person sends it.`);
  await sentRecap(c, { id: "C06", by: "Wren" });

  m = await morning("2027-01-22T09:30"); c = m.c;
  say("Fri 22 Jan. Colin says yes to the plan"); show.replies(m.r); show.send(await P.send(c));
  try { advance(c, "C06", "Customer", { order: "LOOP-2031" }); } catch (e) { log(`Tried to jump ahead. ${e.message}`); }
  log(`Now at: ${agreed(c, { id: "C06", reply: "E11" }).stage}.`);

  m = await morning("2027-01-29T10:00"); c = m.c;
  say("Fri 29 Jan. A customer, and what we learned"); show.replies(m.r);
  log(`Order LOOP-2031 is signed. Colin is now at: ${advance(c, "C06", "Customer", { order: "LOOP-2031" }).stage}.`); c.save();
  const L = learn(c); show.learned(L);
  say("Fri 29 Jan. Every part has a bar. Which one is holding us back?"); show.parts(await saveParts(c));
  adopt(c, { id: L.proposed[0].id, by: "Sam" });
  const next = await start("2027-01-29T10:05"), quill = (await next.accounts.list()).find(a => a.id === "A06");
  log(`Sam approved it. If we started again today, Quill Architects would ${scoreAccount(quill, next.profile, "2027-01-12T09:30").decision === "stop" ? "be left out" : "still be written to"}.`);

  say("Fri 29 Jan. Looking after customers");
  const built = await buildCases(next, "tallow-street"), ask = "Northgate has lost its room to another team and wants to move the session. It's three days away.", s = suggest(built.cases, ask), tune = tuneOrLookup({ cases: built.cases.length, reviewed_pairs: next.state.edits.length + 4 });
  log(`${built.entries} old emails and notes became ${built.cases.length} records. ${built.refused.length} had no decision in it.`); log(`New situation: ${ask}`); log(s.draft); log(`Train a model on this? ${tune.advice}. ${tune.because[0]}.`);
  writeSafely(path.join(out, "cases.html"), casesPage({ account: "Tallow Street Studios", built, answer: s, tune }));

  say("Fri 29 Jan. Do the records agree?"); const ok = show.reconcile(await P.reconcile(next));
  say("Fri 29 Jan. Report"); show.report(P.report(next));
  const waiting = await cards(next); log(`\n${waiting.show.length} things wait for a person:`); for (const x of waiting.show) log(`  ${x.title}: ${x.recommend}`);
  await pages(next);
  return ok;
}
