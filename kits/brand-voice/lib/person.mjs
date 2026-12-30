// What only a person can settle. The lists here are hints that say WHY a line needs a person. They aren't the safety:
// a line that can't be matched to a claim goes to a person whether or not any list knows it.
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const U = ONES.slice(1, 10).join("|"), UNDER = `(?:(?:${TENS.slice(2).join("|")})(?:[\\s-]+(?:${U}))?|${ONES.slice().reverse().join("|")})`, HUND = `(?:(?:${U})\\s+hundred(?:(?:\\s+and)?\\s+${UNDER})?|${UNDER})`;
// Only numbers people really say. "Twenty two two" isn't one, so it stays wrong.
const RUN = `(?:${HUND}\\s+thousand(?:(?:\\s+and)?\\s+${HUND})?|${HUND})\\b`;
const value = (run) => { let all = 0, now = 0; for (const w of run.toLowerCase().split(/[\s-]+/)) { if (w === "hundred") now = (now || 1) * 100; else if (w === "thousand") { all += (now || 1) * 1000; now = 0; } else if (w !== "and") now += ONES.includes(w) ? ONES.indexOf(w) : TENS.indexOf(w) * 10; } return all + now; };
/** "twenty dollars" becomes "$20". With every, a bare "six" becomes "6" too. */
export const digits = (text, every = false) => text
  .replace(new RegExp(`\\b${RUN}(?=\\s*(?:dollars?|bucks|percent|%|am\\b|pm\\b)${every ? "|\\b" : ""})`, "gi"), (m) => String(value(m)))
  .replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:dollars?|bucks)\b/gi, "$$$1");

const WEEK = "monday tuesday wednesday thursday friday saturday sunday".split(" "), DAY = `(${WEEK.join("|")})s?`;
/** The days a sentence names, with ranges filled in. */
export function daysIn(text) {
  const out = new Set(), t = text.toLowerCase();
  if (/\b(every day|daily|seven days|7 days)\b/.test(t)) WEEK.forEach((d) => out.add(d));
  if (/\bweekdays?\b/.test(t)) WEEK.slice(0, 5).forEach((d) => out.add(d));
  if (/\bweekends?\b/.test(t)) WEEK.slice(5).forEach((d) => out.add(d));
  for (const m of t.matchAll(new RegExp(`\\b${DAY}\\s*(?:to|through|until|till|-)\\s*${DAY}\\b`, "g"))) for (let i = WEEK.indexOf(m[1]); ; i = (i + 1) % 7) { out.add(WEEK[i]); if (WEEK[i] === m[2]) break; }
  for (const m of t.matchAll(new RegExp(`\\b${DAY}\\b`, "g"))) out.add(m[1]);
  return out;
}

