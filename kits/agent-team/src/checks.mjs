// Checks done by code. They cost nothing and never have an off day, so they run before any reviewer.
// Each problem is { cause, text }. The cause is a short fixed name, so the same mistake can be counted.
const flat = s => s.replace(/\s+/g, " ").trim();
const words = s => s.split(/\s+/).filter(Boolean).length;
/** The longest brief. A longer one usually holds two tickets. */
const MOST_WORDS = 180;
export const problem = (cause, text) => ({ cause, text });

/* ---- numbers, prices, times and days ---- */
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = MONTHS.map(m => m === "may" ? m : m === "september" ? "sept?(?:ember)?" : `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|"), monthOf = m => two(MONTHS.findIndex(x => x.startsWith(m.slice(0, 3))) + 1); // "24 December", "December 24th" and "Dec 24" too.
const two = n => String(n).padStart(2, "0");
const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12 }; // Not "one", which is more often a word than a number.
const asDigits = s => s.replace(new RegExp(`\\b(${Object.keys(NUMBERS).join("|")})\\b`, "g"), w => NUMBERS[w]);
/** "7am", "07:00" and "noon" are one time each. "24 December", "December 24" and "2026-12-24" are one date, and a year is checked by itself. Otherwise a right answer looks wrong. */
export function tokens(text) {
  const out = []; let s = asDigits(text.toLowerCase()).replace(/\b([ap])\.m\b\.?/g, "$1m").replace(/(\$\d+)\.00\b/g, "$1");
  const take = (re, make) => { s = s.replace(re, (...m) => { out.push(...[make(...m)].flat().filter(Boolean)); return " "; }); };
  take(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (_, y, m, d) => [`date ${m}-${d}`, y]);
  take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH})\\b\\.?(?:,? (\\d{4}))?`, "g"), (_, d, m, y) => [`date ${monthOf(m)}-${two(d)}`, y]);
  take(new RegExp(`\\b(${MONTH})\\.? (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:,? (\\d{4}))?`, "g"), (_, m, d, y) => [`date ${monthOf(m)}-${two(d)}`, y]);
  take(/\b(\d{1,2})(?::(\d\d))?\s?(am|pm)\b/g, (_, h, m, x) => `time ${two(h % 12 + (x === "pm" ? 12 : 0))}:${m || "00"}`);
  take(/\b(\d{1,2}):(\d\d)\b/g, (_, h, m) => `time ${two(h)}:${m}`);
  take(/\bnoon\b/g, () => "time 12:00");
  take(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/g, d => d);
  take(/\d+(?:[.,]\d+)*%?/g, n => n.replace(/,/g, ""));
  return out;
}

/* ---- the brief ---- */
const safe = f => !/^[/\\]|\\|:/.test(f) && f.split("/").every(p => p && p !== "." && p !== "..");
const RESERVED_WORDS = /\b(refund|discount|price|contract|agreement|signature|allerg\w*|gluten|medical|password|invoice|bank)\b/i;

/** Does this touch something only a person may decide? Null if it doesn't. */
export function reservedTopic(brief, rules) {
  const file = brief.may_change.find(f => rules.files.some(r => r.toLowerCase() === f.toLowerCase())); // Many computers treat Prices.json and prices.json as one file.
  if (file) return `${file} is on the reserved list`;
  if (rules.lanes.includes(brief.lane)) return `"${brief.lane}" is a reserved kind of work`;
  const word = [brief.goal, ...brief.acceptance.map(a => a.text)].join(" ").match(RESERVED_WORDS);
  return word ? `the brief mentions "${word[0].toLowerCase()}"` : null;
}
/** Which facts rest on something an outsider wrote? */
export const outsideFacts = (brief, sources) => brief.facts.filter(f => sources.find(s => s.name === f.source)?.trusted === false);

