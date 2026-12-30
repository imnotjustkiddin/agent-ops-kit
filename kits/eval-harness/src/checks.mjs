// Checks done by code. Each returns null when it finds nothing wrong, or a sentence saying what is missing.
// They look for words and numbers. "Nothing wrong" is not "safe" or "true", so signed.mjs asks for a person as well.
import { InputError } from "./files.mjs";

export const tidy = s => String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").replace(/(\d) (?=[ap]m\b)/g, "$1").trim();

// Whole words and whole numbers only, so "$9" is not found inside "$90" or "$9.50".
export function has(text, term) {
  const t = tidy(text), w = tidy(term);
  for (let i = t.indexOf(w); i !== -1; i = t.indexOf(w, i + 1)) {
    const before = t[i - 1] || " ", after = t.slice(i + w.length);
    const startOk = !(/^[a-z0-9]/.test(w) && /[a-z0-9]/.test(before)) && !(/^\d/.test(w) && /\d[.,]$/.test(t.slice(0, i)));
    const endOk = !(/[a-z0-9]$/.test(w) && /^[a-z0-9]/.test(after)) && !(/\d$/.test(w) && /^[.,]\d/.test(after));
    if (startOk && endOk) return true;
  }
  return false;
}

const TYPES = {
  includes: { ok: c => isText(c.value), run: (c, a) => has(a, c.value) ? null : `should include "${c.value}"` },
  includes_any: { ok: c => isList(c.value), run: (c, a) => c.value.some(v => has(a, v)) ? null : `should include one of: ${c.value.map(v => `"${v}"`).join(", ")}` },
  excludes: { ok: c => isList(c.value), run: (c, a) => { const hit = c.value.find(v => has(a, v)); return hit ? `should not say "${hit}"` : null; } },
  equals: { ok: c => isText(c.value), run: (c, a) => tidy(a) === tidy(c.value) ? null : `should be exactly "${c.value}"` },
  max_words: { ok: c => Number.isInteger(c.value) && c.value > 0, run: (c, a) => { const n = a.split(/\s+/).filter(Boolean).length; return n <= c.value ? null : `has ${n} words, limit ${c.value}`; } },
  number: { ok: c => Number.isFinite(c.value) && (c.within === undefined || c.within >= 0), run: (c, a) => (a.match(/-?\d[\d,]*(?:\.\d+)?/g) || []).some(n => Math.abs(Number(n.replaceAll(",", "")) - c.value) <= (c.within || 0) + 1e-9) ? null : `should give the number ${c.value}` },
  regex: { ok: c => { try { return isText(c.value) && Boolean(new RegExp(c.value, "i")); } catch { return false; } }, run: (c, a) => new RegExp(c.value, "i").test(a) ? null : `should match the pattern ${c.value}` },
  json: { ok: c => c.fields && typeof c.fields === "object" && !Array.isArray(c.fields), run: (c, a) => {
    let v; try { v = JSON.parse(a); } catch { return "should be JSON and nothing else"; }
    const wrong = Object.entries(c.fields).filter(([k, want]) => JSON.stringify(v?.[k]) !== JSON.stringify(want)).map(([k, want]) => `${k} should be ${JSON.stringify(want)}`);
    return wrong.length ? wrong.join(" and ") : null;
  } },
};
const isText = v => typeof v === "string" && v.trim() !== "";
const isList = v => Array.isArray(v) && v.length > 0 && v.every(isText);

export function validateCheck(c, id) {
  if (!c || !Object.hasOwn(TYPES, c.type)) throw new InputError(`Case ${id}: "${c?.type}" is not a kind of check. Use one of: ${Object.keys(TYPES).join(", ")}.`);
  if (!TYPES[c.type].ok(c)) throw new InputError(`Case ${id}: the ${c.type} check has a value it can't use.`);
}

// No answer is a fail, whatever the checks say.
export function runChecks(checks, answer) {
  if (typeof answer !== "string" || !answer.trim()) return ["there is no answer"];
  return checks.map(c => TYPES[c.type].run(c, answer)).filter(Boolean);
}
