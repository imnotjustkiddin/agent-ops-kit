// The do-not-contact list. Checked when a draft is made, at the yes, and again right before anything goes out.
// A no belongs to a person at a company, not to one address. So the check looks at the name, every address we know and the company.
export const normal = email => String(email || "").trim().toLowerCase();
export const domainOf = email => normal(email).split("@")[1] || "";
export const letters = s => String(s || "").normalize("NFD").toLowerCase().replace(/[^\p{L}]/gu, "");
const bare = s => letters(String(s || "").replace(/[\s,]+(ltd|limited|llc|inc|plc|co|corp|gmbh|company)\.?$/i, ""));
/** The same name, whatever the capitals, dots or "Ltd" at the end. */
export const sameName = (a, b) => bare(a).length > 3 && bare(a) === bare(b) || letters(a).length > 3 && letters(a) === letters(b);
/** A mailbox anybody can open says nothing about where they work. */
const ANYBODYS = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|gmx|mail|zoho|fastmail|hey)\.[a-z.]+$/;
export const workDomain = email => { const d = domainOf(email); return ANYBODYS.test(d) ? "" : d; };
export const BOUNCED = "Address bounced";

const under = (a, b) => Boolean(a && b) && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));
const isHost = s => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(normal(s));
const places = cell => String(cell || "").split("|").map(s => s.trim()).filter(Boolean);
const sameplace = (a, b) => a.some(x => b.some(y => isHost(x) && isHost(y) ? under(normal(x), normal(y)) : sameName(x, y)));
const parts = name => String(name || "").replace(/[-\u2010-\u2015]/g, " ").split(/\s+/).map(letters).filter(Boolean);

/** Two names. "yes" is the same person, "maybe" shares a family name, and a person has to say. */
export function sameNames(a, b) {
  const x = parts(a), y = parts(b); if (!x.length || !y.length) return "";
  if (x.join("") === y.join("")) return "yes";
  if (x.length === 1 || y.length === 1) { const [one, all] = x.length === 1 ? [x[0], y] : [y[0], x]; return one.length > 1 && all.includes(one) ? "yes" : ""; }
  if (!x.slice(1).some(p => p.length > 1 && y.slice(1).includes(p))) return x[0] === y.at(-1) && y[0] === x.at(-1) ? "yes" : "";
  return x[0].startsWith(y[0]) || y[0].startsWith(x[0]) ? "yes" : "maybe";
}
/** Whose name is in this address? ihalloran, ines.halloran, halloran.i and inesh can all be Ines Halloran. */
export function nameInAddress(email, name) {
  const l = letters(normal(email).split("@")[0]), p = parts(name); if (!l || p.length < 2) return "";
  const f = p[0], n = p.at(-1), whole = p.slice(1).join("");
  for (const last of new Set([whole, n])) {
    if ([f, last, f + last, last + f, f[0] + last, last + f[0], f + last[0]].includes(l)) return "yes";
    if (last.length > 2 && l.includes(last)) { const rest = l.replace(last, ""); return rest.startsWith(f[0]) ? "yes" : "maybe"; }
  }
  return "";
}
const strong = (email, name) => { const l = letters(normal(email).split("@")[0]), p = parts(name); return p.length > 1 && p[0].length > 1 && p.at(-1).length > 1 && l.includes(p[0]) && l.includes(p.at(-1)); };

/** One row against one person. who: { email, name, places }. Says "exact", "yes", "maybe" or nothing. */
function rowSays(row, who) {
  const v = normal(row.value), email = normal(who.email), at = [...places(row.company), ...(row.type === "email" ? [workDomain(v)] : [])].filter(Boolean), here = [...(who.places || []), workDomain(email)].filter(Boolean);
  if (row.type === "domain") return under(domainOf(email), v) && !v.endsWith(`.${domainOf(email)}`) || here.some(p => isHost(p) && (normal(p) === v || normal(p).endsWith(`.${v}`))) || sameplace(places(row.company), here) ? "exact" : "";
  if (row.type === "company") return sameplace([row.value, ...places(row.company)], here) ? "exact" : "";
  if (row.type === "ask" && !v.includes("@")) return sameplace([row.value, ...places(row.company)], here) ? "exact" : "";
  if (!["email", "person", "ask"].includes(row.type)) return "";
  if (row.type !== "person" && v === email) return "exact";
  if (row.reason === BOUNCED) return ""; // A dead address isn't a no. Only that address is out.
  const named = row.type === "person" ? row.value : row.type === "ask" ? "" : row.name, a = sameNames(named, who.name), full = parts(named).length > 1;
  const b = row.type === "person" ? "" : nameInAddress(v, who.name), c = named ? nameInAddress(email, named) : "", d = row.type !== "person" && !who.name && letters(v.split("@")[0]) === letters(email.split("@")[0]) ? "yes" : "";
  const told = full && parts(who.name).length > 1 ? (a || (strong(v, who.name) && row.type !== "person" ? "yes" : "")) : [a, b, c, d].includes("yes") ? "yes" : [a, b, c, d].includes("maybe") ? "maybe" : "";
  if (!told) return "";
  if (sameplace(at, here)) return told;
  // The same full name, and nobody wrote down where they work. It could well be them.
  return !places(row.company).length && (full && a === "yes" && parts(who.name).length > 1 || row.type !== "person" && strong(v, who.name)) ? "maybe" : "";
}
/**
 * The one check. Is this person off limits? how is "no" (never write), or "ask" (a person decides first).
 * A row that matches by name counts until the owner has said it's somebody else.
 */
export function offLimits(rows, who) {
  let ask = null;
  for (const [i, row] of rows.entries()) {
    const says = rowSays(row, who); if (!says) continue;
    const later = (r, j) => j > i ? !(row.added_on > r.added_on) : r.added_on > row.added_on;
    if (row.type === "ask") { if (!rows.some((r, j) => j > i && r.type === "settled" && normal(r.value) === normal(row.value) && r.name === row.name)) ask ||= { how: "ask", row, about: row.value.includes("@") ? "person" : "company" }; continue; }
    if (says !== "exact" && rows.some((r, j) => r.type === "cleared" && later(r, j) && rowSays({ ...r, type: "person" }, who) === "yes" && sameNames(r.value, who.name) === "yes")) continue;
    if (says === "maybe") { ask ||= { how: "ask", row, about: "same" }; continue; }
    return { how: "no", row };
  }
  return ask;
}
/** An address on its own, for the few places that have nothing else. */
export function isSuppressed(email, list) { const r = offLimits(list, { email }); return r?.how === "no" ? r.row : null; }

export function checkSuppressionRows(rows, InputError, file = "suppression.csv") {
  rows.forEach((r, i) => {
    const host = "[a-z0-9-]+(\\.[a-z0-9-]+)+", v = normal(r.value), says = s => /\p{L}/u.test(s || "");
    const ok = r.type === "email" ? new RegExp(`^[^\\s@,;:<>"()]+@${host}$`).test(v) : r.type === "domain" ? new RegExp(`^(?!www\\.)${host}$`).test(v) : r.type === "company" ? says(v) : r.type === "person" ? says(v) && says(r.company) : ["ask", "settled", "cleared"].includes(r.type) && says(v);
    // A broken row could be somebody's opt-out, so stop instead of skipping it.
    if (!ok) throw new InputError(`${file} row ${i + 2}: type must be email or domain, with a matching value and nothing else in it, such as ann@acme.example or acme.example. A person with no address is type person, with their name as the value and their company in a company column.`);
  });
  return rows;
}