export function checkPlan(plan, { sources, known, lanes, reserved }) {
  const need = { build: "brief", ask: "ask", person: "person" }[plan.decision];
  if (need && !plan[need]) return [`decision is "${plan.decision}", so "${need}" is needed`];
  if (plan.decision !== "build") return [];
  const b = plan.brief, bad = [];
  if (!lanes.includes(b.lane)) bad.push(`lane must be one of: ${lanes.join(", ")}`);
  for (const f of b.may_change) if (!safe(f) || !known(f)) bad.push(`may_change: "${f}" is not a file this crew looks after`);
  for (const f of b.facts) {
    const s = sources.find(x => x.name === f.source);
    if (!s) bad.push(`${f.id} names a source that was not given: ${f.source}`);
    else if (!flat(s.text).includes(flat(f.quote))) bad.push(`${f.id}: the quote is not in ${f.source}`);
  }
  for (const a of b.acceptance) if (!b.may_change.includes(a.file)) bad.push(`acceptance ${a.id} looks at ${a.file}, which is not in may_change`);
  if (new Set(b.acceptance.map(a => a.id)).size !== b.acceptance.length) bad.push("two acceptance checks have the same id");
  for (const w of b.wait_for) if (w.kind === "date" && !(/^\d{4}-\d\d-\d\d$/.test(w.date || "") && !Number.isNaN(Date.parse(w.date)))) bad.push(`wait_for: "${w.what}" needs a date like 2026-12-24`);
  const outside = outsideFacts(b, sources), topic = reservedTopic(b, reserved);
  if (outside.length && topic) bad.push(`${outside[0].id} comes from an outside message, and ${topic}. An outsider can ask, but can't set that. Close it, or send it to a person`);
  const n = words([b.goal, b.watch_for, ...b.facts.map(f => f.claim), ...b.acceptance.map(a => a.must)].join(" "));
  if (n > MOST_WORDS) bad.push(`the brief has ${n} words. The limit is ${MOST_WORDS}, and a longer one is usually two tickets`);
  return bad;
}

/* ---- the build ---- */
/** Put the changes on top of what is there now. files: { name: text, or null if it doesn't exist }. */
export function applyChanges(files, changes) {
  const out = { ...files }, bad = [];
  for (const c of changes) {
    if (!Object.hasOwn(files, c.file)) { bad.push(`${c.file} is outside this ticket's scope`); continue; }
    const now = out[c.file];
    if (c.find === undefined) { if (now !== null) bad.push(`${c.file} already exists. Say which words to find and replace`); else out[c.file] = c.replace; continue; }
    const hits = now === null ? 0 : now.split(c.find).length - 1;
    if (hits !== 1) bad.push(`${c.file}: the words to find appear ${hits} times. They must appear exactly once`);
    else out[c.file] = now.split(c.find).join(c.replace);
  }
  return { after: out, bad };
}

/** One row for each acceptance check: was it true before, and is it true after? This table is the builder's evidence, and code fills it in. */
export function evidence(acceptance, before, after) {
  const holds = (a, files) => { const has = (files[a.file] ?? "").includes(a.text); return a.check === "contains" ? has : files[a.file] !== null && files[a.file] !== undefined && !has; };
  return acceptance.map(a => ({ id: a.id, must: a.must, file: a.file, before: holds(a, before), after: holds(a, after) }));
}

export function checkBuild({ brief, before, after, rules = [] }) {
  const bad = [], allowed = new Set(brief.facts.flatMap(f => tokens(f.quote)));
  for (const row of evidence(brief.acceptance, before, after)) if (!row.after) bad.push(problem("acceptance_not_met", `${row.id} is not met: ${row.must}`));
  for (const f of Object.keys(after)) {
    if (after[f] === before[f]) continue;
    const had = new Set(tokens(before[f] ?? ""));
    for (const t of new Set(tokens(after[f] ?? ""))) if (!had.has(t) && !allowed.has(t)) bad.push(problem("number_without_a_fact", `${f} now says "${t.replace(/^(date|time) /, "")}", and no fact in the brief supports it`));
  }
  for (const r of rules) bad.push(...(r.build?.({ brief, before, after }) || []));
  return bad;
}

/** The reviewer has to show it looked. A quote that isn't in the result means that it didn't. */
export function checkReview(v, { brief, after }) {
  const bad = [], all = Object.values(after).filter(x => x !== null).map(flat);
  for (const s of v.saw) if (!all.some(t => t.includes(flat(s.quote)))) bad.push(`saw ${s.test}: "${s.quote}" is not in the result`);
  if (v.verdict === "pass") for (const a of brief.acceptance) if (a.check === "contains" && !v.saw.some(s => s.test === a.id)) bad.push(`a pass must quote what it saw for ${a.id}`);
  if (v.verdict !== "pass" && !v.problems.length) bad.push(`verdict is "${v.verdict}", so name at least one problem`);
  return bad;
}
