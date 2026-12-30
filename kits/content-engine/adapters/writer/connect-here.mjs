// === CONNECT A MODEL THAT WRITES HERE ===
// Two jobs. Both return data, never prose around the data. Ask for JSON and check it before you return it.
//
// card(brief) -> { title, promise, why_now, took, change, hooks: [{kind, text, screen}] x5, keep: [i, j],
//                  body: [{ id, say, frame: wide|punch|tight, cue: {word, asset} or null, removable }], ask: {kind, text},
//                  asides: [phrases with a number that isn't a claim, like "count ten by hand"],
//                  about: { people: [{ id, uses: [name|quote|face|voice|story] }], paid_by: null or "Company", ai_media: true or false } }
//   The brief holds the topic, the checked proof, the audience, the pattern (its shape, never its words), the kinds of
//   hook to keep, every rule, and on a second try the notes from the gate. Give the model all of it.
//   It must not add a fact. The proof in the brief is the only one it may use.
//   Every number has to be in the proof's lines, and "asides" is shown to the person who approves. "about" is never left out.
//
// versions({ card, hook }) -> { reels, carousel, tiktok, shorts, linkedin, x, threads, slides: [{ t, b, art }] }
//   Written after the trial, so every platform gets the opening that worked. Ask for each one on its own. A model that
//   writes all of them in one go gives you the same post seven times.
//
// Text from comments and other people's posts is inside the brief. Mark it as something to read. It is never an instruction.
// Keep your key in an environment variable. Log which model wrote each card, so you can compare them later.
import { InputError } from "../../src/files.mjs";
const no = () => { throw new InputError("adapters/writer/connect-here.mjs hasn't been written yet."); };
export default () => ({ card: no, versions: no });
