// Dates as people say them, turned into dates a ledger can use. Times are plain local text, such as 2027-02-02T10:00.
import { InputError } from "./files.mjs";
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const cap = s => s[0].toUpperCase() + s.slice(1), D = s => new Date(s.slice(0, 10) + "T00:00Z");

export const day = at => at.slice(0, 10);
export const addDays = (d, n) => new Date(D(d).getTime() + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((D(b) - D(a)) / 864e5);
export const minutesBetween = (a, b) => Math.round((new Date(b + ":00Z") - new Date(a + ":00Z")) / 6e4);
export const nice = d => `${cap(DAYS[D(d).getUTCDay()])} ${D(d).getUTCDate()} ${cap(MONTHS[D(d).getUTCMonth()])}`;
export const niceTime = at => `${nice(at)} at ${at.slice(11, 16)}`;
export function workingDays(d, n) { while (n > 0) { d = addDays(d, 1); if (![0, 6].includes(D(d).getUTCDay())) n--; } return d; }
export function checkTime(at, name) { if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at || "") || Number.isNaN(+new Date(at + ":00Z")) || new Date(at + ":00Z").toISOString().slice(0, 16) !== at) throw new InputError(`${name} needs a time like 2027-02-02T10:00. It says "${at || "nothing"}".`); return at; }

const NTH = "(?:\\d{1,2})(?:st|nd|rd|th)?", LONG = MONTHS.join("|"), MON = `${LONG}|(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\b\\.?`, WD = DAYS.join("|"), WDS = `${WD}|(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\\b\\.?`, YEAR = "(?:,? 20\\d\\d)?", FIGURES = "20\\d\\d-\\d\\d-\\d\\d|\\d{1,2}/\\d{1,2}(?:/(?:20)?\\d\\d)?|\\d{1,2}[.-]\\d{1,2}[.-](?:20)?\\d\\d", COUNT = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 }, NUM = `\\d{1,2}|${Object.keys(COUNT).join("|")}`;
// Days said as words, "the seventeenth of March". A clock time with no day beside it means today, "by five".
const ORD = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first".split(" "), WORD = [...ORD].reverse().join("|").replace(/-/g, "[- ]");
const HOUR = "(?:(?:half|quarter|ten|five|twenty) (?:past|to) )?(?:\\d{1,2}(?:[:.]\\d\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midday|lunchtime|close of business|close of play)(?: ?(?:am|pm|o'clock)\\b)?", CLOCK = new RegExp(`\\b(?:by|before) ${HOUR}(?=[.,!]|$| today)`, "i"), BESIDE = new RegExp(`\\b(?:by|before|at|around) ${HOUR}(?: on)? $`, "i");
const FULL = `(?:${WDS}),? (?:the )?(?:(?:${NTH}|${WORD})(?: of)? (?:${MON})${YEAR}|(?:${MON}) (?:the )?(?:${NTH}|${WORD})${YEAR}|\\d{1,2}(?:st|nd|rd|th)|(?:${WORD})(?=[.,!]|$))`; // "Monday 8 February". The day and the date have to agree.
const PHRASE = new RegExp(`\\b(?:(by|before|on|for|within)\\s+)?(?:the\\s+)?(${FULL}|${FIGURES}|day after tomorrow|(?:a )?week (?:from )?today|(?:a )?week (?:from |on )?(?:tomorrow|${WD})|(?:${WD}) week|(?:in )?(?:${NUM}) (?:days?|weeks?)(?: time)?|today|this (?:morning|lunchtime|afternoon|evening)|tonight|tomorrow|this week|weekend|(?:${WORD}) of (?:${MON})${YEAR}|(?:${MON}) (?:the )?(?:${WORD})${YEAR}|(?:${WORD})(?=[.,!]|$)|end of (?:the |this )?month|(?:the )?end of (?:the |this )?(?:day|week)|next (?:week|${WD})|(?:this )?(?:${WD})(?: (?:morning|afternoon|evening|night))?|${NTH}(?: of)? (?:${MON})${YEAR}|(?:${MON}) (?:the )?${NTH}${YEAR}|\\d{1,2}(?:st|nd|rd|th))(?!\\w)`, "gi");
// Words beside a day that turn it into some other day, or into no day at all. A date next to one of these isn't treated as said.
const TURNS = /\b(?:not (?:before|on|by)|after|since|last|every|or|until|except|between|than|around|about|some|any) (?:the )?$/i, TURNED = new RegExp(`^(?:,? (?:or|and|next) | to (?:the |next )?(?:${WD}|${WORD}|\\d)|-| after\\b| at the (?:earliest|latest)| fortnight|,? (?:not|but)\\b|'s\\b| (?:at|for) the soonest)`, "i");
// Time words that a plain day doesn't use. If one is left over once the day is taken out, somebody meant a day this file can't work out.
const ODD = new RegExp(`\\b(?:fortnights?|weekends?|weeks?|months?|years?|quarters?|half-?term|holidays?|summer|autumn|winter|spring|easter|christmas|working day|\\d{1,2}/\\d{1,2}|(?:first|second|third|fourth|last|other|couple of|one of|the one|one) (?:the |these |those )?(?:${WD}s?|after|before|following)|(?:${WD}) (?:the|of|before|after|when|once)|(?:${WD})s)\\b`, "i"), BIG = new RegExp(`\\b(?:${MONTHS.map(cap).join("|")}|Feb|Apr|Aug|Sept?|Oct|Nov|Dec|(?:[Bb]y|[Ii]n|[Bb]efore|[Oo]f|[Ee]arly|[Ll]ate|[Mm]id|[Ee]nd) (?:Jan|Mar|Jun|Jul)|(?:[Bb]y|[Oo]n|[Bb]efore|[Ff]or|[Nn]ext) (?:Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat|Sun))\\b`), NEAR = new RegExp(`\\b(?:${FIGURES}|\\d{1,2}(?:st|nd|rd|th)|(?:by|on|before) (?:the )?\\d{1,2} (?:${MON}))(?!\\w)`, "i");
const oddDay = s => { const t = s.replace(/\b(?:from|of) last (?:week|month|year)\b(?! of)/gi, "").replace(/(^|[,.] )May (?=I|we)/g, "$1"); return ODD.test(t) || BIG.test(t); }; // "The roll from last week" says which roll, not which day.
// "The Saturday guest count" says which count, not which day it's due.
const partOfName = (s, m) => !m[1] && new RegExp(`^(?:the )?(?:${WD})\\b`, "i").test(m[0]) && (/^the /i.test(m[0]) || /\b(?:a|an|the|your|our|my|this)\s+$/i.test(s.slice(0, m.index))) && /^ (?!instead|now|if|and|so|or|then|at\b)\w/i.test(s.slice(m.index + m[0].length));
// "You may", "we march on" and "give Jan 2 chairs" aren't dates. A bare number beside one of these has to look like a date, and so does "the 5th" with a word after it.
const GOES_ON = /^(?:\W*$|[,.;:!?)]|\s+(?:so|and|or|if|at|in|to|as|then|with|when|once|because|but|please|thanks|instead|now|latest|morning|afternoon|evening|I|we|you|works?|is|suits|will|would|should|for)\b)/i;
const notADay = (s, m) => { const w = m[2], after = s.slice(m.index + m[0].length), by = /^(?:by|before|on)$/i.test(m[1] || "");
  if (/^\d{1,2}(?:st|nd|rd|th)$/i.test(w)) return !GOES_ON.test(after);
  if (new RegExp(`^(?:${FIGURES})$`).test(w)) return !by || /^\s*(?:inch|scale|of|size)\b/i.test(after);
  if (!/\b(?:may|march|mar|jan)\b/i.test(w) || new RegExp(`^(?:${WDS}),? `, "i").test(w) || /\d(?:st|nd|rd|th)|20\d\d/i.test(w) || !/\d/.test(w)) return false;
  return !by && (/\b(?:may|march|mar|jan)\b/.test(w) || !GOES_ON.test(after)) || (by && /\b(?:may|march)\b/.test(w) && !GOES_ON.test(after)); };
