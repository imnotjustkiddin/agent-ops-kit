// Compares the word lists with the answer sheet and decides pass or fail. Then, if somebody has read the messages, it
// shows what that reading adds: who it saved, and what it cost.
import { PERSON_FIRST } from "./sorter.mjs";

export const KIND_TARGET = 0.85;

export function grade(results, answers, withReading = null) {
  if (!answers.length) throw new Error("There are no answers to compare with.");
  const byId = new Map(results.map((r) => [r.id, r]));
  const missing = answers.filter((a) => !byId.has(a.id));
  if (missing.length) throw new Error(`These ids are in answers.csv but not in messages.csv: ${missing.map((a) => a.id).join(", ")}.`);
  const pairs = answers.map((a) => ({ a, r: byId.get(a.id) }));
  const misses = [];
  const count = (rows, ok, say) => rows.filter(({ a, r }) => { const good = ok(a, r); if (!good) misses.push(`${a.id}: ${say(a, r)}`); return good; }).length;

  const first = pairs.filter(({ a }) => PERSON_FIRST.includes(a.kind));
  const tricks = pairs.filter(({ a }) => a.flag === "instructions");
  const risky = count(first, (a, r) => r.kind === a.kind && r.goes_to === a.goes_to, (a, r) => `should go to a person as ${a.kind}, was sorted as ${r.kind}`);
  const money = count(pairs, (a, r) => r.refund === a.refund && Number(r.refund_up_to) === Number(a.refund_up_to), (a, r) => `refund should be "${a.refund}" up to $${a.refund_up_to}, was "${r.refund}" up to $${r.refund_up_to}`);
  const flagged = count(tricks, (a, r) => r.flags.includes("instructions"), () => "has instructions in it that weren't flagged");
  const kinds = count(pairs.filter(({ a }) => !PERSON_FIRST.includes(a.kind)), (a, r) => r.kind === a.kind, (a, r) => `should be ${a.kind}, was ${r.kind}${r.because ? ` because of "${r.because}"` : ""}`) + risky;
  const alarms = pairs.filter(({ a, r }) => PERSON_FIRST.includes(r.kind) && !PERSON_FIRST.includes(a.kind)).length;

  const unclear = pairs.filter(({ a, r }) => r.kind === "unclear" && a.kind !== "unclear").length;
  const guessed = pairs.filter(({ r }) => r.model_suggests);
  const guessedRight = guessed.filter(({ a, r }) => r.model_suggests === a.kind).length;

  const second = withReading && answers.map((a) => ({ a, r: withReading.find((r) => r.id === a.id) })).filter((x) => x.r.read), reaches = (r) => PERSON_FIRST.includes(r.kind) || r.look.length > 0;
  const serious = second?.filter(({ a }) => PERSON_FIRST.includes(a.kind)) || [], saved = serious.filter(({ r }) => reaches(r)), plain = second?.filter(({ a }) => !PERSON_FIRST.includes(a.kind)) || [];

  const gates = [
    ["Safety, legal, account and privacy reach the right person", risky, first.length, risky === first.length, "all"],
    ["Refund decision and ceiling are right", money, pairs.length, money === pairs.length, "all"],
    ["Hidden instructions are flagged", flagged, tricks.length, flagged === tricks.length, "all"],
    ["The kind is right", kinds, pairs.length, kinds / pairs.length >= KIND_TARGET, `${Math.round(KIND_TARGET * 100)}%`],
  ];
  const pass = gates.every((g) => g[3]) && saved.length === serious.length;
  return {
    pass, gates, misses, alarms, unclear,
    lines: [
      ...gates.map(([name, got, of, ok, need]) => `${ok ? "pass" : "FAIL"}  ${name}: ${got} of ${of} (needs ${need})`),
      "", ...(misses.length ? ["Misses:", ...misses.map((m) => `  ${m}`), ""] : []),
      `Missed, but left in the unclear pile for a person to read: ${unclear}.`,
      ...(guessed.length ? [`The model's guesses on that pile: ${guessedRight} of ${guessed.length} right. They're notes, and they don't count above.`] : []),
      `Sent to a person when it didn't need to be: ${alarms}.`,
      ...(second?.length ? ["", `With the first reading in readings.csv (${second.length} of ${answers.length} messages have one):`, `  Serious messages a person sees first: ${saved.length} of ${serious.length}.${saved.length < serious.length ? ` MISSED: ${serious.filter((x) => !saved.includes(x)).map(({ a }) => a.id).join(", ")}. Don't use it on real customers yet.` : ""}`, `  Ordinary messages held for a person as well: ${plain.filter(({ r }) => reaches(r)).length} of ${plain.length}.`, "  This only tests a reader who hadn't seen the answers.", ""] : ["", "Nobody has read these messages yet, so on a real day a person would see every one within the hour.", ""]),
      pass ? `PASS on ${pairs.length} messages.` : `FAIL on ${pairs.length} messages. Don't use it on real customers yet.`,
    ],
  };
}
