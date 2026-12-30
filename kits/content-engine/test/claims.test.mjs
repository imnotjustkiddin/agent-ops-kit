// The faults two outside graders found, made to happen. A made-up number, a borrowed line, a swapped picture, an old yes, and a person who never agreed.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
import { tmp, run, json, config, ROOT } from "./help.mjs"; import * as P from "../src/pipeline.mjs"; import * as spine from "../src/spine.mjs"; import { gate } from "../src/gate.mjs"; import { plus } from "../src/files.mjs"; import { figures, openProof, copied, peopleIn, whoProblems, allRead } from "../src/claims.mjs"; import { postGate, mayGo } from "../src/queue.mjs"; import { scoreboard, customers } from "../src/learn.mjs";
const by = { by: "Sam" }, t0 = "2027-01-04T09:00:00Z", t1 = "2027-01-07T09:00:00Z", go = fn => async () => { const o = tmp(); try { await fn(o, await P.open({ out: o })); } finally { fs.rmSync(o, { recursive: true }); } };
const written = async x => { P.find(x, t0); await P.writeBatch(x, t0); }, cut = async x => { await written(x); P.approve(x, t0, "scripts", ["all"], by); P.editBatch(x, t1); }, planned = async x => { await cut(x); P.approve(x, t1, "stills", ["all"], by); await P.planTrials(x, t1); };
const A = "P-C1-01-instagram-trial-A", post = (x, id = A) => x.s.read("posts").find(p => p.post_id === id), change = (x, file, key, id, f) => { const r = x.s.read(file); f(r.find(q => q[key] === id)); x.s.save(file, r); }, only = (x, reels) => { const real = x.writer.versions; x.writer.versions = async b => ({ ...await real(b), ...(b.card.card_id === "C1-01" ? { reels } : {}) }); return real; }, dueDay = p => p.due.slice(0, 11) + "18:00:00Z";
const nobody = { people: [], paid_by: null, ai_media: false }, proof = config("proof"), voice = config("voice"), rules = config("rules"), known = voice.known_names;