/** Is there a day in here at all, even one this file can't work out? */
export const hasDay = s => oddDay(s) || NEAR.test(s) || new RegExp(`\\b(?:${WD}|today|tonight|tomorrow)\\b`, "i").test(s);

/** "Mon. 8 Feb" in full, so there's one way to read it. */
const plainDay = s => s.toLowerCase().replace(/\b(jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b\.?/g, w => MONTHS.find(x => x.startsWith(w.slice(0, 3)))).replace(/\b(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b\.?/g, w => DAYS.find(x => x.startsWith(w.slice(0, 3))));
const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** "13/2" can only be the 13th of February. "8/2" could be two days, so it stays a question. */
function inFigures(s, saidOn) {
  const n = s.split(/\D/).map(Number); if (n[0] > 2000) { const d = real(...n); return d >= saidOn ? d : null; }
  const [a, b, y] = n, find = (d, m) => { if (y !== undefined) return real(y < 100 ? 2000 + y : y, m, d); const x = real(Number(saidOn.slice(0, 4)), m, d); return x && x >= saidOn ? x : real(Number(saidOn.slice(0, 4)) + 1, m, d); };
  const can = [...new Set([find(a, b), find(b, a)].filter(Boolean))]; return can.length === 1 && can[0] >= saidOn ? can[0] : null;
}

/**
 * Finds the day in a sentence. Returns null when nobody named one, or when the words beside it change what it means. A missing date is a fact worth keeping.
 * loose is true for "this week" and "by the weekend", where nobody named a day at all. clock is true when only an hour was said.
 * unsure is true for phrases two people could read differently, such as "next Tuesday", and when a sentence has two days in it.
 */
export function findDate(text, saidOn) {
  const all = [...text.matchAll(PHRASE)].filter(m => m[1]?.toLowerCase() !== "within" || /day|week/i.test(m[2])).filter(m => !/^weekend$/i.test(m[2]) || /^(?:by|before)$/i.test(m[1] || "")).filter(m => !new RegExp(`^(?:${WORD})$`, "i").test(m[2]) || /^(?:by|before|on) the /i.test(m[0])).filter(m => !partOfName(text, m)).filter(m => !notADay(text, m));
  if (!all.length) { const c = CLOCK.exec(text); return c && !oddDay(text) ? { date: day(saidOn), said: c[0].trim(), unsure: true, clock: true } : null; }
  const by = all.filter(m => /^(by|before|within)$/i.test(m[1] || "")), m = by.length === 1 ? by[0] : all[0];
  if (TURNS.test(text.slice(0, m.index)) || TURNED.test(text.slice(m.index + m[0].length)) || /(?:\bnot |\d(?:st|nd|rd|th)?(?:\s?[-\u2013\/]\s?| (?:and|to) (?:the )?))$/i.test(text.slice(0, m.index))) return null;
  if (oddDay(`${text.slice(0, m.index)} ${/\b(?:last|first|second|third|other)\s*$/i.test(text.slice(0, m.index)) ? "week" : ""} ${text.slice(m.index + m[0].length)}`) || new RegExp(`^ (?:the|of|before|after|when|once)\\b`, "i").test(text.slice(m.index + m[0].length))) return null;
  const word = plainDay(m[2]), today = D(saidOn).getUTCDay(), said = (BESIDE.exec(text.slice(0, m.index))?.[0] || "") + m[0]; let date, loose = false, unsure = all.length > 1 && by.length !== 1;
  const nextWeekday = name => addDays(saidOn, ((DAYS.indexOf(name) - today + 6) % 7) + 1);
  const wd = DAYS.find(x => word.includes(x)), year = Number(/\b20\d\d\b/.exec(word)?.[0]) || 0, num = parseInt(word.replace(/\b20\d\d\b/, "").match(/\d+/)?.[0], 10) || ORD.indexOf((new RegExp(`\\b(?:${WORD})\\b`).exec(word)?.[0] || "").replace(" ", "-")) + 1, mon = MONTHS.findIndex(x => word.includes(x)), some = new RegExp(`^(?:in )?(${NUM}) (day|week)s?`).exec(word);
  if (new RegExp(`^(?:${FIGURES})$`).test(word)) { date = inFigures(word, saidOn); if (!date) return null; }
  else if (year) { date = real(year, mon + 1, num); if (!date || date < saidOn || (wd && DAYS[D(date).getUTCDay()] !== wd)) return null; }
  else if (/^(today|this (morning|lunchtime|afternoon|evening)|tonight|(the )?end of (the |this )?day)$/.test(word)) date = saidOn;
  else if (/^(this week|weekend)$/.test(word)) { if ([0, 6].includes(today)) return null; date = today === 5 ? saidOn : nextWeekday("friday"); loose = unsure = true; }
  else if (word === "day after tomorrow") date = addDays(saidOn, 2);
  else if (/week (from )?today$/.test(word)) date = addDays(saidOn, 7);
  else if (/week (from |on )?tomorrow$/.test(word)) date = addDays(saidOn, 8);
  else if (wd && new RegExp(`^${FULL}$`, "i").test(word)) { for (let i = 0; i < 366 && !date; i++) { const d = addDays(saidOn, i), x = D(d); if (x.getUTCDate() === num && (mon < 0 || x.getUTCMonth() === mon)) date = d; } if (!date || DAYS[D(date).getUTCDay()] !== wd) return null; }
  else if (wd && /^(a )?week|week$/.test(word)) { date = addDays(nextWeekday(wd), 7); unsure = true; }
  else if (some) { date = addDays(saidOn, (COUNT[some[1]] || Number(some[1])) * (some[2] === "week" ? 7 : 1)); unsure = true; if (!/^in /.test(word) && !/^within$/i.test(m[1] || "") && !/time$/.test(word)) return null; }
  else if (word === "tomorrow") date = addDays(saidOn, 1);
  else if (/month$/.test(word)) date = addDays(`${addDays(saidOn.slice(0, 8) + "01", 32).slice(0, 8)}01`, -1);
  else if (/end of/.test(word)) date = today === 5 ? saidOn : nextWeekday("friday");
  else if (word === "next week") { date = addDays(nextWeekday("monday"), 4); unsure = true; }
  else if (word.startsWith("next ")) { date = addDays(nextWeekday("monday"), (DAYS.indexOf(wd) + 6) % 7); unsure = true; }
  else if (wd) date = nextWeekday(wd);
  else {
    for (let i = 0; i < 62 && !date; i++) { const d = addDays(saidOn, i), x = D(d); if (x.getUTCDate() === num && (mon < 0 || x.getUTCMonth() === mon)) date = d; }
    for (let i = 62; i < 366 && !date && mon >= 0; i++) { const d = addDays(saidOn, i), x = D(d); if (x.getUTCDate() === num && x.getUTCMonth() === mon) date = d; }
    if (!date) return null;
  }
  if (m[1]?.toLowerCase() === "before" && word !== "weekend") date = addDays(date, -1);
  return { date, said: said.trim(), unsure: unsure && !(word === "weekend" && /before/i.test(m[1])), ...(loose && !/before/i.test(m[1] || "") ? { loose } : {}) };
}
