import test from "node:test"; import assert from "node:assert/strict";
import { findCards, takesOf, bestTake, editCard, srt, differences, fit, ffmpeg, check } from "../src/edit.mjs"; import { config } from "./help.mjs";
const cfg = config("engine").edit;
/** Say something: "|" is a long pause, "/" a short one. */
const talk = s => { let t = 0; const out = []; for (const w of s.split(" ")) { if (w === "|") t += .9; else if (w === "/") t += .2; else { out.push([w, +t.toFixed(2), +(t + .25).toFixed(2)]); t += .3; } } return out; };
const card = { card_id: "C1-01", cycle: 1, source_id: "S-9", keep: [0, 1], hooks: [{ hook_id: "h1", kind: "claim", text: "Asking will not help.", screen: "Don't ask" }, { hook_id: "h2", kind: "question", text: "Did you ask it?", screen: "Asked?" }], body: [{ id: "b1", say: "Look at the old answer first.", frame: "wide", cue: { word: "answer", asset: "answer" } }, { id: "b2", say: "It sat all night here.", frame: "wide", removable: true }, { id: "b3", say: "Now read the page again today.", frame: "tight", cue: { word: "read", asset: "page" } }] };
const take = s => ({ clip: "take.mp4", words: talk(s) });
const whole = "card one | Asking will not help. | Did you ask it? | Look at the | Look at the old um answer first. | It sat all night here. | Now read the page again today.";
test("the recording is split where a person says card one", () => { const w = talk("card one | hello there | card two | bye"); assert.deepEqual(findCards(w), [{ n: 1, from: 2, to: 4 }, { n: 2, from: 6, to: 7 }]); });
test("“card two” in the middle of a sentence isn't a marker", () => assert.equal(findCards(talk("card one | I drew card two today")).length, 1));
test("it keeps the last clean take, and a false start isn't clean", () => {
  const w = talk("Look at the old answer first. | Look at the | Look at the old answer first. | Look at the old thing answer first."), ts = takesOf("Look at the old answer first.", w, { from: 0, to: w.length }, cfg);
  assert.deepEqual(ts.map(t => t.clean), [true, false, true, false]); assert.equal(bestTake(ts).from, 9);
});
test("two edits come from one recording, with the ums, gaps and false starts gone", () => {
  const { edits } = editCard(card, take(whole), cfg); assert.equal(edits.length, 2); for (const e of edits) { assert.ok(!/um|Look at the Look/.test(e.captions.map(c => c.text).join(" "))); assert.ok(e.seconds < e.was); assert.deepEqual(e.checks.filter(c => c.ok === false), []); assert.equal(e.source_id, "S-9"); }
  assert.match(edits[0].captions.map(c => c.text).join(" "), /^Asking will not help\./); assert.match(edits[1].captions.map(c => c.text).join(" "), /^Did you ask it\?/);
});
test("a cutaway starts on its cue word, in the new time and not the old one", () => { const e = editCard(card, take(whole), cfg).edits[0], c = e.cutaways.find(c => c.word === "answer"), cap = e.captions.find(c => c.text.includes("answer")); assert.ok(Math.abs(c.from - c.word_at) <= .1); assert.ok(c.from >= cap.from && c.from <= cap.to); });
test("the versions differ in more than the hook", () => { const [a, b] = editCard(card, take(whole), cfg).edits, d = differences(a, b); assert.ok(d.includes("hook") && d.length >= 3); assert.deepEqual(b.left_out, ["b2"]); });
test("a spare line that was never said cleanly comes out, and a needed one stops the card", () => {
  const a = editCard(card, take(whole.replace("It sat all night here.", "It sat all")), cfg); assert.equal(a.edits.length, 2); assert.match(a.needs[0], /I left it out/);
  const b = editCard(card, take(whole.replace("Now read the page again today.", "Now read the")), cfg); assert.equal(b.edits.length, 0); assert.match(b.needs[0], /Record it again/);
});
test("no marker and the wrong script each get a plain message", () => { assert.match(editCard(card, take("hello there"), cfg).needs[0], /I never heard “card 1”/); assert.match(editCard(card, take("card one | something else was said"), cfg).needs[0], /filmed in another order/); });
test("captions are never over four words, never overlap, and make a valid file", () => { const e = editCard(card, take(whole), cfg).edits[0]; e.captions.forEach((c, i) => { assert.ok(c.text.split(" ").length <= 4); if (i) assert.ok(c.from >= e.captions[i - 1].to); }); assert.match(srt(e.captions), /^1\n00:00:0\d,\d{3} --> 00:00:0\d,\d{3}\n/); });
test("the checks can fail: a late cutaway and a soft punch-in", () => { const e = editCard(card, take(whole), cfg).edits[0], bad = { ...e, cutaways: [{ word: "answer", word_at: 1, from: 1.5, to: 3 }], pieces: e.pieces.map(p => ({ ...p, zoom: 2.5 })) }, names = check(bad, [], talk(whole), cfg).filter(c => c.ok === false).map(c => c.name).join(); assert.match(names, /lands on its word/); assert.match(names, /never stretch/); });
test("what code can't see before the render is left open, not passed", () => assert.equal(editCard(card, take(whole), cfg).edits[0].checks.filter(c => c.ok === null).length, 3));
test("a long edit fits a short platform by dropping the spare beat, or it's held", () => { const e = { seconds: 50, pieces: [{ beat: "b1", from: 0, to: 40 }, { beat: "b2", from: 40, to: 50 }] }; assert.deepEqual(fit(e, 45, ["b2"]), { seconds: 40, drop: ["b2"] }); assert.equal(fit(e, 30, ["b2"]), null); assert.deepEqual(fit(e, 60, ["b2"]).drop, []); });
test("the render command has every piece, every cutaway, and sets the loudness", () => { const e = editCard(card, take(whole), cfg).edits[0], t = ffmpeg(e, cfg); assert.equal((t.match(/\[0:v\]trim/g) || []).length, e.pieces.length); assert.equal((t.match(/overlay/g) || []).length, e.cutaways.length); assert.match(t, /loudnorm=I=-14/); });
