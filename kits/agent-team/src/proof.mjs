// What may go out without a person? Only a whole page a person already said yes to, word for word, under the same name,
// and only until the last day they gave for it. Nothing here reads the words or weighs them. Three versions of this kit tried that,
// and each one was fooled by true words in the wrong place. Every other change is a before and after for a person.
import { createHash } from "node:crypto";
import { tokens } from "./checks.mjs";

/** pages: [{ file, text, until }], the ones a person said may be used again. day: "2026-12-07". Returns the files nobody has said yes to. */
export function notApproved({ before, after, pages, day }) {
  const yes = (f, text) => pages.some(p => p.file === f && p.text === text && p.until >= day);
  // The page it replaces has to be an approved one too. If it isn't, somebody has edited it since, and going back would wipe that out.
  return Object.keys(after).filter(f => after[f] !== before[f] && !(yes(f, after[f]) && (before[f] === null || yes(f, before[f]))));
}

/* ---- two nets made of words. Both leak, so neither one lets anything out. They only put more in front of a person. ---- */
const DAYS = "(?:mon|tues|wednes|thurs|fri|satur|sun)day|weekend|christmas|easter|new year|january|february|march|april|may|june|july|august|september|october|november|december";
const WAIT = new RegExp(`\\b(?:not before|no earlier|until|till|unless|except|provided|providing|assuming|as long as|as soon as|once|after|before|wait|waits|waiting|hold (?:off|on|it|this|back|fire)|if|first|sign(?:s|ed)?[ -]?off|sign(?:s|ed)? it|ok(?:ay)?(?:s|ed|'d)?|approv\\w*|says? (?:so|yes)|permission|confirm\\w*|check with|ask \\w+|go[- ]ahead|green light|pending|subject to|depend\\w*|don['’]t (?:post|publish|put|do|change|send)|not yet|starting|starts|ready|next \\w+|(?:not|no) (?:sooner|now|earlier|yet)|sooner|mon|tues?|wed|thurs?|fri|tomorrow|tonight|later|soon|in (?:a|an|\\w+) (?:days?|weeks?|months?)|when (?:\\w+ ){1,3}?(?:has|have|is|are|says?|signs?|gets?|comes?|arrives?|agrees?|finish\\w*)|(?:at|on|from|over|in|by|this|for) (?:the )?(?:${DAYS}|end of)|the \\d{1,2}(?:st|nd|rd|th)|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?)\\b`, "i");
/** Sentences in the ticket that sound like "not yet", and dates, days or amounts that never reached the brief. */
export function conditions(ticket, brief) {
  const has = JSON.stringify(brief), there = new Set(tokens(has)), amounts = ticket.match(/[$£€]\s?\d[\d,.]*\d|[$£€]\s?\d/g) || [];
  return [...new Set([
    ...ticket.split(/\n|(?<=[.!?])\s+/).filter(s => WAIT.test(s)).map(s => `The ticket says: “${s.trim().slice(0, 300)}”`),
    ...[...tokens(ticket).filter(t => /^date |day$|%$/.test(t) && !there.has(t)).map(t => t.replace(/^date /, "the date ")), ...amounts.filter(a => !there.has(tokens(a)[0]))].map(x => `The ticket says ${x}, and the brief doesn't`),
  ])];
}

const URGENT = /\b(?:hurt\w*|injur\w*|ill|illness|sick\w*|unwell|poison\w*|vomit\w*|threw up|throwing up|hospital\w*|ambulance|doctor|a ?& ?e|emergency|bleed\w*|blood|burn(?:ed|t|s)? (?:my|his|her|their|our|the|a)|burns|chok\w*|faint\w*|collapse\w*|chipped|broke (?:my|his|her|a|their) tooth|tooth|dentist|allerg\w*|anaphyla\w*|epi-?pen|nuts? in|reaction|rash|swell\w*|swollen|gluten|coeliac|celiac|mou?ld\w*|glass|metal|plastic|needle|screw|gas|smoke|fire|leak\w*|carbon monoxide|refund\w*|money back|reimburse\w*|compensat\w*|overcharg\w*|charged (?:me |us )?(?:twice|two|again|wrong)|owe[sd]?|unpaid|overdue|debt\w*|bank(?! holiday)\w*|account (?:number|details)|sort code|iban|fraud\w*|scam\w*|stolen|theft|lawyer\w*|solicitor\w*|attorney\w*|legal\w*|sue|suing|sued|court|police|inspector\w*|evict\w*|lease|landlord|died|death|dying|threat\w*|unsafe|danger\w*)\b/i;
/** Somebody hurt or ill, money back, gas, glass, the bank. The owner reads these before any helper does. */
export const urgent = text => text.match(URGENT)?.[0] ?? null;
