// What each role must be given and must give back.
// A handoff that breaks its contract never reaches the next role.
const text = (max = 2000) => ({ type: "text", max });
const list = (of, { min = 0, max = 50 } = {}) => ({ type: "list", of, min, max });
const shape = fields => ({ type: "shape", fields });
const choice = (...values) => ({ type: "choice", values });

const flag = choice(true, false);
const file = shape({ name: text(200), text: { type: "text", max: 20000, blank: true } });

/** What every source must hand to the crew, wherever the ticket came from. */
export const ticket = shape({ source: text(40), ref: text(200), "thread?": text(200), from: text(200), trusted: flag, title: text(200), text: text(8000), received: text(40) });

const fact = shape({ id: text(10), claim: text(400), source: text(200), quote: text(500) });
const test = shape({ id: text(10), must: text(300), file: text(200), check: choice("contains", "lacks"), text: text(500) });

/** The brief. Every later step reads it, and nobody after the planner may change it. */
export const brief = shape({
  goal: text(400), lane: text(60), risk: choice("small", "wide", "yours"),
  may_change: list(text(200), { min: 1, max: 6 }),
  facts: list(fact, { max: 12 }),
  acceptance: list(test, { min: 1, max: 8 }),
  wait_for: list(shape({ kind: choice("date", "person"), what: text(300), "date?": text(10) }), { max: 4 }), // What has to be true first. Empty means now.
  watch_for: text(400),
});
const learned = list(shape({ cause: text(80), level: choice("note", "guideline", "rule"), text: text(400) }));
const change = shape({ file: text(200), "find?": text(4000), replace: { type: "text", max: 8000, blank: true } });

export const contracts = {
  planner: {
    takes: shape({ ticket: shape({ title: text(200), text: text(8000), from: text(200), trusted: flag }), lanes: list(text(60), { min: 1 }), sources: list(file, { min: 1 }), files: list(file), lessons: learned, "answers?": list(shape({ from: text(200), text: text(4000) })), "earlier?": list(text(600)) }),
    gives: shape({
      decision: choice("build", "ask", "person", "close"), reason: text(400),
      "brief?": brief,
      "ask?": shape({ who: text(120), about: text(200), message: text(1500) }),
      "person?": shape({ kind: choice("login", "money", "signature", "decision"), title: text(90), recommend: text(300), steps: list(text(200), { min: 1, max: 5 }), draft: text(3000) }),
    }),
  },
  builder: {
    takes: shape({ brief, files: list(file), "previous?": list(change), "problems?": list(text(600), { min: 1 }) }),
    gives: shape({ changes: list(change, { min: 1, max: 10 }), note: text(500) }),
  },
  reviewer: {
    takes: shape({ brief, before: list(file), after: list(file), known_causes: list(text(80)) }),
    gives: shape({ verdict: choice("pass", "fix", "escalate"), saw: list(shape({ test: text(10), quote: text(500) })), problems: list(shape({ cause: text(80), text: text(400) }), { max: 8 }) }),
  },
};

// Returns a list of problems. An empty list means the value fits.
export function check(value, rule, at = "reply") {
  if (rule.type === "text") return typeof value !== "string" ? [`${at} must be text`] : !rule.blank && !value.trim() ? [`${at} is empty`] : value.length > rule.max ? [`${at} is longer than ${rule.max} characters`] : [];
  if (rule.type === "choice") return rule.values.includes(value) ? [] : [`${at} must be one of: ${rule.values.join(", ")}`];
  if (rule.type === "list") {
    if (!Array.isArray(value)) return [`${at} must be a list`];
    if (value.length < rule.min) return [`${at} needs at least ${rule.min}`];
    if (value.length > rule.max) return [`${at} has more than ${rule.max}`];
    return value.flatMap((v, i) => check(v, rule.of, `${at}[${i}]`));
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return [`${at} must be an object`];
  const problems = [], known = new Set();
  for (const [k, r] of Object.entries(rule.fields)) {
    const optional = k.endsWith("?"), name = optional ? k.slice(0, -1) : k;
    known.add(name);
    if (!Object.hasOwn(value, name)) { if (!optional) problems.push(`${at}.${name} is missing`); }
    else problems.push(...check(value[name], r, `${at}.${name}`));
  }
  for (const k of Object.keys(value)) if (!known.has(k)) problems.push(`${at}.${k} was not asked for`);
  return problems;
}

// Models sometimes wrap JSON in a code fence. Accept that, and nothing looser.
export function parseReply(raw) {
  const m = String(raw).trim().match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/);
  try { return { value: JSON.parse(m ? m[1] : raw) }; } catch { return { problem: "The reply was not a single JSON object" }; }
}
