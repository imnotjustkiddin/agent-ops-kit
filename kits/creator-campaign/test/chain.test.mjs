import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadChain, checkChain, mayPost, payable, readyToPay, disclosure, reading, isPerson } from "../lib/chain.mjs";
import { todayList, firstCuts } from "../lib/today.mjs";
import { decide, startNext } from "../lib/next.mjs";
import { parseCsv } from "../lib/sheets.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), LOOP = path.join(root, "loop-example"), BLANK = path.join(root, "blank");
const copy = () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "chain-")), "c"); fs.cpSync(LOOP, d, { recursive: true }); return d; };
const swap = (d, f, a, b) => { const p = path.join(d, f), t = fs.readFileSync(p, "utf8"); assert.ok(t.includes(a), a); fs.writeFileSync(p, t.replace(a, b)); return d; };
const breaks = (f, a, b, want) => { const p = checkChain(loadChain(swap(copy(), f, a, b))).problems; assert.ok(p.some((x) => want.test(x)), `${f}: ${p.join("\n") || "nothing was found"}`); };
const run = (...a) => spawnSync(process.execPath, [path.join(root, "run.mjs"), ...a], { encoding: "utf8" });

test("Loop's chain holds, and on every day along the way", () => { assert.deepEqual(checkChain(loadChain(LOOP)).problems, []); for (const d of ["2027-01-06", "2027-01-16", "2027-02-01", "2027-02-17", "2027-03-01", "2027-03-09"]) assert.deepEqual(checkChain(loadChain(LOOP, { asOf: d })).problems, [], d); });
test("a wrong id is found on every sheet it can be wrong on", () => {
  breaks("04-creators.csv", "Away in week 3,C1", "Away in week 3,C9", /C9 isn't in/); breaks("05-outreach-log.csv", "M1,C1", "M1,C9", /C9 isn't in/); breaks("06-deals.csv", "K1,C1", "K1,C9", /C9 isn't in/); breaks("03-budget.csv", "for 30 days,C1", "for 30 days,C9", /C9 isn't in/); breaks("09-approval-log.csv", "2027-02-25,C1", "2027-02-25,", /has no creator_id/); breaks("10-codes.csv", "C1,NIA", "C9,NIA", /C9 isn't in/); breaks("11-posts.csv", "P1,C1", "P1,C9", /C9 isn't in/); breaks("12-payouts.csv", "Y1,C1", "Y1,C9", /C9 isn't in/); breaks("04-sourcing.csv", "C1,Nia", "Nia,Nia", /letter C and a number/); breaks("04-creators.csv", "Nia Okafor", "Nina Okafor", /C1 is Nia Okafor/); breaks("04-sourcing.csv", "C6,Theo", "C5,Theo", /C5 is there twice/);
});
test("nobody gets a deal, a code or money without being hired, and a hire needs a yes", () => { breaks("04-creators.csv", "4.00,Hire", "4.00,Reserve", /Priya Raman isn't marked Hire/); breaks("05-outreach-log.csv", "2027-01-09,yes", "2027-01-09,maybe", /no yes in/); breaks("10-codes.csv", "C2,PRIYA,loop.example/priya,2027-01-18,Dana,from_priya\n", "", /needs one row in 10-codes/); });
test("the fee, the budget line and the payouts are one number", () => { breaks("06-deals.csv", "2,3,1200", "2,3,1300", /fee is \$1,300, but the budget line B1 says \$1,200/); breaks("12-payouts.csv", "Second video,900", "Second video,950", /payouts add up to \$1,850/); breaks("06-deals.csv", "C1,B1", "C1,B2", /isn't this creator's budget line/); });
test("a video needs its own yes, from a person, for that creator", () => {
  breaks("11-posts.csv", "K1,A5", "K1,A1", /A1 says "Change"/); breaks("11-posts.csv", "K1,A5", "K1,A2", /already used/); breaks("11-posts.csv", "K1,A5", "K1,A6", /different creator/); breaks("11-posts.csv", "K1,A5", "K1,", /Nobody has approved/); breaks("09-approval-log.csv", "2027-02-05,Sam", "2027-02-05,AI", /no person's name/); breaks("09-approval-log.csv", "2027-02-05,Sam,yes,yes", "2027-02-05,Sam,yes,no", /facts and the ad label/); breaks("11-posts.csv", "2027-02-16,2027-02-16", "2027-02-16,2027-02-03", /went up before A5/);
  const c = loadChain(LOOP, { asOf: "2027-01-16" }); assert.match(mayPost(c, c.posts[0]), /Nobody has approved/); const all = loadChain(LOOP); assert.equal(mayPost(all, all.posts[0]), null);
});
test("every part of the ad label is checked, on every frame", () => { const ok = loadChain(LOOP).posts[0]; assert.deepEqual(disclosure(ok), []); for (const [k, v] of [["said_out_loud", "no"], ["shown_on_screen", ""], ["platform_label", "no"], ["frames_labeled", "2"], ["checked_by", ""]]) assert.equal(disclosure({ ...ok, [k]: v }).length, 1, k); });
test("ads stop when the deal says", () => breaks("11-posts.csv", "2027-03-18", "2027-04-18", /ads may run until 2027-03-18/));
test("pay waits for the work, and a person's name is on it", () => {
  const c = loadChain(LOOP, { asOf: "2027-02-17" }), y = (id) => c.payouts.find((p) => p.pay_id === id); assert.equal(payable(c, y("Y3")), null); assert.match(payable(c, y("Y4")), /1 of 2 videos/); breaks("12-payouts.csv", "2027-02-25,Sam", "2027-02-25,bot", /a person pays/); breaks("12-payouts.csv", "2027-02-25,Sam", "2027-03-20,Sam", /after the due date/); breaks("11-posts.csv", "P4,C2,K2,A6,2027-02-18,2027-02-18", "P4,C2,K2,A6,2027-02-18,", /paid too early/); assert.ok(!isPerson("Assistant"));
});
test("codes are different, tested first and tied to a column", () => { breaks("10-codes.csv", "C2,PRIYA", "C2,nia", /isn't unique/); breaks("10-codes.csv", "nia,2027-01-18", "nia,2027-01-28", /nobody tested NIA/); breaks("10-codes.csv", "Dana,from_priya", "Dana,from_someone", /no column called/); breaks("10-codes.csv", "Dana,from_priya", "Dana,from_nia", /from_priya belongs to nobody/); });
test("day 7 and day 30 come from the weekly count", () => { const c = loadChain(LOOP); assert.deepEqual(reading(c, "C1", 30), { date: "2027-02-25", counted_to: "2027-02-20", check_ins: 21, goal: "" }); assert.deepEqual(reading(c, "ALL", 30), { date: "2027-02-25", counted_to: "2027-02-20", check_ins: 29, goal: 24 }); assert.equal(reading(c, "C2", 7).check_ins, 3); breaks("11-day-readings.csv", "2027-02-20,21", "2027-02-20,28", /should be 21/); breaks("11-day-readings.csv", "29,24", "29,20", /goal that week was 24/); });
test("decisions use the real cost and cover everyone hired", () => { breaks("13-decisions.csv", "Keep,33.33", "Keep,30.00", /cost 33.33/); breaks("13-decisions.csv", "D2,C2", "D2,C3", /isn't somebody you hired/); breaks("13-decisions.csv", "D2,C2", "D2,C3", /Priya Raman has no decision/); });
test("today: what waits, what's ready and what's late", () => {
  const on = (d, f = LOOP) => todayList(loadChain(f, { asOf: d }), d), t = on("2027-02-17"); assert.equal(t.late.length, 0); assert.ok(t.due.some((x) => /Pay \$600 to Nia/.test(x.title))); assert.ok(t.wait.some((x) => /Y4/.test(x)));
  assert.ok(on("2027-02-20", swap(copy(), "11-posts.csv", "P4,C2,K2,A6,2027-02-18,2027-02-18", "P4,C2,K2,A6,2027-02-18,")).late.some((x) => /P4.*late/.test(x.title))); assert.ok(on("2027-02-15", swap(copy(), "11-weekly-results.csv", "20,24,6,4,2,3,9", "20,,,,,,")).late.some((x) => /count for 2027-02-13 is missing/.test(x.title)));
  assert.ok(on("2027-02-26", swap(copy(), "11-day-readings.csv", "R5,C1,30,2027-02-25,2027-02-20,21,,Dana\n", "")).late.some((x) => /day 30 reading for Nia/.test(x.title))); assert.ok(on("2027-03-20").late.some((x) => /Decide/.test(x.title))); assert.ok(on("2027-01-17", swap(copy(), "09-approval-log.csv", "yes,no,Change", ",,")).late.some((x) => /Answer Nia Okafor/.test(x.title)), "an answer you promised and didn't give");
});
test("a live post with no label is a problem the same day", () => assert.ok(todayList(loadChain(swap(copy(), "11-posts.csv", "2027-02-16,yes", "2027-02-16,no"), { asOf: "2027-02-16" }), "2027-02-16").late.some((x) => x.kind === "problem" && /label/.test(x.title))));
test("first cuts are counted, and approving never leaves a person's hands", () => { const l = firstCuts(loadChain(LOOP)); assert.equal(l.log.length, 4); assert.equal(l.streak, 2); assert.equal(l.reserved, true); });
test("only a person decides, once, and not before it's proposed", () => { const d = copy(); assert.throws(() => decide(d, { id: "D1", name: "bot", on: "2027-03-15" }), /A person decides/); assert.throws(() => decide(d, { id: "D9", name: "Sam", on: "2027-03-15" }), /can't find/); assert.throws(() => decide(d, { id: "D1", name: "Sam", on: "2027-03-01" }), /only proposed/); assert.equal(decide(d, { id: "D1", name: "Sam", on: "2027-03-15" }).again, false); assert.equal(decide(d, { id: "D1", name: "Sam", on: "2027-03-15" }).again, true); assert.throws(() => decide(d, { id: "D1", name: "Dana", on: "2027-03-16" }), /was decided by Sam/); });
test("the next campaign waits for the decisions, starts from them, and never writes over one", () => {
  const d = copy(), to = path.join(path.dirname(d), "next"); assert.throws(() => startNext(d, to, BLANK), /Nobody has decided/); for (const id of ["D1", "D2", "D3"]) decide(d, { id, name: "Sam", on: "2027-03-15" });
  const r = startNext(d, to, BLANK), s = parseCsv(fs.readFileSync(path.join(to, "04-sourcing.csv"), "utf8")).rows; assert.equal(s[0].creator_id, "C1"); assert.match(s[0].last_time, /Keep\. 36 check-ins .* \$33\.33/); assert.equal(s.find((x) => x.creator_id === "C6").go_to_scoring, ""); assert.match(r.note, /Ads: Stop/); assert.deepEqual(fs.readdirSync(to).sort(), fs.readdirSync(BLANK).sort()); assert.throws(() => startNext(d, to, BLANK), /already there/);
  const bad = swap(copy(), "12-payouts.csv", "Second video,900", "Second video,950"); assert.throws(() => startNext(bad, path.join(path.dirname(bad), "n"), BLANK), /Finish this campaign first/);
});
test("a blank folder says where to start, and ids typed in for you aren't rows", () => { assert.deepEqual(checkChain(loadChain(BLANK)).problems.length, 1); const d = path.join(path.dirname(copy()), "mine"); fs.cpSync(BLANK, d, { recursive: true }); fs.writeFileSync(path.join(d, "04-sourcing.csv"), "creator_id,creator,found_on,how_found,where_viewers_are,go_to_scoring,why,last_time\nC1,Ada,2027-04-01,asked,60%,,teaches,\n"); assert.deepEqual(checkChain(loadChain(d)).problems, []); });
test("broken sheets get plain words", () => { breaks("11-posts.csv", "2027-01-26,2027-01-26", "26 Jan,2027-01-26", /isn't a date/); breaks("06-deals.csv", "2,3,1200", "2,3,lots", /isn't a fee/); const d = swap(copy(), "12-payouts.csv", "pay_id", "id"); assert.throws(() => loadChain(d), /needs a column called "pay_id"/); fs.rmSync(path.join(d, "12-payouts.csv")); assert.throws(() => loadChain(d), /can't find/); assert.throws(() => loadChain(LOOP, { asOf: "Friday" }), /isn't a date/); assert.match(run("juggle").stderr, /don't know "juggle"/); assert.equal(run("check", LOOP).status, 0); assert.equal(run("check", BLANK).status, 1); });
test("nothing here can send, post or pay, and connect-here refuses", async () => { for (const f of ["run.mjs", "check-sheets.mjs", ...fs.readdirSync(path.join(root, "lib")).map((x) => `lib/${x}`), "adapters/bookings/sample.mjs", "adapters/bookings/connect-here.mjs"]) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /\bfetch\(|node:(net|http|https|tls|child_process)/, f); assert.throws((await import("../adapters/bookings/connect-here.mjs")).weeklyCounts, /hasn't been written/); });
test("the report escapes what people typed", () => { const d = swap(copy(), "13-decisions.csv", "The lowest cost", "<script>alert(1)</script>"); assert.equal(run("report", d, "--date", "2027-03-09").status, 0); const h = fs.readFileSync(path.join(d, "campaign.html"), "utf8"); assert.doesNotMatch(h, /<script/); });
test("the whole run, twice, gives the same page", () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "all-")), "o"), go = () => { const r = run("demo", d); assert.equal(r.status, 0, r.stderr); return fs.readFileSync(path.join(d, "campaign.html"), "utf8"); }, a = go(); assert.equal(a, go()); assert.match(a, /Goal met\. Money not back yet/); assert.match(a, /72 to 78/); assert.match(a, /-\$3,660/); assert.doesNotMatch(a, /undefined|NaN|https?:\/\//); });

// ---------- found in review ----------
test("pay waits for story frames, a real number of videos and a yes for each post", () => {
  const y4 = (f, a, b, d = "2027-02-20") => { const c = loadChain(swap(copy(), f, a, b), { asOf: d }); return readyToPay(c, c.payouts.find((p) => p.pay_id === "Y4")); };
  assert.equal(y4("11-posts.csv", "P4", "P4"), null); assert.match(y4("11-posts.csv", "2027-02-18,yes,yes,yes,3,3", "2027-02-18,yes,yes,yes,1,1"), /1 of 3 story frames/); assert.match(y4("11-posts.csv", "2027-02-18,yes,yes,yes,3,3", "2027-02-18,yes,yes,yes,3,all"), /label problem/); assert.match(y4("06-deals.csv", "B2,2,3", "B2,two,3"), /how many videos/); assert.match(y4("11-posts.csv", "K2,A6", "K2,A3"), /without a yes/);
  const c = loadChain(LOOP, { asOf: "2027-01-10" }); assert.match(readyToPay(c, c.payouts[0]), /isn't signed/, "the day before anyone signed");
});
test("what was spent on a creator is what was paid", () => breaks("03-budget.csv", "2,600,1200,1200", "2,600,1200,1000", /\$1,200 was paid, but the budget line B1 says \$1,000/));
test("a mistake that can't be undone is carried over, and a sum that's wrong still stops the next campaign", () => {
  const decided = () => { const d = copy(); for (const id of ["D1", "D2", "D3"]) decide(d, { id, name: "Sam", on: "2027-03-15" }); return d; }, to = (d) => path.join(path.dirname(d), "next");
  let d = swap(decided(), "12-payouts.csv", "2027-02-25,Sam", "2027-03-20,Sam"); assert.ok(checkChain(loadChain(d)).problems.length); assert.match(startNext(d, to(d), BLANK).happened.join(), /after the due date/);
  d = swap(decided(), "11-weekly-results.csv", "14,14,3,0,1,2,8", "14,14,3,0,1,2,7"); assert.throws(() => startNext(d, to(d), BLANK), /Finish this campaign/);
  d = decided(); fs.appendFileSync(path.join(d, "13-decisions.csv"), "D4,C1,Stop,33.33,0,She moved away,2027-03-16,2027-03-20,2027-03-17,Sam\n"); assert.match(startNext(d, to(d), BLANK).rows.find((r) => r.creator_id === "C1").last_time, /^Stop/, "the newest decision counts");
});
test("a row that a spreadsheet filled with zeros is still empty, and the demo won't clear your folder", () => {
  const d = path.join(path.dirname(copy()), "b"); fs.cpSync(BLANK, d, { recursive: true }); swap(d, "03-budget.csv", "=D3*E3", "0"); assert.equal(loadChain(d).budget.some((r) => r.id === "B2"), false);
  assert.equal(run("demo", d).status, 2); assert.ok(fs.existsSync(path.join(d, "00-numbers.csv")));
});
