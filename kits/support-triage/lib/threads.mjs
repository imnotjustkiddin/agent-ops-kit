// Where each conversation stands. The state is worked out from what happened, every time. It is never stored,
// so it can't be wrong because somebody forgot to change it.
export const at = (s) => {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(s || ""), t = m ? Date.parse(`${m[1]}T${m[2]}:00Z`) : NaN;
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== m[1]) throw new Error(`"${s}" isn't a time I can read. Write it like 2026-12-10 09:30.`);
  return t;
};
export const show = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
/** A long message on one line, cut after a whole word, with an ellipsis so nobody takes it for all of it. */
export const clip = (text, most = 400) => { const s = String(text ?? "").replace(/\s+/g, " ").trim(); return s.length <= most ? s : `${s.slice(0, most + 1).replace(/\s+\S*$/, "").slice(0, most).replace(/[\s,;:.]+$/, "")}...`; };
const HOUR = 3600000, DAY = 24 * HOUR;

const THANKS = /\b(thank|thanks|cheers|appreciated|worked|works|sorted|solved|perfect|brilliant|lovely|spotless|fixed|ta|did the (?:trick|job))\b/i, NOT_DONE = /\?|\b(but|still|again|didn't|doesn't|isn't|not|however|instead|please|need|want|could|can|nothing|only|until|for (?:a|one|two) (?:\w+ )?(?:day|hour|minute|week|while|bit)s?|at first)\b/i;
// Only friendly words and words for "it's fixed". One word that isn't here, such as a lid, a crust or a smell, and a person reads it.
const NICE = new Set(("thank thanks you you're you've thankyou cheers ta so very really a an lot many much for the your my this that that's it its it's is was works worked working now all sorted perfect perfectly great good lovely brilliant wonderful excellent amazing super awesome kind help helped helpful helping quick quickly fast speedy reply answer advice hi hello dear and best wishes regards bye have nice day evening weekend appreciate appreciated i we im i'm happy done fixed clean as new be "
  + "did do does the trick treat got get getting back to me us know both everyone everybody team star stars legend been come came up like problem problems solved spotless sparkling nicely finally always explaining sorting of patience yes yep yeah were right job looks looking brand brill nice million support glad pleased too just what needed").split(" "));
/** "That worked, thanks" ends a conversation. "Thanks, but it's still leaking" doesn't, and nor does "Thanks, that helps no one". Every word has to be a friendly one. */
export const isThanks = (body, name = "", ours = "") => THANKS.test(body) && !NOT_DONE.test(body.replace(/[’]/g, "'").replace(/\bthanks? (you )?again\b/gi, "thanks")) && (body.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) || []).every((w) => NICE.has(w) || `${name} ${ours}`.toLowerCase().split(/\s+/).includes(w));
/** It sounds like thanks and asks for nothing, and it has a word the list doesn't know. A person reads it, and nobody says the answer failed. */
export const maybeThanks = (body) => THANKS.test(body) && !NOT_DONE.test(body.replace(/[’]/g, "'")) && (body.match(/[\p{L}\p{N}'’]+/gu) || []).length <= 12;

/**
 * Events: {at, dir:"in", message, thanks, maybe, care} from the customer, {at, dir:"out", does:"ack"|"ask"|"answer", covers, sure, done} from us.
 * Every message they send is owed something until a reply covers it. covers is the messages a reply was for. With none named, it's all of them so far.
 * sure: false means a person wrote it and code can't tell if it was an answer. Then the message stays, as "replied, is this one done?"
 * care: safety, legal, money and the like. No reply takes those off the list, only a person who says it's dealt with.
 */
export function stateOf(thread, now, { quietDays = 7 } = {}) {
  let state = "open", last = null, end = null, reopened = 0, how = "", left = [];
  const care = thread.events.some((e) => e.care), waiting = () => left.filter((p) => !p.replied);
  // In the order it happened, not the order it was written down. People log a reply hours after they sent it.
  for (const e of [...thread.events].sort((a, b) => at(a.at) - at(b.at))) {
    if (at(e.at) > now) break;
    if (e.dir === "in") {
      if (e.thanks && last === "answer" && !left.some((p) => p.care)) { state = "solved"; how = "They said so."; left = []; continue; }
      if (e.thanks && left.some((p) => p.care && p.by)) continue;   // good manners, and it doesn't finish anything serious
      if (last === "answer" && !e.maybe) { reopened++; how = ""; }     // we answered, and here they are again
      if (state !== "open") state = "waiting on us";
      left.push({ message: e.message, at: at(e.at), since: at(e.at), topic: e.topic, also: e.also, hold: e.hold, care: e.care }); last = null;
    } else if (e.does === "ack") { state = "waiting on us"; }  // "we've got it" isn't an answer, so the clock runs on
    else {
      const hit = left.filter((p) => !e.covers || e.covers.includes(p.message));
      if (e.sure === false) for (const p of hit) { p.by = { who: e.who, at: e.at, body: e.body }; if (!p.care) p.replied = true; if (p.due) p.since = p.due; p.due = e.promise && p.topic !== "safety" && !p.hold ? e.promise : undefined; }
      else left = left.filter((p) => !hit.includes(p));
      state = waiting().length ? "waiting on us" : "waiting on them"; end = e;
      if (!waiting().length) last = e.does;
    }
  }
  if (state === "waiting on them" && !left.length && now - at(end.at) >= quietDays * DAY) {
    if (care && !end.done) left.push({ message: null, at: at(end.at), since: at(end.at) + quietDays * DAY, replied: true, quiet: true });
    else { state = "solved"; how = last === "answer" ? `Quiet for ${quietDays} days after an answer.` : `They never answered our question.`; }
  }
  const owed = waiting().length ? Math.min(...waiting().map((p) => p.at)) : null, check = left.some((p) => p.replied);
  const worked = reopened ? false : state === "solved" && last === "answer" ? true : null;
  return { state, owed, reopened, how, worked, left, check };
}

/** "1 hour" is a clock hour. "1 business day" is the same time on the next working day. */
export function dueAt(since, within) {
  const m = /^(\d+)\s+(hour|business day)s?$/.exec(within || "");
  if (!m) throw new Error(`"${within}" in policy.json isn't a time limit I can read. Write it like "4 hours" or "1 business day".`);
  if (m[2] === "hour") return since + m[1] * HOUR;
  let t = since, left = +m[1];
  while (left) { t += DAY; if (![0, 6].includes(new Date(t).getUTCDay())) left--; }
  return t;
}
export const waited = (ms) => { const h = Math.floor(ms / HOUR); return h < 1 ? `${Math.round(ms / 60000)} minutes` : h < 48 ? `${h} hour${h === 1 ? "" : "s"}` : `${Math.floor(h / 24)} days`; };
