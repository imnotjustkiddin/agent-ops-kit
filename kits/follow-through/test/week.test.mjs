// The whole made-up week, run the way a person runs it.
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const KIT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "follow-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const go = (out, ...args) => { const r = spawnSync(process.execPath, [path.join(KIT, "run.mjs"), ...args, "--out", out], { encoding: "utf8", cwd: os.tmpdir() }); return { code: r.status, text: r.stdout + r.stderr }; };
const state = out => JSON.parse(fs.readFileSync(path.join(out, "state.json"), "utf8")), read = (out, f) => fs.readFileSync(path.join(out, f), "utf8");
const own = (t, change) => { const d = temp(t); fs.cpSync(path.join(KIT, "sample"), d, { recursive: true }); change(d); return d; }, edit = (d, f, fn) => { const p = path.join(d, f), v = JSON.parse(fs.readFileSync(p)); fs.writeFileSync(p, JSON.stringify(fn(v) || v)); };

test("a folder with somebody else's drafts in it is never cleared", t => {
  const out = temp(t), mine = path.join(out, "drafts", "novel.txt"); fs.mkdirSync(path.dirname(mine)); fs.writeFileSync(mine, "chapter one");
  for (const args of [["demo"], ["reset"], ["run", "--now", "2027-02-02T17:30"]]) assert.equal(go(out, ...args).code, 2, args[0]);
  assert.equal(fs.readFileSync(mine, "utf8"), "chapter one");
});

