// Reads the captions of one cut before a person does. It never says yes. It says which lines are proved, and hands a person the rest.
import { isDay } from "./chain.mjs";

/** Reasons to settle a line on its own. A line that fits none of them still goes to a person, in one list with the rest of the story. */
const CARE = [
  [/\b(allerg\w*|cure\w*|heal\w*|health\w*|pain|weight|doctor|medic\w*|anxi\w*|stress|sleep|injur\w*)\b/i, "It touches health. Cut it, or get someone qualified to check it."],
  [/\b(safe|safely|safety|danger\w*|risk\w*|can't go wrong)\b/i, "It may promise safety. Say what was done, not that it's safe."],
  [/\b(guarantee\w*|always|never fails?|anyone can|everyone|in \w+ (minutes?|days?|weeks?)|promise)\b/i, "It may promise a result. Say what happened to one person, or cut it."],
  [/\bfree\b/i, "It says free. Free to keep, free to borrow, or free with something you buy? Say which."],
  [/[$£€]\s?\d|\b\d+\s?(dollars|bucks|percent|%)|\bhalf price\b/i, "It has a price or a number. Match it to today's price list."],
  [/\b(better than|cheaper than|unlike|worse|rip.?off|other shops?|competitors?)\b/i, "It puts a rival down. You need proof, or cut it."],
  [/\b(before and after|used to look|results? pictures?|look at (?:her|his|their) )/i, "It may be somebody else's result. Whose is it, and did they agree?"],
  [/[^\p{L}\p{M}\s.,!'’"“”:;()-]|\b(hundreds?|thousands?|millions?|half|double|twice|dozens?|zero)\b/iu, "It has a number, a question or a sign in it that I can't weigh."],
  [/\b(knees?|(?:my|your|her|his) (?:back|body|skin|heart)|sick|ill|tired|energy|calm\w*|depress\w*|heals?|breath\w*|crash\w*|hurt\w*|fall|fell|fit)\b/i, "It may touch health or safety. Cut it, or get someone qualified to check it."],
  [/\b(never|every|nobody|anybody|anyone|everybody|best|most|only|perfect\w*|works?|worked|fix(?:ed|es)|lasts?|lasted|forever|eas(?:y|ier|iest|ily)|cheap\w*|fast\w*|quick\w*|better|bad\w*|good|great|amazing|lov(?:e|ed|es)|hat(?:e|ed|es)|lost|gain\w*|sav(?:e|ed|es|ing)|wins?|won|money|pay\w*|paid|bills?|cost\w*|proven|experts?|official\w*|recommend\w*|trust\w*|will|won't|fail\w*|chang(?:ed|es)|feel\w*|felt|used to|no more|thanks to|\w+est)\b|'ll\b/i, "It may promise or judge something. Is it true, and could you prove it?"],
  [/\b(certified|licen[sc]ed|qualified|insured|legal\w*|child(?:ren)?|kids?)\b/i, "It's about children, or it says somebody is qualified. Get proof, or cut it."],
  [/(?<!\p{L})(?!(?:I'm|I’m|It's|It’s|This|Meet|Hi|Hey|Hello|Say|Wait|Look|Watch|Ask|With|And|So|Then|On|At|In|See|Next|Last)\b)\p{Lu}[\p{L}'&-]+ \p{Lu}[\p{L}'&-]+/u, "It names a person or a business. Is it true, and do they mind?"],
  [/\b(ad|ads|advert\w*|sponsor\w*|partner\w*|gifted|collab\w*)\b/i, "It talks about ads and isn't a plain label."],
];
const lower = (s) => s.toLowerCase().replace(/[‘’]/g, "'"), tidy = (s) => lower(s).replace(/\s+/g, " ").trim();
/** Only spaces and a few quiet marks are ignored. A question mark, a symbol or an emoji can change what a line means, so it stays. */
const words = (s) => tidy(lower(s).replace(/[\s,!"“”:;]+/g, " ").replace(/\.(?!\d)/g, " "));

/** The business name comes from one place: the row called NAME in 07-facts.csv, exactly as the owner typed it. A word in some other fact is never a name. */
const isName = (f) => /^NAME\d*$/i.test(f.id || ""), names = (facts) => (facts || []).filter((f) => isName(f) && f.fact && f.proof && f.checked_by).map((f) => f.fact);
const plain = (s) => tidy(String(s)).replace(/ and /g, " & ").replace(/[.!]+$/, ""), NOBODY = /^(nobody|no one|no-one|none|nothing|not|never|somebody|someone|everybody|everyone|anyone|you|they|we|i)$/;
function named(name, facts) {
  const n = plain(name); if (!n || NOBODY.test(n)) return false; if (!facts) return /^\p{Lu}[\p{L}\p{N}'&-]*$/u.test(name.trim());
  return names(facts).some((x) => plain(x) === n || `#${plain(x).replace(/\s/g, "")}` === n);
}
/** The only shapes a label can have, whole, with nothing before or after. X has to be the name the owner typed. "Sponsored" isn't here, because the UK's guide advises against it. */
const HEY = "(?:(?:hi|hey|heads up|quick note|full disclosure|just so you know|before we start|okay|ok|so)(?: everyone)?,? )?", AD = "(?:paid )?(?:ad|advert|advertisement)", FOR = "(?: (?:for|to make) this(?: video| post| story| ad)?)?";
const LABELS = [`${HEY}this (?:video |post |story |one )?is an? ${AD}(?: (?:for|from|by) (.+))?`, `#?${AD}`, `#?${AD}(?: (?:for|from|by) |: ?| \\| | - | (?=#))(.+)`, `${HEY}(?:this (?:video |post |story |one )?is a )?paid partnership with (.+)`, `${HEY}(.+?) (?:paid|pays|is paying|has paid) me${FOR}`, `${HEY}i(?:'m|'ve been| am| was| got) (?:being )?paid by (.+?)${FOR}`].map((x) => new RegExp(`^${x}$`, "i"));
export function plainLabel(s, facts = null) {
  const t = String(s ?? "").replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim().replace(/[.!]$/, "");
  return LABELS.some((re) => { const m = t.match(re); return !!m && (m[1] === undefined || named(m[1], facts)); });
}
/** A label in the right shape for a name the kit doesn't know yet. The creator did nothing wrong, so the owner fixes the facts sheet. */
export function strangeName(s, facts) {
  const m = String(s ?? "").trim().replace(/[.!]$/, "").match(/^(?:hey, )?(?:this (?:video |post |story |one )?is )?(?:an? )?(?:paid partnership with|(?:paid )?(?:ad|advert|advertisement) (?:for|from|by)) (\S.{0,40})$/i); return m && !NOBODY.test(plain(m[1])) && !named(m[1], facts) ? m[1] : null;
}
/** My own line, not the law's. "The first few seconds" has to be a number before anyone can check it. */
export const LABEL_BY = 5;

// A line clears itself only if it's the fact, word for word, or one of three plain rewordings that can't change what it means.
// The same words in another order can say something else: "A seat in the class is $45" isn't "For $45 we can seat your class".
function forms(fact) {
  const f = words(fact), out = [f], can = f.match(/^you can (.+)$/), free = f.match(/^(.+) (?:is|are) free to (\p{L}+)$/u), price = f.match(/^(.+) is ([$£€]\d[\d.,]*)$/);
  if (can) out.push(can[1]); if (free) out.push(`${free[2]} ${free[1]} for free`, `you can ${free[2]} ${free[1]} for free`); if (price) out.push(`it's ${price[2]} for ${price[1]}`, `${price[1]} costs ${price[2]}`); return out;
}
const says = (line, fact) => { const l = words(line); return l !== "" && forms(fact).includes(l.replace(/^(?:so|and|also|plus|remember|okay|ok) /, "")); };
// Much looser, and never used to clear a line. It finds an old price behind new wording, so it only ever holds more.
const SMALL = new Set("a an the is are it it's its of at on in for to you your can we our and so there that's this just with".split(" ")), stem = (w) => (w.length > 3 ? w.replace(/s$/, "") : w), core = (s) => [...new Set(words(s).split(" ").filter((w) => !SMALL.has(w)).map(stem))].sort().join(" ");
/** Where order matters, only the exact words count: "cheaper than", "not", two numbers, two names. */
const fixed = (f) => /\b(than|not|no|never|without|unless|before|after|from|until|if|only)\b|n't\b/i.test(f) || (f.match(/\d+/g) || []).length > 1 || f.split(/\s+/).slice(1).filter((w) => /^\p{Lu}/u.test(w)).length > 1;
const near = (line, fact) => words(line) === words(fact) || (!fixed(fact) && core(line) !== "" && core(line) === core(fact));
/** Greetings and "link in my bio". A short closed list, and it can't promise anything. */
const DAY = "(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?", TALK = ["(?:hi|hey|hello|okay|ok|right|so|alright)?(?: ?(?:everyone|everybody|all|folks|friends))?", "(?:the )?link(?:'s| is)? in (?:my|the) (?:bio|description|comments)", "(?:book|save) (?:your|a) (?:seat|spot|place)(?: (?:with|through|at) (?:my|the) link)?(?: (?:below|in my bio))?", `see you (?:there|soon|then|next time|(?:on )?${DAY})`, "thanks for watching", "(?:here we go|let's go|let's start|watch this|here it is)(?: again)?"].map((x) => new RegExp(`^${x}$`));

/** Captions come in many shapes: 0:05, [0:05], 0:05 - text, 0:05-0:08, SRT and VTT. Joined lines of one caption are read as one. */
const T = "(?:(\\d+):)?(\\d{1,2}):(\\d{2})(?:[.,]\\d+)?", secs = (m, i) => Number(m[i] || 0) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]);
const CUE = new RegExp(`^${T}\\s*-->\\s*${T}((?:\\s+(?:align|line|position|size|vertical|region):\\S+)*)$`), START = new RegExp(`^[\\[(]?${T}[\\])]?(?:\\s*[-\\u2013\\u2014]\\s*[\\[(]?${T}[\\])]?)?(?:\\s*[-\\u2013\\u2014|:](?=\\s))?(?=\\s|$)\\s*(.*)$`);
export function captions(text) {
  const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((x) => x.trim()), out = []; let open = null;
  rows.forEach((r, i) => {
    if (!r) { open = null; return; } if ((i === 0 && r === "WEBVTT") || (/^\d+$/.test(r) && CUE.test(rows[i + 1] || ""))) return;
    const cue = r.match(CUE), m = !cue && r.match(START); if (cue) { out.push(open = { at: secs(cue, 1), text: "" }); return; }
    if (m) { const x = { at: secs(m, 1), text: m[7] }; out.push(x); open = m[7] ? null : x; return; }
    const t = r.replace(/<\/?(?:[cibu]|v [^<>]{1,30})>/g, ""); if (open) open.text = `${open.text} ${t}`.trim(); else out.push({ at: null, text: t });
  });
  return out.filter((x) => x.text);
}
// A name like "Yum! Tacos" isn't the end of a sentence, so it's tucked away while the line is cut up.
const cutUp = (x, own = []) => own.reduce((t, n, i) => t.replaceAll(n, `\uE000${i}\uE001`), x.text).split(/(?<=[.!?])(?<!\b(?:St|Dr|Mr|Mrs|Ms|Mt|Jr|Co|\p{Lu})\.)\s+/u).filter((s) => s.trim()).map((s) => ({ ...x, text: s.replace(/\uE000(\d+)\uE001/g, (_, i) => own[i]).trim() }));

/** A video, its story frames and the words under the post are three separate things to read. */
export function readCut(text, all, day, part = "video") {
  const own = names(all), facts = all.filter((f) => !isName(f)); text = text.replace(/[\uE000\uE001]/g, "?");
  const good = facts.filter((f) => f.fact && f.proof && f.checked_by && isDay(f.checked_on) && isDay(f.good_until) && f.checked_on <= day && f.good_until >= day), is = (l) => plainLabel(l.text, all);
  let n = 0; const lines = part === "video" ? captions(text).flatMap((x) => cutUp(x, own)) : text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((r) => r.trim()).flatMap((r) => { const m = r.trim().match(/^(?:story |frame |story frame )\s*(\d+)\s*[:.)-]\s*(.*)$/i); n = part === "frames" ? (m ? Number(m[1]) : n + 1) : 1; return cutUp({ at: null, frame: n, text: m && part === "frames" ? m[2] : r.trim() }, own); });
  const owned = new Set(all.flatMap((f) => core(f.fact || "").split(" ")).filter((w) => w.length > 2));
  for (const l of lines) {
    const f = good.find((x) => says(l.text, x.fact)); if (f) { l.fact = f.id; continue; } if (is(l)) { l.label = true; continue; } if (TALK.some((re) => re.test(words(l.text)))) { l.talk = true; continue; }
    const old = facts.find((x) => says(l.text, x.fact || "")); l.ask = old ? `${old.id} says this, and it isn't checked for that day.` : CARE.find(([re]) => re.test(l.text))?.[1] || (core(l.text).split(" ").some((w) => owned.has(w)) ? "It's about your business, and no fact on your list says it." : undefined); if (!l.ask) l.read = true;
  }
  const label = lines.find(is), how = "\"This is an ad\" works. So does \"This is an ad for\" and your name, once your name is in the NAME row of your facts sheet."; let no = null;
  if (!lines.length) no = "There's nothing to read."; else if (part === "frames") { const all = [...new Set(lines.map((l) => l.frame))], bare = all.filter((k) => !lines.some((l) => l.frame === k && is(l))); if (bare.length) no = `Story frame ${bare.join(", ")} has no plain ad label. ${how}`; }
  else if (part === "text") { if (!is(lines[0])) no = `The words under the post have to start with a plain ad label. ${how}`; }
  else no = !label ? `Nobody says it's an ad in plain words, on a line with nothing else in it. ${how}` : label.at === null ? "The captions have no times, so I can't tell when the label comes." : label.at > LABEL_BY ? `The label comes at ${label.at} seconds. It has to be there by second ${LABEL_BY}.` : null;
  return { lines, asks: lines.filter((l) => l.ask), reads: lines.filter((l) => l.read), label: no, frames: part === "frames" ? new Set(lines.map((l) => l.frame)).size : 0 };
}
/** Facts in these words that aren't good on the day it goes up. A price can be right on the day of the yes and wrong on the day of the post. */
export const outOfDate = (text, facts, day, part) => readCut(text, facts, day, part).lines.filter((l) => !l.fact && !l.label).flatMap((l) => { const f = facts.find((x) => !isName(x) && near(l.text, x.fact || "") && !(isDay(x.checked_on) && x.checked_on <= day && isDay(x.good_until) && x.good_until >= day)); return f ? [{ line: l.text, f }] : []; });
export const lastsUntil = (text, facts, part) => facts.filter((f) => !isName(f) && isDay(f.good_until) && readCut(text, [f], f.good_until, part).lines.some((l) => near(l.text, f.fact)));
