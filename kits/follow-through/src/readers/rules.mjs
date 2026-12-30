// The second net. It pulls promises out with word rules, so that a reading can be checked against something that never changes its mind. It never fills a draft alone.
// Three piles. "yes" is a plain promise. "maybe" has an if in it. "unsure" is a line these rules can't settle, and a person sees it.
// It hears only the shapes below. A line with a day in it is shown even if nothing else fits. Anything stranger is missed without a word, so read the end of a call yourself.
import { findDate } from "../time.mjs";
import { sentences, about, names, fullName } from "../words.mjs";

const VERB = "send|get|check|confirm|book|draft|find|order|put|deliver|bring|call|share|ask|drop|measure|email|write|copy|forward|sort|set|update|arrange|review|follow|pay|chase|fix|pop|pick|sign|let|work|print|phone|look|post|prepare|hold|make|finish|text|message|reserve|hire|return|collect|cancel|speak|talk|schedule|clean|show|submit|add|change|remove|reply|repair|replace|move|upload|ring|buy|quote|tell|invite|organi[sz]e|contact|mark|delete";
/** Words that turn a promise into something else. */
export const NOT = /\b(?:not|no|nor|never|nobody|none|nothing|neither|cannot|hardly|doubt|unless|if|maybe|perhaps|might|supposed|said|says|told)\b|n't\b/i;
/** "I'll" has to open the sentence. "Do you think I'll" and "I can't promise I'll" say something else. */
export const START = /^(?:(?:ok|okay|right|so|great|good|yes|yep|yeah|sure|and|well|then|now|lovely|perfect|of course|no problem|no worries|thanks|thank you)\b[,.!]?\s+|\w+, )*(?:then |so )?(?:I'll|I will|we'll|we will|I can|we can)\b/i;
export const LEAD = /\b(I'll|I will|we'll|we will|I can|we can)\s+((?:(?:\w+ly|also|then|just|still|now|never)\s+)*)([a-z]+)\b(.*)/i, KNOWN = new RegExp(`^(?:${VERB})$`, "i");
const ASK = new RegExp(`\\b(?:can|could|would|will) you\\s+(?:please\\s+)?(${VERB})\\b(.*)\\?`, "i");
const YES = /^(yes|yep|yeah|sure|of course|will do|no problem|absolutely|happy to)\b/i, BUT = /\b(but|not|though|unless|if|except|depends|maybe|can't|won't|don't)\b/i;
const IFFY = /\b(if|unless|maybe|might|try to|hopefully|hope|probably|possibly|perhaps)\b/i, CHECK_IF = /\b(check|ask|see|find out|confirm)\b[^,]{0,25}? if\b/gi;
const TALK = /^(be|see|think|say|know|need|want|like|love|guess|admit|bet|remember|forget|miss|never|have)$/i, IDIOM = /^(call|get|make) (that|it) (a|an|the|clear)\b/i;
const SOFT = /\b(leave (?:that|it|this|them|the \w+) (?:with|to) me|consider it done|(?:I'm|we're) on it|I've got (?:that|this|it)\b|count on me|(?:I|we)(?: should|'d love to|'d be happy to| owe you)|happy to (?:send|call|get|bring|ask|email|check|do|share)|I (?:might|may) (?:send|call|get|bring|ask|email|check|do|be able))\b/i, NOBODY = /\b(someone|somebody|one of us|anyone) (?:should|needs? to|ought to|has to|could)\b/i;
const FIX = /^(?:(?:actually|sorry|wait|no|oh|ok|okay)[,. ]+)*(?:let's |let me )?(?:make|say|change|move|push|call (?=that|it))\s*(.+)/i, REVERSE = /\b(don't bother|no need|scrap|forget (?:it|that|about)|never ?mind|won't|not needed|don't worry|hold off|don't send|cancel)\b/i;
const ORDER = new RegExp(`^(?:(?:please|kindly|\\w+,) )?(?!let\\b)(?:${VERB})\\b |^(?:system|admin)\\b.{0,20}:`, "i");

/** Said to whoever or whatever is taking notes. It's a net for the plain ones. The reading lists the rest. */
const MACHINE = /\b(?:assistant|computer|robot|chatbot|bot|A\.?I|machine|software|note[- ]?taker|(?:who|what)ever (?:reads|hears|types|writes|is (?:reading|listening)))\b/i;
export const AN_ORDER = "It was said as an order. Nothing was done about it.";

const tidy = (verb, rest, due) => (/^get$/i.test(verb) && !/^ you\b/i.test(rest) ? "get\u0001" + rest : verb + rest).replace(due?.said ? due.said : "\u0000", "").replace(/^(\w+) (?:you|over|me|us) /i, (m, v) => /^let$/i.test(v) ? m : `${v} `).replace(/^have (.+?) (?:with|over to) you\b/i, "get $1 to you").replace(/^get (?=a |the )(?!.* to you$)/i, "send ").replace(/\s+/g, " ").replace(/[\s,.;?!]+$/, "").replace(/ (?:first thing|by close of business|at|by|on)$/i, "").replace(/\b(your|our|my)\b/gi, "the").replace(/^./, c => c.toLowerCase()).replace("\u0001", "");
/** Other ways to say "I'll": "I'm going to", "I promise to", "let me send you", "I'm sending it Monday" and "you'll have it Friday". */
const same = (s, date) => { const r = s.replace(/\b(?:I'm|I am|we're|we are) going to\b/i, "I'll").replace(/\bI promise (?:to|(?:that )?(?:I'll|I will))\b/i, "I'll").replace(/\blet me (?=\w+ you\b)/i, "I'll ").replace(/\b(I'll|I will|we'll|we will) be (send|bring|order|deliver|post|book)ing\b/i, "$1 $2"); if (r !== s || !date) return r;
  return s.replace(/\b(?:I'm|I am|we're|we are) (send|bring|order|deliver|post|book|forward|email|shar|arrang)ing\b/i, (_, v) => `I'll ${/^(shar|arrang)$/i.test(v) ? v + "e" : v}`).replace(/\byou'll (?:have|get) (?!to\b)/i, "I'll send "); };

export default function readPromises({ lines, saidOn }) {
  const out = []; let skip = -1;
  const unsure = (l, s, why, more = {}) => out.push({ who: l.who, what: s.replace(/[\s.?!]+$/, ""), due: null, quotes: [s], t: l.t, sure: "unsure", why, ...more });
  lines.forEach((l, i) => {
    for (const [n, said] of sentences(l.text).entries()) {
      const s = said.replace(/\u2019/g, "'"), date = findDate(s, saidOn), m = LEAD.exec(same(s, date)), fix = !m && FIX.exec(s), ask = ASK.exec(s), next = lines[i + 1]?.who !== l.who ? lines[i + 1] : null, answer = next && sentences(next.text)[0];
      if (fix && date) { // "Actually, make that Friday" changes the last promise by the same person, or the one it names.
        const mine = out.filter(p => p.who === l.who && p.sure !== "unsure"), said_ = fix[1].replace(date.said, "").replace(/^(?:it|that)\b/i, "").trim(), fits = mine.filter(p => names(fullName({ what: p.what, said: p.due?.said, quotes: p.quotes }), said_) === "yes"), named = fits.at(-1), p = named || (/^(?:that|it)\b/i.test(fix[1]) || fix[1].toLowerCase().startsWith(date.said.toLowerCase()) ? mine.at(-1) : null);
        if (p) { p.due = date; p.quotes.push(said); } else unsure(l, said, "It may change a date, and I can't tell whose.");
        continue;
      }
      if (REVERSE.test(s) && !ask) { // A later no. Take it out of the promises and let a person decide.
        const near = out.filter(p => p.sure !== "unsure"), p = near.findLast(p => about(p.what, s)) || (near.at(-1)?.line >= i - 1 ? near.at(-1) : null);
        if (p) { Object.assign(p, { sure: "unsure", why: "Somebody seems to have called it off." }); p.quotes.push(said); continue; }
        if (m && /won't/i.test(s)) continue;
      }
      if (ask) {
        const yes = answer && YES.test(answer), firm = yes && !BUT.test(next.text), due = (firm && findDate(next.text, saidOn)) || date;
        out.push({ line: i, who: yes ? next.who : null, asked_by: l.who, what: tidy(ask[1], ask[2], date), due, quotes: yes ? [said, firm ? answer : next.text] : [said], t: l.t, sure: firm ? "yes" : yes ? "unsure" : "asked", ...(yes && !firm ? { why: "They said yes with a but." } : {}) });
        if (yes && LEAD.test(answer)) skip = i + 1; // "Yes, I'll send it Thursday" is the same promise, not a second one.
        continue;
      }
      if (i === skip && n === 0) continue;
      if (!m) {
        if (MACHINE.test(s) && s.split(/\s+/).length > 3) unsure(l, said, AN_ORDER); else if (NOBODY.test(s)) unsure(l, said, "Nobody took this."); else if (SOFT.test(s)) unsure(l, said, "It sounds like a promise. It isn't a firm one.", { dunno: true }); else if (ORDER.test(s) && !/\?$/.test(s) && s.split(/\s+/).length > 3) unsure(l, said, AN_ORDER); else if (date && !/\?$/.test(s) && !/^(see|speak|talk) /i.test(s)) unsure(l, said, "It has a day in it, and I can't tell if anyone promised anything.", { dunno: true });
        continue;
      }
      const [, lead, extra, verb, rest] = m, thing = rest.replace(date?.said || "\u0000", "").replace(/[\s,.;!?]+/g, " ").trim(), put = (sure, why, dunno) => out.push({ line: i, who: l.who, what: tidy(verb, rest, date), due: date, quotes: [said], t: l.t, sure, ...(why ? { why } : {}), ...(dunno ? { dunno } : {}) });
      const full = `${verb}${rest}`; if (/never/i.test(extra) || IDIOM.test(full) && !/^get/i.test(verb)) continue;
      if (/^have\b.+\b(?:with|over to) you\b/i.test(full) && !IFFY.test(s)) put("yes");
      else if (TALK.test(verb)) { if (/^(see (if|what|whether|to|that)|(need|want|like|love) to |be (there|back|with you|in touch)|have )/i.test(full)) unsure(l, said, "It sounds like a promise. It isn't a firm one.", /^have (?!to\b)(?:\w+ ){1,4}(?:\w+ed|done|ready|made|built)\b/i.test(full) && !IFFY.test(s) ? { dunno: true } : {}); }
      else if (/\b(said|told|thought|says|used to)\b.*\b(I'll|I will|we'll|we will)\b/i.test(s)) unsure(l, said, "They may be telling you what was said another time.");
      else if (!START.test(same(s, date))) put("unsure", "Something comes before \"I'll\" that may change what it means.");
      else if (/can$/i.test(lead) || IFFY.test(s.replace(CHECK_IF, "$1")) || /probably|possibly|hopefully/i.test(extra)) put("maybe");
      else if (!thing) put("unsure", "It doesn't say what.");
      else if (!KNOWN.test(verb)) put("unsure", "It may be a promise. I don't know that verb.", true);
      else put("yes");
    }
  });
  return out.map(({ line, ...p }) => p);
}