test("the whole week runs, and every call has one row", t => {
  const out = temp(t), r = go(out, "demo"), s = state(out); assert.equal(r.code, 0, r.text);
  assert.equal(new Set(s.calls.map(c => c.id)).size, s.calls.length); assert.equal(s.calls.filter(c => c.kind !== "email").length, 7); assert.equal(s.calls.find(c => c.id === "C-2027-02-02-1000").found_in.length, 2);
  assert.ok(s.calls.find(c => c.kind === "team").promises === 0, "a call where nothing is owed still has a row");
  assert.equal(s.promises.find(p => /floor plan/.test(p.what)).by, "2027-02-05", "the corrected date won");
});
test("nothing says it was sent by the kit, and one call never gets two drafts", t => {
  const out = temp(t); go(out, "demo"); const s = state(out); assert.ok(s.drafts.every(d => d.sent === false)); assert.equal(new Set(s.drafts.map(d => d.call)).size, s.drafts.length);
  assert.ok(!s.drafts.some(d => d.call === "C-2027-02-02-1300"), "the repairs desk owns that one"); assert.ok(!s.drafts.some(d => d.call === "C-2027-02-02-1400"), "Dana had started that one");
  for (const f of fs.readdirSync(path.join(out, "drafts"))) assert.match(read(out, "drafts/" + f), /NOT SENT/);
});
test("the missing call is noticed that evening and closed when the notes turn up", t => {
  const out = temp(t); go(out, "run", "--now", "2027-02-02T17:30"); assert.ok(!state(out).cards.some(c => c.id === "missing:ev6")); go(out, "run", "--now", "2027-02-02T19:30"); assert.equal(state(out).cards.find(c => c.id === "missing:ev6").closed, null); go(out, "run", "--now", "2027-02-03T17:30"); assert.ok(state(out).cards.find(c => c.id === "missing:ev6").closed);
});
test("the draft waits until somebody says which Kieran", t => {
  const out = temp(t); go(out, "run", "--now", "2027-02-02T17:30"); assert.ok(!state(out).drafts.some(d => d.call === "C-2027-02-02-1130")); go(out, "run", "--now", "2027-02-03T17:30"); assert.match(state(out).drafts.find(d => d.call === "C-2027-02-02-1130").text, /Send Ciaran the site access form/);
});
test("the reply closes a wait, the late supplier moves one, and the look-alike changes nothing", t => {
  const out = temp(t); go(out, "demo"); const s = state(out), p = w => s.promises.find(p => p.what.includes(w)); assert.equal(p("guest count").state, "kept"); assert.match(p("guest count").evidence, /164/); assert.equal(p("replacement tablecloths").by, "2027-02-12"); assert.equal(p("replacement tablecloths").state, "open"); assert.ok(s.cards.some(c => c.title === "This isn't Siobhan's address"));
});
test("'attached' with nothing attached doesn't count as kept", t => { const out = temp(t); go(out, "demo"); const s = state(out); assert.equal(s.promises.find(p => /floor plan/.test(p.what)).state, "open"); assert.ok(s.cards.some(c => c.id.startsWith("nofile:") && !c.closed)); });
test("the rule you agreed to is in Friday's draft", t => { const out = temp(t); go(out, "demo"); const s = state(out), text = s.drafts.find(d => d.call === "C-2027-02-05-0900").text; assert.doesNotMatch(text, /I'm free/); assert.match(text, /Thanks,\nDana$/); assert.match(s.drafts[0].text, /Best,\nDana$/); });
test("sent unchanged with a missed promise isn't counted as working", t => { const out = temp(t); go(out, "demo"); const l = state(out).lanes.lead; assert.equal(l.streak, 1); assert.deepEqual(l.outcomes.map(o => o.good), [false]); assert.equal(l.step, "hold"); });
test("running twice changes nothing", t => {
  const out = temp(t); go(out, "demo"); const a = state(out); go(out, "run", "--now", "2027-02-05T12:00"); const b = state(out); for (const k of ["calls", "promises", "work", "drafts", "cards", "lessons", "lanes"]) assert.deepEqual(b[k], a[k], k); assert.deepEqual(b.runs.at(-1).did, ["Looked everywhere. Nothing new"]);
});
test("a run can't go back in time", t => { const out = temp(t); go(out, "demo"); const r = go(out, "run", "--now", "2027-02-02T17:30"); assert.equal(r.code, 2); assert.match(r.text, /back in time/); });
test("a recording nobody agreed to is held, not read", t => {
  const d = own(t, d => { const f = path.join(d, "recorder/team-1500.txt"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("everyone said yes", "not asked")); }), out = temp(t); go(out, "run", "--now", "2027-02-02T17:30", "--data", d); const s = state(out); assert.equal(s.calls.find(c => c.event === "ev5").state, "held"); assert.ok(s.cards.some(c => /No yes to recording/.test(c.title)));
});
test("a draft you never sent goes stale instead of promising a day that's gone", t => {
  const d = own(t, d => edit(d, "sent.json", v => v.filter(m => m.id !== "s6"))), out = temp(t); go(out, "demo", "--data", d); const s = state(out); assert.ok(s.drafts.find(x => x.call === "C-2027-02-02-1130").stale); assert.ok(s.cards.some(c => /Too late for this draft/.test(c.title) && !c.closed)); assert.ok(s.cards.find(c => c.id === "send:C-2027-02-02-1130").closed);
});
const say = (d, ...x) => edit(d, "decisions.json", v => [...v, ...x]), promised = (s, w) => s.promises.find(p => p.what.includes(w));
test("you can say that work is done, moved or dropped, and a late promise warns again after it moves", t => {
  const d = own(t, d => say(d, { at: "2027-02-05T11:00", card: "due:C-2027-02-02-1000-P3", answer: "done" }, { at: "2027-02-05T11:00", card: "due:C-2027-02-02-1130-P2", answer: "move", by: "2027-02-08" })), out = temp(t); go(out, "demo", "--data", d); let r = go(out, "run", "--now", "2027-02-05T13:00", "--data", d), s = state(out);
  assert.equal(r.code, 0, r.text); assert.equal(promised(s, "ramp").state, "kept"); assert.match(promised(s, "ramp").evidence, /You said/); assert.equal(promised(s, "access form").by, "2027-02-08");
  go(out, "run", "--now", "2027-02-09T09:00", "--data", d); s = state(out); assert.equal(promised(s, "access form").by, "2027-02-08", "one answer is used once"); assert.ok(s.cards.some(c => c.id === "due:C-2027-02-02-1130-P2" && !c.closed && /^Late/.test(c.title)));
});
test("a yes without a date asks for one, and doesn't turn into a no", t => { const d = own(t, d => edit(d, "decisions.json", v => { delete v[1].by; })), out = temp(t), r = go(out, "demo", "--data", d); assert.match(r.text, /a yes needs a date/); assert.equal(promised(state(out), "insurance").state, "asked"); });
test("a call with nobody on the invitation gets a draft once you say who it was", t => {
  const d = own(t, d => { edit(d, "calendar.json", v => { v.events = v.events.filter(e => e.id !== "ev1"); }); say(d, { at: "2027-02-02T18:00", card: "speaker:C-2027-02-02-1002|Dana", answer: "dana@larkspur-events.example" }, { at: "2027-02-02T19:00", card: "speaker:C-2027-02-02-1002|Shivon", answer: "siobhan@brackenridge.example" }); }), out = temp(t);
  go(out, "run", "--now", "2027-02-02T17:30", "--data", d); assert.equal(state(out).calls[0].state, "needs a name"); go(out, "run", "--now", "2027-02-02T18:30", "--data", d); go(out, "run", "--now", "2027-02-02T19:30", "--data", d); const s = state(out), c = s.calls.find(c => c.id === "C-2027-02-02-1002"); assert.equal(c.state, "read"); assert.equal(c.kind, "client"); assert.ok(s.drafts.some(x => x.call === c.id));
});
test("a new client who isn't in the address book is asked about, not filed as a team call", t => {
  const d = own(t, d => edit(d, "people.json", v => v.filter(p => p.name !== "Siobhan Keogh"))), out = temp(t); go(out, "run", "--now", "2027-02-02T17:30", "--data", d); let c = state(out).calls[0]; assert.equal(c.kind, "unknown"); assert.equal(c.state, "needs a name");
  edit(d, "people.json", v => [...v, { name: "Siobhan Keogh", email: "siobhan@brackenridge.example", company: "Brackenridge Hall", kind: "client" }]); say(d, { at: "2027-02-02T18:00", card: "speaker:C-2027-02-02-1000|Shivon", answer: "siobhan@brackenridge.example" }); go(out, "run", "--now", "2027-02-02T18:10", "--data", d); assert.ok(state(out).drafts.some(x => x.call === "C-2027-02-02-1000"));
});
test("a held call is read once the file says yes", t => {
  const f = d => path.join(d, "recorder/oakhurst-1130.txt"), d = own(t, d => fs.writeFileSync(f(d), fs.readFileSync(f(d), "utf8").replace("everyone said yes", "not asked"))), out = temp(t); go(out, "run", "--now", "2027-02-02T17:30", "--data", d); assert.equal(state(out).calls[1].state, "held");
  fs.writeFileSync(f(d), fs.readFileSync(f(d), "utf8").replace("not asked", "everyone said yes")); go(out, "run", "--now", "2027-02-02T18:00", "--data", d); assert.equal(state(out).calls[1].state, "read");
});
test("broken input gets a plain message", t => {
  for (const [f, fn, want] of [["people.json", d => fs.writeFileSync(path.join(d, "people.json"), "[{"), /not valid JSON/], ["dup", d => edit(d, "sent.json", v => [...v, v[0]]), /appears twice/], ["time", d => edit(d, "inbox.json", v => { v[1].at = "Tuesday"; }), /needs a time/], ["shape", d => fs.writeFileSync(path.join(d, "tasks.json"), "{}"), /should be a list/], ["day", d => edit(d, "decisions.json", v => { v[0].at = "2027-02-31T08:30"; }), /needs a time/], ["to", d => edit(d, "sent.json", v => { v[0].to = "x@y.example"; }), /list of addresses/], ["gone", d => fs.rmSync(path.join(d, "calendar.json")), /Can't find/]]) { const r = go(temp(t), "run", "--now", "2027-02-02T17:30", "--data", own(t, fn)); assert.equal(r.code, 2, f + r.text); assert.match(r.text, want); assert.doesNotMatch(r.text, /\n\s+at /); }
  assert.match(go(temp(t), "run").text, /--now needs a time/);
});
test("your own accounts and models are refused until they're connected", t => { for (const a of [["--source", "connect-here"], ["--reader", "connect-here"]]) { const r = go(temp(t), "demo", ...a); assert.equal(r.code, 2); assert.match(r.text, /connected/); } });
test("the page has the promises, escapes what people wrote and loads nothing", t => {
  const d = own(t, d => edit(d, "calendar.json", v => { v.events[4].title = "<script>x</script>"; })), out = temp(t); go(out, "demo", "--data", d); const h = read(out, "today.html"); assert.match(h, /What you promised/); assert.doesNotMatch(h, /<script/); assert.doesNotMatch(h, /src=|https?:/);
});
test("no file in the kit can send or call out", () => { for (const f of fs.readdirSync(path.join(KIT, "src"), { recursive: true }).filter(f => f.endsWith(".mjs"))) assert.doesNotMatch(fs.readFileSync(path.join(KIT, "src", f), "utf8"), /node:https?|node:net|\bfetch\(|sendMail/, f); });
test("a reading with a gap in it gets a plain message, and one made from other words isn't used", t => {
  const f = d => path.join(d, "readings/oakhurst-1130.json"), bad = own(t, d => fs.writeFileSync(f(d), "{}")); assert.match(go(temp(t), "demo", "--data", bad).text, /a reading needs "seal"/);
  const old = own(t, d => { const p = path.join(d, "recorder/oakhurst-1130.txt"); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("120 chairs and the stage by Monday", "220 chairs and the stage by Monday")); }), out = temp(t); go(out, "run", "--now", "2027-02-02T17:30", "--data", old); assert.equal(state(out).calls[1].state, "to read"); assert.ok(fs.existsSync(path.join(out, "to-read/C-2027-02-02-1130.json")));
});
