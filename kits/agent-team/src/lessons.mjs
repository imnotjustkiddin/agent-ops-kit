// What went wrong, counted by cause. Seen once is a note. Three times is a guideline. Five times with no exception is
// a rule, and a rule has a check in code, because a written rule depends on being read every time.
// Matters of taste stop at guideline. A person's taste is allowed to change on a Tuesday.
import { problem } from "./checks.mjs";
export const STEPS = { guideline: 3, rule: 5 };

export function level({ sightings, exceptions = [], taste = false }) {
  const n = sightings.length;
  if (n >= STEPS.rule && !exceptions.length && !taste) return "rule";
  return n >= STEPS.guideline ? "guideline" : "note";
}

/** Count one sighting. The same ticket can't make the same mistake count twice. */
export function see(lessons, { cause, text, ticket, at, taste = false }) {
  const old = lessons.find(l => l.cause === cause) || { cause, text, taste, sightings: [], exceptions: [] };
  if (old.sightings.some(s => s.ticket === ticket)) return { lessons, moved: null };
  const next = { ...old, sightings: [...old.sightings, { ticket, at }] }, was = old.sightings.length ? level(old) : null, is = level(next);
  return { lessons: [...lessons.filter(l => l.cause !== cause), next], moved: was === is ? null : is };
}
export const forPlanner = lessons => lessons.map(l => ({ cause: l.cause, level: level(l), text: l.text }));

/** What the crew writes down for each cause it knows. A cause that a reviewer names keeps the reviewer's own words. */
export const WORDS = {
  new_page_not_on_publish_list: "A new page must also be added to publish-list.json. Without that it is saved and never goes live.",
  hours_not_readable: "hours.json is read by the opening-hours sign on the site. Write times as 07:00-12:00, or the word closed.",
  number_without_a_fact: "Don't write a number, price, day or time that no fact in the brief supports.",
  acceptance_not_met: "Go through the acceptance checks one by one before handing over.",
};

/** The checks. Each one sleeps until its lesson has become a rule. */
export const CHECKS = {
  new_page_not_on_publish_list: {
    plan: (b, exists) => b.may_change.some(f => f.startsWith("pages/") && !exists(f)) && !b.may_change.includes("publish-list.json")
      ? [`Rule: ${WORDS.new_page_not_on_publish_list}`] : [],
    build: ({ before, after }) => Object.keys(after).filter(f => f.startsWith("pages/") && before[f] === null && after[f] !== null && !(after["publish-list.json"] || "").includes(`"${f}"`))
      .map(f => problem("new_page_not_on_publish_list", `${f} is new and isn't on publish-list.json`)),
  },
  hours_not_readable: {
    build: ({ after }) => { if (!after["hours.json"]) return []; try { return Object.entries(JSON.parse(after["hours.json"])).filter(([, v]) => !HOURS.test(v)).map(([k, v]) => problem("hours_not_readable", `hours.json: "${k}" is "${v}"`)); } catch { return [problem("hours_not_readable", "hours.json is not valid JSON")]; } },
  },
};
export const HOURS = /^(closed|\d\d:\d\d-\d\d:\d\d)$/;
export const rulesOn = lessons => lessons.filter(l => level(l) === "rule" && CHECKS[l.cause]).map(l => ({ cause: l.cause, ...CHECKS[l.cause] }));
/** A rule nobody has written a check for is only words. Say so. */
export const rulesWithoutCheck = lessons => lessons.filter(l => level(l) === "rule" && !CHECKS[l.cause]).map(l => l.cause);
