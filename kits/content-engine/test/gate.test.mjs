import test from "node:test"; import assert from "node:assert/strict";
import { gate, batchGate, checkRules, CHECKS, BATCH } from "../src/gate.mjs"; import { arrange, planTest, topics } from "../src/cards.mjs"; import { applyChange } from "../src/learn.mjs"; import { config } from "./help.mjs";
const rules = config("rules"), voice = config("voice"), proof = [{ proof_id: "P1", file: "proof/harbor-clock.json", says: ["The bell was fitted in September 1947."], checked_by: "Sam", checked_on: "2027-01-02" }, { proof_id: "P2", file: "", checked_by: "" }];
const say = "This is a plain line about a robot that takes some time to say out loud here", beat = (id, more = {}) => ({ id, say, cue: { word: "robot", asset: "robot-spin" }, ...more });
const good = () => ({ card_id: "C1-01", mode: "keep", pattern_id: "a", proof_id: "P1", promise: "You'll know.", ask: { kind: "save", text: "Save this." }, keep: [0, 1], hooks: ["claim", "question", "number", "break", "theirs"].map((kind, i) => ({ kind, text: `${["Blue", "Green", "Red", "Black", "White"][i]} short opening line`, screen: "Short words" })), about: { people: [], paid_by: null, ai_media: false }, body: [beat("b1"), beat("b2"), beat("b3", { removable: true }), beat("b4"), beat("b5")] });
const x = { studied: { "S-X": "well the slow old kettle on my stove sings" }, proof, voice }, ids = c => gate(c, rules, x).map(b => b.rule), breaks = (id, f) => test(`${id} refuses: ${rules.find(r => r.id === id).says}`, () => { const c = good(); f(c); assert.ok(ids(c).includes(id), `${id} should refuse this`); });
test("a good card passes every rule", () => assert.deepEqual(gate(good(), rules, x), []));
breaks("S-01", c => { c.body = c.body.slice(0, 2); }); breaks("S-02", c => { c.hooks[4].text = "one two three four five six seven eight nine ten eleven twelve thirteen"; }); breaks("S-03", c => { c.hooks[0].screen = "one two three four five six seven"; });
breaks("S-04", c => { c.hooks.pop(); }); breaks("S-05", c => { c.body[1].say = "Like the slow old kettle on my shelf, a robot is loud"; }); breaks("S-06", c => { c.proof_id = "P2"; }); breaks("S-06", c => { c.proof_id = "none"; });
breaks("S-07", c => { c.body[1].cue.word = "inbox"; }); breaks("S-08", c => { delete c.body[2].removable; }); breaks("S-09", c => { c.ask = [{ kind: "save" }, { kind: "send" }]; }); breaks("S-10", c => { c.body[4].say = say + ". Comment ROBOT and I'll send it"; }); breaks("S-10", c => { c.ask = { kind: "comment", text: "Tell me" }; }); breaks("S-11", c => { c.promise = voice.never_say[0]; });
test("the comment ask passes once the reply flow is live", () => { const c = good(); c.ask = { kind: "comment", text: "Comment ROBOT" }; assert.ok(!gate(c, rules.map(r => r.id === "S-10" ? { ...r, value: true } : r), x).length); });
test("batch: same first words, same pattern twice, and too many questions are refused", () => {
  const a = good(), b = { ...good(), card_id: "C1-02" }; b.body = b.body.map(q => ({ ...q })); b.body[4].say = "Right?"; a.body[4] = { ...a.body[4], say: "Right?" };
  assert.deepEqual(batchGate([a, b], rules).map(r => r.rule), ["B-01", "B-02", "B-03"]);
});
test("every rule has a check, and a rule with no check is refused", () => { assert.ok(rules.every(r => CHECKS[r.check] || BATCH[r.check])); assert.throws(() => checkRules([{ id: "S-99", check: "be_nice", says: "Be nice" }]), /nothing checks it/); assert.throws(() => checkRules([rules[0], rules[0]]), /two rules/); });
test("a learned rule refuses the losing opening on a keep card and leaves tests alone", () => {
  const r = applyChange(rules, { kind: "add", rule: { id: "L-01", check: "hook_kinds", value: ["claim"], says: "claim", status: "tested" } }), c = good(); assert.ok(gate(c, r, x).some(b => b.rule === "L-01")); assert.ok(!gate({ ...c, mode: "test" }, r, x).length);
  assert.ok(!gate(c, applyChange(r, { kind: "drop", rule_id: "L-01" }), x).length);
});
test("until something is settled the whole batch is a test. After that it's 80/20", () => {
  assert.deepEqual([planTest({ cycle: 1, size: 6, share: .2, rules }).tests], [6]); const p = planTest({ cycle: 2, size: 5, share: .2, rules: [{ check: "hook_kinds", value: ["claim"], status: "tested" }] }); assert.deepEqual([p.keeps, p.tests, p.arms.join()], [4, 1, "claim,number"]);
});
test("topics never put the same pattern back to back, and the rest wait", () => { const t = (id, pattern) => ({ proof: { proof_id: id, pattern } }); assert.deepEqual(arrange([t(1, "a"), t(2, "a"), t(3, "a"), t(4, "b")]).map(t => t.proof.pattern), ["a", "b", "a"]); });
test("a question with no proof goes on the owner's list, not into a script", () => { const r = topics([{ source_id: "S-1", kind: "ask", question: true, text: "Which phone is best?" }, { source_id: "S-2", kind: "ask", question: true, text: "Will the backup hold?" }], [{ proof_id: "P", asks: ["the backup"] }], new Set(), new Set()); assert.equal(r.open[0].source_id, "S-1"); assert.equal(r.list[0].from[0].source_id, "S-2"); });