const MONTHS = "january february march april may june july august september october november december".split(" ");
const NO = /\b(not|no|never|none|nobody|nothing|without|except|unless|only|cannot|\w+n't)\b/i;
const others = (names) => new Set([...names.flatMap((n) => n.toLowerCase().split(/\s+/)), ...WEEK, ...WEEK.map((d) => `${d}s`), ...MONTHS, "i", "i'm", "i'll", "i've", "i'd"]);
// Capitals that aren't anybody's name.
const NOT_A_NAME = new Set("christmas easter thanksgiving halloween hanukkah diwali ramadan eid new year year's day eve happy merry instagram facebook google whatsapp youtube tiktok linkedin paypal visa mastercard english french italian german spanish american british mr mrs ms dr".split(" "));
/** Capital letters that look like somebody's name. A lone first name at the start of a sentence can't be told from any other word. */
export function namesIn(text, ok = []) {
  const skip = others(ok), out = [];
  for (const s of text.replace(/[‘’]/g, "'").split(/(?<=[.!?:]["')]*)\s+|\n+/)) {
    const raw = s.trim().split(/\s+/), ws = raw.map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").replace(/'s$/, "")), loud = /\p{Lu}{2}/u, cap = (w) => /^\p{Lu}/u.test(w || "") && !loud.test(w) && !skip.has(w.toLowerCase()) && !NOT_A_NAME.has(w.toLowerCase());
    const thing = (i) => { let j = i; while (j > 0 && /^\p{Lu}/u.test(ws[j - 1])) j--; return j > 0 && /^(the|a|an|our|your|this)$/i.test(ws[j - 1]) && !/'s\W*$/.test(raw[i]); }; // "the Riverside Market" is a thing
    ws.forEach((w, i) => { if (cap(w) && !thing(i) && ((i > 0 && !/^["'(]/.test(raw[i])) || cap(ws[i + 1]))) out.push(w); });
  }
  return [...new Set(out)];
}
/** An edit that may have changed what's true. It never becomes a rule about style. */
export const factual = (text, ok = []) => /\d/.test(digits(text, true)) || daysIn(text).size > 0 || MONTHS.some((m) => new RegExp(`\\b${m}\\b`, "i").test(text)) || NO.test(text) || namesIn(`x ${text}`, ok).length > 0;

const KINDS = {
  complaint: /\b(complain\w*|complaint|refund\w*|money back|burnt|broken|damaged|disappoint\w*|unhappy|wrong order)\b/i,
  apology: /\b(sorry|apolog\w*|our (?:fault|mistake)|got it wrong|that's on us)\b/i,
  loss: /\b(died|dies|death|passed away|funeral|condolences?|griev\w*|grief|bereave\w*|your loss)\b/i,
  "health or safety": /\b(allerg\w*|nuts?|nut-free|gluten|dairy|celiac|diabet\w*|cancer|ill|illness|sick\w*|diagnos\w*|surgery|pregnan\w*|depress\w*|hospital|doctor|disease|medic\w*|health\w*|hurt|injur\w*|unsafe|safe|safety|recall(?:ed)?|reaction)\b/i,
  legal: /\b(lawyers?|attorney|legal\w*|liab\w*|lawsuit|sue|sued|court|contract)\b/i,
  "money trouble": /\b(owe|owes|owed|owing|overdue|unpaid|debts?|bankrupt\w*|behind on|late payment)\b/i,
};
export const HARD_KINDS = Object.keys(KINDS);
/** The hard kinds we can see. An empty answer means "none that we know", not "it's routine". */
export const hardIn = (text) => Object.entries(KINDS).filter(([, re]) => re.test(text.replace(/[‘’]/g, "'"))).map(([k]) => k);

/** Signs of a private detail, in plain words. An empty answer isn't proof that there's nothing private.
 *  A saved message says "Hi Tom" and that's all right on your own computer, so there a name only counts beside something about them. */
export function privateIn(text, ok = [], { message = false } = {}) {
  const out = [], names = namesIn(text, ok);
  if (/\S@\S+\.\w/.test(text) || /\b\d{3}[-. )]+\d{4}\b/.test(text) || /\d(?:[\s().-]*\d){8,}/.test(text)) out.push("it has a phone number or an email address");
  if (/\b\d+\s+(?:\w+\s+){1,2}(street|st|road|rd|avenue|ave|lane|drive)\b/i.test(text)) out.push("it has a street address");
  if (KINDS.loss.test(text) || /\b(cancer|ill|illness|sick|diagnos\w*|surgery|pregnan\w*|depress\w*|hospital|disease|diabet\w*|medication)\b/i.test(text)) out.push("it's about somebody's health or a death");
  if (KINDS["money trouble"].test(text)) out.push("it's about money somebody owes");
  if (names.length && (!message || out.length || /\b(he|she|his|her|him|hers)\b/i.test(text))) out.unshift(`it may name somebody (${names.join(", ")})`);
  return out;
}
/** A claim goes in front of every writer, so it can't be about one person. */
const ABOUT_ONE = /\b(he|she|his|her|him|hers|customer (?:named|called)|privately|between us)\b|^\p{Lu}\p{L}+ (?:gets?|pays?|paid|lost|owes?|owed|has|had|wants?|wanted|ordered|asked|said|likes?)\b|^\p{Lu}\p{L}+'s (?!open|closed)/iu;
export const aboutSomebody = (text, ok = []) => {
  const place = text.replace(/\b(deliver\w*|ship\w*|based|located|made|grown|baked|shop|store|open)((?: \p{Ll}+)? (?:to|in|from|near|across|at)) \p{Lu}\p{L}+/gu, "$1$2 there"), first = text.split(/['\s]/)[0].toLowerCase(), known = others(ok).has(first) || /^(it|that|what|there|here|everyone|everybody|we|our|the|a|every|each|delivery|parking|bread|coffee)$/.test(first);
  return namesIn(place, ok).length > 0 || privateIn(place, ok).length > 0 || (ABOUT_ONE.test(text) && !(known && !/\b(he|she|his|her|him|hers|customer (?:named|called)|privately|between us)\b/i.test(text)));
};

const SMALL = new Set(["a", "an", "the", "we", "we're", "our", "are", "is"]);
const ROUTINE = new Set("hi hello please thanks thank you yes are is do does your i we can could what what's when which how much many open opening close closing closed time times hours price prices cost costs the a an and or on at for to of in it any have sell order today tomorrow post notice menu day week".split(" "));
// The words of ordinary shop questions. A word that isn't here, in the claims list or a number is a stranger.
const SHOP = new Set(`
  i'm i'd we'd we're i we me us my our you your you're there here that this these those them they one ones some another other more most both all each per than from by with near into out up down over next last back again else either about around between before after during until till so but if also too not yet
  am was were be been being has had did done doing would will may might shall could should like love want need wanted looking after hoping get got getting buy buying book booking reserve reserved hold keep keeps save put set aside pick picking picked collect come coming call ring email text send reply add change swap make made making bake baked baking cut slice sliced freeze store ship shipping deliver delivery deliveries mail pay card cards cash accept allowed bring sit eat drink park parking find reach visit see look check checking know tell let show start finish include includes included come comes last fit serve serves feed cater teach hire run take takes taking go going work works stock stocked sold left ready available possible enough ok okay sure
  small medium large big bigger little single double whole half dozen extra spare plain seeded white brown dark light sweet savory fresh warm cold hot sliced gift birthday wedding party event office team school family friend friends sister brother neighbor anniversary present christmas easter new year's eve holiday holidays bank banks
  bread breads cake cakes roll loaf coffee tea milk sandwich sandwiches pastry pastries cookies pie pies bun buns bagels box boxes bag bags item items product products range size sizes color colors flavor flavors kind kinds type types sort list table tables class classes lesson lessons repair repairs service bike room seat seats number numbers phone address website online site shop store branch place street road town door front car station market counter wifi toilet dog dogs kids children people person name order orders ordered pre-order voucher vouchers cards card receipt catalog sample samples picture photo details info information question questions quick great good lovely nice best better popular favorite early late earlier later soon long far away inside outside upstairs open morning afternoon evening evenings night noon lunch lunchtime lunchtimes breakfast dinner weekend weekends weekday weekdays weekly month minute minutes hour yesterday tonight now usually regular first second
  january february march april may june july august september october november december wholesale  discount toast just shut charge same loaves recipe ahead longest lasts laptop stall fair use able anything only local write group groups loyalty opening order's biggest cheapest big large busy biggest menu seats starter flour dough pizza based somewhere anywhere any thing things help hours for under size`.split(/\s+/));
// A message can be drafted straight away if it's shaped like a plain question or an order, and has no word below in it.
const HELLO = /^(?:(?:hi|hello|hey|hiya|dear|good (?:morning|afternoon|evening|day)|morning|afternoon|evening)\b(?:,? (?:there|all|both|again|everyone|neighbors|friends|folks|team|\p{Lu}[\p{L}'-]*\.?)){0,3})$/iu;
const nameish = (s) => s.split(/[\s,]+/).slice(1).every((w) => /^\p{Lu}/u.test(w) || /^(there|all|both|again|everyone|neighbors|friends|folks|team|morning|afternoon|evening|day)$/i.test(w));
const greets = (s) => HELLO.test(s) && nameish(s);
const ORDER = /^(?:(?:please|and|also),? )*(?:my order is under [\p{L}' -]+$|(?:i'd|we'd|i would|we would) (?:like|love)|(?:i'm|we're|i am|we are) (?:looking for|after|hoping to)|(?:i|we) (?:want|need|wanted) (?:to (?:order|book|buy|pick up|collect)|a|an|some|\w+ (?:loaf|loaves|box|boxes|rolls)))\b/iu, THANKS = /^(?:many thanks|thanks|thank you|cheers)\b/i;
const QUESTION = /^(?:(?:please|and|also|so|ok|quick question),? )*(?:is|are|do|does|can|could|may|will|would|have|has|what|what's|when|when's|where|where's|which|how|how's|any|got|shall|just checking|just wondering)\b.*\?$/i;
const WORRY = new RegExp(`\\b(?:${"anybody|anyone|somebody|someone|who|who's|whose|why|ever|even|really|actually|still|just|longer|anymore|any more|instead|true|real|meant|supposed|happen\\w*|wrong|fault|problem|issue|matter|worr\\w*|help me|cancel\\w*|stop\\w*|talk|speak|call me|manager|boss|refund\\w*|charged|overcharg\\w*|twice|paid|afford|money|invoice|bill|bank (?!hol)|loan|whoever|looked at|(?:cost|tell|told|help|done to) (?:me|us)|for one now|arms?|legs?|hands?|face|eyes?|mouth|throat|tooth|teeth|lips?|skin|stomach|waiting|waited|wait|wake|memorial|memory|remember\\w*|hospice|grave|lost|lose|losing|missing|gone|chew|swallow|breath\\w*|swell\\w*|rash|itch\\w*|burn\\w*|he|him|his|she|her|hers|widow\\w*|rats?|mouse|mice|bugs?|insects?|hair|glass|metal|plastic|mold\\w*|mould\\w*|green|raw|undercooked|stale|smell\\w*|tasted|hit|fell|fall|slip\\w*|trip\\w*|police|report\\w*|inspector\\w*|review|solicitor|fire[ds]?|laid|shutting|shut down|closing down|for good|staff|people you|acceptable|complain\\w*|insurance|goodbye|explanation|a word|survive|insur\\w*|first aid\\w*|treat|sleep|fe(?:el|lt)|owner's?|too much to|needle|asked|accident\\w*|ate|hearing|operation|estate|ambulance|behind|alone|only one|one of us|sending|writing|unsubscribe|delete|remove|data|answer|respond|reading|responsible|put up|sober|drunk|rehab|divorc\\w*|separat\\w*|apolog\\w*|explain|promised|told|said|lied|lie|lying|trust|ashamed|disgust\\w*|awful|terrible|bad|worse|worst|last time"})\\b|\\bpay\\b(?! (?:by|with|on|in (?:cash|store|person|advance)))|\\b(?:take|get) .* off\\b|\\b(?:off|from) (?:your|the) list\\b|\\bhow (?:dare|come|could)\\b|\\b(?:bring|send|give|take) .* back\\b|\\bput .* right\\b|\\b(?:less|more time)\\b|\\bdo you think\\b|\\bhave you (?:read|seen|got my)\\b`, "i");
const FAMILY = /\b(mother|father|mum|mom|dad|son|daughter|baby|wife|husband|partner|child|kid|boy|girl)s?\b/i, PARTY = /\b(birthday|party|wedding|gift|present|anniversary)\b/i;
/** Is this an everyday message? It has the shape of one and no worrying word,. Every word has to be a familiar one, too.
 *  Once the owner's own AI has read it and called it routine, each sentence may have one strange word, like a town. Anything else, and a person decides. */
export function everyday(text, voice, vouched = false) {
  const t = (text || "").replace(/[‘’]/g, "'").trim(), low = t.toLowerCase(), ws = low.match(/[^\s.,?!]+/g) || [];
  if (!ws.length || hardIn(t).length || NO.test(t.replace(/\bonly\b/gi, "")) || WORRY.test(t.replace(/\bjust (?:checking|wondering)\b/gi, "")) || (FAMILY.test(t) && !PARTY.test(t)) || /^(?:when|where)\b(?! can i (?:pick|collect|come)).*\bmy\b/im.test(t)) return false;
  const known = new Set([...voice.claims.map((c) => c.text), ...voice.sells].flatMap((t2) => t2.toLowerCase().match(/[\p{L}'-]+/gu) || [])); // your claims, and what you said you sell
  if (ws.length < 5 && !/\b(i|you|we)\b/.test(low) && !HELLO.test(t) && ws.every((w) => ROUTINE.has(w) || known.has(w) || WEEK.includes(w.replace(/'?s$/, "")))) return true; // "Tuesday's post"
  const odd = (part) => (part.replace(/[‘’]/g, "'").toLowerCase().match(/[^\s.,?!:;()"-][^\s.,?!:;()"]*/g) || []).filter((w) => { const b = w.replace(/'s$/, ""); return ![w, b, w.replace(/s$/, "")].some((x) => ROUTINE.has(x) || SHOP.has(x) || known.has(x) || WEEK.includes(x) || ONES.includes(x) || TENS.includes(x)) && !/^[$£€]?\d[\d:.]*(?:am|pm|st|nd|rd|th)?$/.test(w); }).length;
  let asks = 0;
  return t.split(/(?<=[.?!])\s+|\n+/).filter(Boolean).every((raw) => {
    const cut = /^((?:hi|hello|hey|dear|good \w+)\b[^,.?!]{0,30}),\s+(.+)$/i.exec(raw), s0 = cut && greets(cut[1]) ? cut[2].replace(/^i was wondering if /i, "could ") : raw, s = s0.replace(/^just (?:checking|wondering)(?: if)?,? /i, "is "), bare = s.replace(/[.,!?]+$/, "");
    if (greets(bare)) return true;
    if (odd(s) > (vouched ? 1 : 0)) return false;
    if ((THANKS.test(bare) && ws.length < 40) || greets(bare.replace(/^.*, /, "Hi "))  && THANKS.test(bare)) return true;
    if ((QUESTION.test(s) || ORDER.test(bare)) && s.split(/\s+/).length <= 25) { asks++; return true; }
    return false;
  }) && asks > 0;
}

/** The words that carry the fact, in order. "We're open until 3pm" and "Open to 3pm" come out the same.
 *  Only the mark at the end is dropped. Any other sign, a comma too, makes it a different sentence: "No, dogs allowed" isn't "No dogs allowed". */
const core = (s) => digits(s.replace(/[‘’]/g, "'").trim().replace(/[.!]$/, ""), true).toLowerCase().replace(/\.00\b/g, "").split(/\s+/).filter((w) => w && !SMALL.has(w)).map((w) => (/^(until|till)$/.test(w) ? "to" : w)).join(" ");

// Lines that say nothing anybody could check. Each has to open like a hello, a question or an offer. One word that could carry a fact, a number, a day or a "not" puts it back on the list to read.
const BYE = /^(?:(?:with )?(?:best|kind|kindest|warm|warmest|very best|many|all the|all my)(?: (?:best|kind|warm|very))? ?(?:wishes|regards|thanks)?|regards|thanks(?: again)?|cheers|love|(?:warmest|very best|best) wishes|yours(?: (?:truly|sincerely|faithfully))?|sincerely|warmly|take care|(?:talk|speak) soon|bye(?: for now)?|goodbye|see you(?: soon| then| there| next time)?)$/i;
const SET = /^(?:(?:it's )?not a problem(?: at all)?|i'll (?:check|find out|ask) and (?:get back to you|let you know)|we (?:always )?love (?:seeing|having|hearing from) you|(?:never mind, )?that's sorted|(?:reply and |then )?i'll (?:let you know|be in touch|get back to you)|i can't wait(?: to (?:see|hear|meet|read|try) (?:it|you|them|more))?|sorry about that|how (?:lovely|kind|nice|exciting|sweet)|no (?:problem|trouble|rush|worries|hurry)(?: at all)?|you're (?:very |most |always )?welcome(?: any ?time)?|my pleasure|not at all|never mind|of course|sure|absolutely|perfect|great|lovely|wonderful|brilliant|congratulations|good luck|well done|(?:always )?(?:happy|glad) to help|i'm not sure(?: yet)?|(?:any )?(?:more |other )?questions|what an? (?:\w+ )?\w+(?: to (?:read|hear|see|say))?|(?:it|that) (?:made|makes) (?:my|our) (?:day|morning|week)|(?:it|that) means a lot(?: to (?:me|us))?|(?:(?:it|that)(?:'s| was| is| sounds) )?(?:so |very |really )?(?:kind|lovely|good|great|nice|perfect)(?: of you| to (?:hear|meet|see|hear from) you(?: (?:both|all|again))?| to hear)?|i'd love to)$/i;
const DO = /^(?:(?:please|just|do|so|then|and|or|but) )*(?:let (?:me|us) know|tell|send|bring|add|try|check|read|think|pass|wait|share|show|join|stay|keep|make|look|find|remind|introduce|leave|reply|ask|say (?:hi|hello|thanks)|call|ring|write|email|drop|come|pop|stop by|take|have an?|enjoy|see you|get in touch|give (?:me|us)|if|when you|whenever|once|pick|choose|any (?:other |more )?questions|i(?:'m| am) (?:so |very |really )?(?:glad|happy|pleased|looking forward)|(?:i )?hope|i look forward|i (?:just |only just )?(?:saw|got|read) your|i think|i'd|sorry i missed (?:you|your)|so (?:glad|happy|pleased|sorry|good|nice)|(?:glad|happy|pleased|looking forward|hoping|wishing)|(?:that|this|it|which)?(?: (?:all|really))? ?(?:sounds|looks|seems)|(?:that|this) (?:is|was) (?:so |such |very |really )?an? ?(?:very |really )?(?:great|good|lovely|kind|nice|clever|sweet|wonderful))\b/i;
const KINDLY = /\b(?:safe|healthy) (?:trip|journey|flight|travels|drive|new year)\b|\bsorry i missed (?:you|your (?:call|note|message|email))\b/gi;
const LOADED = /\b(free|vegan|vegetarian|kosher|halal|organic|fresh|home-?made|hand-?made|award\w*|discount\w*|sale|deals?|offers?|half|price\w*|cost\w*|cheap\w*|refund\w*|money|pay\w*|paid|deliver\w*|ship\w*|guarantee\w*|promise\w*|always|every|everything|everybody|will|new|open\w*|clos\w*|shut|today|tomorrow|tonight|now|parking|back|extra|bonus|win|won|full|sold|local|noon|midnight|o'clock|post(?:ed|ing|age)?|gate|front|side|door|park|dogs?|yes|proven|staff|fixed|ready|branch\w*|shops|without|contains?|arrived|replacement|driver|because|since|although|know (?:that|we|it|about)|(?<!let )you know|heard|hear (?!from)|it's done|a week|left|right after|bridge|corner|road|street|butter|notice\w*|reali[sz]e\w*|aware|believe|rememb\w*|told|we're|we've|we'll|i'll|i've|our)\b|\bi can (?!help|get back|see|imagine)|\bwe (?!can (?:help|talk|chat|find|sort|meet|work)|could|should)/i;
// What's sold here, and where it is. A sentence about one of these says something about the shop.
const GOODS = /\b(?:this|that) (?:one|comes?|keeps?|has|costs?|lasts?)\b|\b(?:good|great|perfect|fine|ideal) for (?!(?:you|me|us)\b)|\b(last|batch|loaf|loaves|bread|rolls?|cakes?|box(?:es)?|table|shelf|till|counter|oven|stock|menu|class(?:es)?|cards?|order|tax|week and|someone|supplier|customers?)\b/i;
const STATES = /^(?:(?:the|a|an|our|we|we're|it|it's|its|they|they're|their|there|there's|these|those|he|she|some|most|all|each|yes|no)\b|(?!(?:that|this|what|which|how|who|you|i|and|so|if|when|please|just)\b)[\p{L}'-]+(?: [\p{L}'-]+)? (?:is|are|was|were|has|have|comes?|runs?|goes|stays?|keeps?|lasts?|costs?|needs?|takes?|does|can|includes?|starts?|ends?|sells?)\b)/iu, DID = /\bi (?:have|had|saved?|put|sent|keep|kept|held|made|make|booked|added|checked|passed|found|asked|do|did|bake|use|sell|offer|need to)\b|\byou (?:can|have|get|may|must|should|will|owe)\b|\b(?:and|so) (?:it|that|they)(?:'s| is| are| will)?\b/i;
const counts = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|hundred|thousand|double|twice)\b/i;
/** Hello, thank you, a question back, an offer to help. They carry no fact, so there's nothing to prove. */
export function idle(text, part = false, voice = null) {
  const s = text.replace(/[‘’]/g, "'").trim(), t = s.replace(/^((?:any )?(?:more |other )?questions)\?$/i, "$1").replace(/[.!,]$/, "").replace(/\bfeel free\b/i, "please").replace(/^(are|when are|would) you( be)? free\b/i, "$1 you");
  if (greets(t) || BYE.test(t) || SET.test(t)) return true;
  const trap = LOADED.test(t.replace(/^(how|what|when|which|shall|can|could|may)\b(.*?)\bwe\b/i, "$1$2").replace(/\b(let (me|us) know|get back|call back|ring you back|call you back)\b/gi, "")) || /\d/.test(t) || counts.test(t) || hardIn(t.replace(KINDLY, "")).length || NO.test(t) || /[^\p{L}\s',?-]/u.test(t) || MONTHS.some((m) => m !== "may" && new RegExp(`\\b${m}\\b`, "i").test(t)) || daysIn(t.replace(/^(have|enjoy|hope)\b(.*)weekend/i, "$1$2")).size > 0;
  if (trap || t.split(/\s+/).length > 18) return false;
  if (/^(?:many thanks|thanks|thank you|cheers)(?:,? (?:so much|very much|again|a lot|both|all|everyone|\p{Lu}[\p{L}'-]+))*(?: (?:for|in advance)\b(?!.*,).*)?$/u.test(t.replace(/^[A-Z]/, (c) => c.toLowerCase()))) return true;
  const sells = voice && [...voice.sells, ...voice.claims.flatMap((c) => c.about)].some((w) => voice.pattern(w).test(t)), chat = !t.endsWith("?") && t.split(/\s+/).length <= 9 && !STATES.test(t) && /\b(?:i|i'm|i'd|me|my|you|you'd|you're|your|yours|us)\b|^(?:that|that's|this|what|good|nice|lovely|great|fine|glad|say|sorry|well|oh|ah|till|until|long time|speaking of)\b/i.test(t) && !GOODS.test(t) && !DID.test(t) && !sells;
  if (((!part && chat) || DO.test(t)) && !t.endsWith("?")) return !/(?<!\b(?:if|how|what|when|once|where|whether|that|made|hope) )\b(?:it|they|this) (?:comes?|has|have|is|are|was|were|keeps?|costs?|contains?|lasts?|needs?|takes?|goes|serves?|suits?)\b/i.test(t) && !/, (?:and |but |as |so )?(?:the|it|it's|this|they|there|that's)\b/i.test(t);
  return !part && t.endsWith("?") && /^(?:(?:and|so) )?(?:would|could|can|do|did|are|is|shall|should|what|what's|which|when|when's|where|how|how's|who|want|anything|something|shall|need|any|does|have|mind|were|was)\b/i.test(t) && !/\b(?<!(?:can|could|shall|should|may) )we\b/i.test(t) && !/, (?:and |but |as |or )?(?:the|it|this|they|i|there|a)\b/i.test(t);
}
// "Does Tuesday suit you?" is fine if you're open on Tuesday.
const suits = (t, live) => /^(?:does|would|is|how about|what about|could you do|shall we say)\b[a-z ,]*\b(?:suit|work|good|better|ok|okay|about|do|say)\b.*\?$/i.test(t) && daysIn(t).size > 0 && opening(`open ${[...daysIn(t)].join(" and ")}`, live) && idle(t.replace(new RegExp(DAY, "gi"), "that"));
// "Closed on Monday" and "open Saturdays" follow from one set of opening days.
function opening(text, live) {
  const m = /^(?:we're |we are )?(open|closed|shut)(?: on)? ([a-z, ]+)$/i.exec(text.trim().replace(/[.!]$/, "")), hours = live.filter((c) => /^(?:we're |we are )?open\b/i.test(c.text) && daysIn(c.text).size), days = m ? daysIn(m[2]) : new Set();
  if (!days.size || hours.length !== 1 || NO.test(hours[0].text) || !m[2].toLowerCase().split(/[ ,]+/).every((w) => /^(and|to|through)$/.test(w) || WEEK.includes(w.replace(/s$/, "")))) return false;
  return [...days].every((d) => daysIn(hours[0].text).has(d) === /open/i.test(m[1]));
}

/** Every sentence that the claims list doesn't say word for word. Nobody has checked these, so a person reads each one. */
export function unproved(list, voice, today) {
  const live = voice.claims.filter((c) => !c.until || c.until >= today), proved = new Set(live.map((c) => core(c.text))), owner = core(voice.owner || "");
  // Whole, or cut at a comma or an "and" into pieces that each stand up. "Yes," may lead. "No," may not: it turns the rest round.
  const stands = (s, part) => { const t = s.trim(), c = core(t); return !!c && (proved.has(c) || c === owner || opening(t, live) || idle(t, part, voice) || suits(t, live)); };
  const holds = (s, part = false) => stands(s, part) || [...s.matchAll(/,? and |, /g)].some((m) => { const left = s.slice(0, m.index), rest = s.slice(m.index + m[0].length); return (/^yes$/i.test(left) || stands(left, true)) && (stands(rest, true) || holds(rest, true)); });
  return list.filter(({ text }) => { const c = core(text); return !/^[-*_=\s]*$/.test(text) && (!c || !holds(text)); }).map(({ text, line }) => {
    const about = live.filter((c) => c.about.some((w) => voice.pattern(w).test(text))).map((c) => `${c.id}, "${c.text}"`), hard = hardIn(text), names = namesIn(text, voice.namesOk), old = core(text) && voice.lines.some((l) => core(l).includes(core(text)));
    const why = [hard.length && `It touches ${hard.join(" and ")}.`, names.length && `It may name somebody (${names.join(", ")}).`, old && "It's in the voice bank, so it was true once. Is it still?", about.length && `Set it beside ${about.join(" and ")}.`].filter(Boolean).join(" ");
    return { level: "ask", line, text, hard, what: `I can't prove this: "${text}"`, fix: why };
  });
}