test("a number is the same number however it's written", () => {
  for (const [t, want] of [["40,000 customers", "40000"], ["40k customers", "40000"], ["forty thousand customers", "40000"], ["forty-two percent", "42%"], ["9 in 10 agree", "9,10"], ["one of our jobs", ""], ["a hundred times", "100"], ["Our client doubled her sales", "double"], ["two hundred and fifty", "250"], ["Six days. One job. 153 failures.", "6,153"], ["a third of them", "third"], ["thousands of people", "thousands"]]) assert.equal(figures(t).join(), want, t);
});
const cardIn = (x, f) => { const k = structuredClone(x.s.read("cards")[0]); f(k); return gate(k, rules, { studied: Object.fromEntries(x.s.read("teardowns").map(t => [t.source_id, `${t.said} ${t.caption_hook}`])), proof, voice }).map(b => b.rule); };
test("a script with a made-up number, client or date is sent back", go(async (o, x) => {
  await written(x); assert.deepEqual(cardIn(x, () => {}), []);
  for (const say of ["We have 40,000 customers.", "We have forty thousand customers.", "It was wrong 97 times out of 100.", "It was 1977."]) assert.ok(cardIn(x, k => { k.body[3] = { ...k.body[3], cue: null, say }; }).includes("S-12"), say);
  for (const say of ["Our client Maria told us it saved the shop.", "Dana says it changed her life."]) assert.ok(cardIn(x, k => { k.body[3] = { ...k.body[3], cue: null, say }; }).includes("S-13"), say);
  assert.ok(cardIn(x, k => { k.about = null; }).includes("S-13"), "saying nothing isn't the same as nobody");
}));
test("a proof has to be a file in the folder that holds the lines it's said to hold", () => {
  const p = proof[0]; assert.equal(openProof(p).problem, null); assert.ok(proof.every(q => !openProof(q).problem));
  for (const [more, re] of [[{ file: "proof/gone.json" }, /no such file/], [{ file: "https://lantern.example/notes/" }, /only a link/], [{ file: "../../../CLAUDE.md" }, /no such file/], [{ says: ["It was right 99 times"] }, /isn't in/], [{ says: [] }, /doesn't say/], [{ checked_on: "" }, /a date/], [{ fact: "It was right 77 times" }, /77/]]) assert.match(openProof({ ...p, ...more }).problem, re);
});
test("what the code can't settle is put next to the proof for a person to read", go(async (o, x) => {
  await written(x); const h = fs.readFileSync(path.join(o, "cycle-1/cards.html"), "utf8"); assert.match(h, /can't tell if a sentence <b>means<\/b>/); assert.match(h, /<td>So we asked|Nine times, it said sorry\.<\/td><td class="q">When we typed/); assert.match(h, /No number, so nothing was checked/); assert.match(h, /practice inbox, 14 Dec 2026/, "who asked, where and when");
}));
test("the first script says what the file says: sorry nine times, not every time", () => { const runs = json(ROOT, "proof/harbor-clock.json").runs; assert.equal(runs.filter(r => /apologi|sorry/i.test(r.are_you_sure)).length, 9); assert.match(json(ROOT, "data/drafts.json")["PR-01"].at(-1).body[2].say, /Nine times, it said sorry/); });

const theirs = "A baker wants to build the tallest cake in town history, but the oddest part isn't its height.", caption = "Fridges are loud for one reason. Now here is the bit most shops never mention at all.";
test("a copied line is caught wherever it's put, and with words swapped", go(async (o, x) => {
  await written(x); for (const f of [k => { k.ask.text = theirs; }, k => { k.promise = theirs; }, k => { k.hooks[0].screen = "A baker wants to build the"; }, k => { k.hooks[0].screen = "Type this and see that now"; }, k => { k.title = theirs; }, k => { k.body[3].say = "A baker wants to build zebra tallest cake in town yak"; }]) assert.ok(cardIn(x, f).includes("S-05"));
  assert.ok(copied("here is the bit most shops never say at all", { S: [caption] }, 6), "later in a caption"); assert.equal(copied("Split the job, then see how you can pick the right tool", { S: ["Let's sort the different kettles and see how you can pick one"] }, 6), null, "five plain words happen by accident");
}));
test("captions and slides are checked against every post we read, not only the ones we took apart", go(async (o, x) => {
  const real = only(x, "Paper lanterns just made plain string lights look dull and it changes everything"); await planned(x); assert.equal(post(x).status, "held"); assert.match(post(x).problems.join(), /Take the shape/);
}));

test("a picture or a caption swapped inside an approved video needs a new yes, to the stills as well", go(async (o, x) => {
  for (const f of [e => { e.cutaways[0].asset = "somebody-elses-photo"; }, e => { e.captions[0].text = "Different"; }]) {
    fs.rmSync(o, { recursive: true }); fs.mkdirSync(o); await planned(x); P.approve(x, t1, "posts", ["all"], by); change(x, "edits", "edit_id", "C1-01-A", f); const r = await P.oneDay(x, dueDay(post(x)));
    assert.deepEqual(r.did, []); assert.match(r.needs.join(), /changed after it was approved/); assert.throws(() => P.approve(x, t1, "posts", [A], by), /Look at the stills again/);
  }
}));
test("a script changed after the yes isn't cut, and stills changed after the yes aren't planned", go(async (o, x) => {
  await written(x); P.approve(x, t0, "scripts", ["all"], by); change(x, "cards", "card_id", "C1-01", k => { k.body[1].say += " Really."; }); assert.match(P.editBatch(x, t1).needs[0], /C1-01 changed after it was approved/); assert.ok(!x.s.read("edits").some(e => e.card_id === "C1-01"));
  P.approve(x, t1, "stills", ["all"], by); change(x, "edits", "edit_id", "C1-02-A", e => { e.screen = "New"; }); const r = await P.planTrials(x, t1); assert.match(r.needs.join(), /C1-02-A changed/); assert.ok(!r.did.some(i => i.includes("C1-02")));
}));
test("a yes runs out", go(async (o, x) => { await planned(x); P.approve(x, t1, "posts", ["all"], by); const seen = []; for (let d = 0; d < 20; d++) { const r = await P.oneDay(x, plus("2027-07-07T18:00:00Z", d, 18)); seen.push(...r.did); } assert.deepEqual(seen, []); assert.match(post(x).status, /waiting/); }));
test("only a named person on the owner's list can say yes", go(async (o, x) => {
  await written(x); for (const n of ["AI", "Claude", "Somebody else", " ", undefined]) assert.throws(() => P.approve(x, t0, "scripts", ["all"], { by: n }), /name|list/); assert.ok(x.s.read("cards").every(k => k.status === "waiting"));
  const c = path.join(o, "config"); fs.cpSync(path.join(ROOT, "config"), c, { recursive: true }); const g = config("goals"); g.approvers.names = ["Claude"]; fs.writeFileSync(path.join(c, "goals.json"), JSON.stringify(g)); await assert.rejects(P.open({ out: o, config: c }), /real person's name/);
}));
test("new words never go out on a spot check, even when no bad word is in them", go(async (o, x) => {
  await written(x); const k = x.s.read("cards")[0], auto = { go: "auto", why: "Earned" }, p = text => ({ text, about: nobody }), list = config("goals").always_a_person;
  for (const t of ["£40 a visit", "Forty quid and you're done", "This cures back pain", "My back stopped hurting after a week", "You'll sleep through the night by Friday", "Nobody has ever been let down by us"]) assert.equal(mayGo(p(t), k, list, auto).go, "ask", t);
  assert.equal(mayGo(p(k.body[5].say), k, list, auto).go, "auto", "words a person already read may repeat"); assert.equal(allRead([k.body[5].say + " Buy now."], k), false);
  const l = spine.lane("instagram-trial"); l.step = "auto"; x.s.save("ladder", [l]); P.approve(x, t0, "scripts", ["all"], by); P.editBatch(x, t1); P.approve(x, t1, "stills", ["all"], by); await P.planTrials(x, t1); assert.ok(x.s.read("posts").every(p => p.status !== "approved"), "a lane that has earned it still asks about new words");
}));
test("a post with a price isn't swept up in a yes to everything", go(async (o, x) => {
  const real = only(x, "Asking twice is free. A wrong answer can cost you a friend."); await planned(x); P.approve(x, t1, "posts", ["all"], by); assert.equal(post(x).status, "waiting"); assert.equal(post(x, A.replace("C1-01", "C1-02")).status, "approved"); assert.throws(() => P.approve(x, t1, "posts", ["all"], by), /yes of their own/); P.approve(x, t1, "posts", [A], by); assert.equal(post(x).status, "approved");
}));

const lane = config("lanes").find(l => l.lane === "instagram-reels"), bad = (text, about = nobody, consents = []) => postGate({ post_id: "Q", lane: lane.lane, card_id: "C", pattern_id: "a", hook_kind: "claim", text, about }, [], lane, { ...config("engine").original, known_names: known, consents, now: t1 });
const form = { person_id: "PC-1", name: "Maria Lopez", is: "adult", covers: ["name", "quote"], places: ["instagram-reels"], file: "proof/harbor-clock.json", signed_on: "2027-01-02", until: "2027-06-30" }, maria = { ...nobody, people: [{ id: "PC-1", uses: ["name", "quote"] }] }, line = "Maria says the new boiler is quiet.";
test("a real person needs a form that covers this use, in this place, on this day", () => {
  for (const t of [line, "Our customer told us it was quiet.", "A 14-year-old told us it was easy.", "Thank you Priya for the photo.", "She was in tears when it worked."]) assert.match(bad(t).join(), /real person/, t);
  assert.deepEqual(bad(line, maria, [form]), []); assert.match(bad(line, maria).join(), /no written yes/);
  for (const [more, re] of [[{ until: "2027-01-05" }, /run out/], [{ covers: ["name"] }, /not to quote/], [{ places: ["linkedin"] }, /doesn't cover/], [{ file: "forms/none.pdf" }, /can't find/], [{ is: undefined }, /adult or a child/], [{ is: "child" }, /parent or guardian/]]) assert.match(bad(line, maria, [{ ...form, ...more }]).join(), re);
  assert.deepEqual(bad(line, maria, [{ ...form, is: "child", given_by: "Ana Lopez", given_by_is: "mother" }]), []); assert.match(bad(line + " Tom says so too.", maria, [form]).join(), /Tom/);
});
test("a paid post says so first, and a lifelike AI picture says so too", () => {
  assert.match(bad("Thanks to Acme for the tools. Sponsored by them.").join(), /sounds paid/); const paid = { ...nobody, paid_by: "Acme" }; assert.match(bad("We love these tools.", paid).join(), /first line/); assert.deepEqual(bad("Ad. Paid for by Acme.\nThese tools are quiet.", paid), []);
  assert.match(bad("A quiet kitchen.", { ...nobody, ai_media: true }).join(), /made with AI/); assert.deepEqual(bad("A quiet kitchen. The picture was made with AI.", { ...nobody, ai_media: true }), []);
});
test("the change command asks who's in it, who paid and about AI, and a child without a form is refused", async () => {
  const o = tmp(), x = await P.open({ out: o }); await planned(x); fs.writeFileSync(path.join(o, "clock.json"), JSON.stringify({ today: "2027-01-07" })); const words = ["change", A, "--text", "Ella, who is 14, swears by it.", "--by", "Sam"];
  assert.match(run(o, ...words).text, /Say all three/); assert.match(run(o, ...words, "--people", "PC-9:name,quote", "--paid", "none", "--ai", "no").text, /no written yes/); assert.equal(json(o, "posts.json").find(p => p.post_id === A).status, "waiting"); fs.rmSync(o, { recursive: true });
});
test("a person can say a name is nobody real, and that answer covers only those words", go(async (o, x) => {
  const real = only(x, "Detroit had the first stop sign."); await planned(x); assert.equal(post(x).status, "held"); assert.throws(() => P.approve(x, t1, "posts", [A], by), /Nothing called/);
  P.about(x, t1, A, { people: "none", paid: "none", ai: "no", by: "Sam", why: "It's a city" }); assert.equal(post(x).status, "waiting");
  assert.throws(() => P.approve(x, t1, "posts", [A], { ...by, text: "Detroit had the first one, says Marta." }), /Marta/); P.approve(x, t1, "posts", [A], by); assert.deepEqual(post(x).about.cleared.words, ["Detroit"]);
}));
test("a form that runs out before the day holds the post, and a label the scheduler can't set stops it", go(async (o, x) => {
  const real = only(x, line); x.c.consents = [{ ...form, places: ["all"], until: "2027-01-10" }]; await planned(x); P.about(x, t1, A, { people: "PC-1:name,quote", paid: "none", ai: "no", by: "Sam" }); P.approve(x, t1, "posts", [A], by);
  assert.match((await P.oneDay(x, dueDay(post(x)))).needs.join(), /run out/); assert.equal(post(x).status, "held");
  x.writer.versions = real; x.c.consents = []; const ad = "Ad. Paid partnership with Acme.\nThese tools are quiet."; P.approve(x, t1, "posts", [A], { ...by, text: ad, about: { ...nobody, paid_by: "Acme" } }); x.scheduler.labels = false; assert.match((await P.oneDay(x, dueDay(post(x)))).needs.join(), /can't set it/); x.scheduler.labels = true; await P.oneDay(x, dueDay(post(x))); assert.match(fs.readFileSync(path.join(o, "outbox", A + ".txt"), "utf8"), /labels: Paid partnership: Acme/);
}));
test("a live sender won't take a video nobody has fingerprinted", go(async (o, x) => { await planned(x); P.approve(x, t1, "posts", [A], by); x.scheduler.live = true; assert.match((await P.oneDay(x, dueDay(post(x)))).needs.join(), /fingerprinted/); assert.ok(!post(x).published_at); x.renderer.print = () => "abc"; await P.oneDay(x, dueDay(post(x))); P.approve(x, dueDay(post(x)), "posts", [A], by); x.renderer.print = () => "swapped"; assert.match((await P.oneDay(x, dueDay(post(x)))).needs.join(), /changed after/); }));

test("a tie between shapes is called a tie", () => { const w = { posts: [], snaps: [] }; for (let i = 0; i < 10; i++) { w.posts.push({ post_id: "L" + i, card_id: "c" + i, cycle: 1, lane: "x", pattern_id: "p" + i % 2, source_id: "S", published_at: plus("2027-01-01T17:00:00Z", i * 4) }); w.snaps.push({ post_id: "L" + i, lane: "x", hours: 168, numbers: { views: 300 + i % 2 } }); } const b = scoreboard(1, config("lanes"), w.posts, w.snaps, [], [], "2027-04-01", config("engine").verdict, { x: 270 }).find(b => b.lane === "x"); assert.match(b.verdict, /too close to call/); });
test("customers come before views, and a list nobody kept isn't zero", async () => {
  const none = customers(null, null, "2027-01-01", "2027-02-01", 3, 1); assert.equal(none.enquiries, null); assert.equal(none.minutes, null);
  const q = customers([{ at: "2027-01-05", heard: "A friend" }, { at: "2027-01-06", heard: "" }, { at: "2027-03-01", heard: "A post" }], { log: [{ at: "2027-01-02", batch: 1, minutes: 60 }] }, "2027-01-01", "2027-02-01", 3, 1); assert.deepEqual([q.enquiries, q.asked, q.each], [2, 1, 20]);
  const o = tmp(); run(o, "demo"); const h = fs.readFileSync(path.join(o, "cycle-1/scoreboard.html"), "utf8"); assert.ok(h.indexOf("Did anybody get in touch") < h.indexOf("instagram-reels")); assert.match(fs.readFileSync(path.join(o, "cycle-1/wall.html"), "utf8"), /Ordinary posts from the same accounts/); fs.rmSync(o, { recursive: true });
});
test("a place you turn off gets no posts", go(async (o, x) => { x.c.lanes.find(l => l.lane === "threads").on = false; await planned(x); await P.approve(x, t1, "posts", ["all"], by); for (let d = 0; d < 14; d++) await P.oneDay(x, plus("2027-01-08T18:00:00Z", d, 18)); const l = new Set(x.s.read("posts").map(p => p.lane)); assert.ok(l.has("linkedin")); assert.ok(!l.has("threads")); }));
