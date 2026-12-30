// The files of one voice, and the jobs that run on them: compare, learn, brief, draft, approve, alarm.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { readCsv, toCsv } from "./csv.mjs";
import { loadVoice, readDay } from "./voice.mjs";
import { compare, learn, rulePage, broken, forSetting, wording, MOST, ladders, scores } from "./learn.mjs";
import { gate, header, noHeader, SPOKEN } from "./gate.mjs";
import { checkBank, otherRows, settingsOf } from "./bank.mjs";
import { hardIn, privateIn, everyday } from "./person.mjs";
import { card } from "./spine.mjs";

const PAIRS = ["id", "setting", "drafted_on", "sent_on", "worked", "private", "reason"], STATED = ["id", "on", "by", "setting", "kind", "text", "instead"], APPROVED = ["id", "on", "by", "mark", "until", "read", "backed"], RUNS = ["at", "job", "state", "did", "needs"];
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const mark = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const WAIT = 5; // days an approval lasts, and days to send before anybody asks why it wasn't
const QUIET = 7; // days with nothing new before it says so
const safeId = (id) => { if (!/^[\w-]+$/.test(id || "")) throw new Error(`"${id}" can't be an id. Use letters, numbers and dashes, like E-0104.`); return id; };

export function openVoice(folder, { today, sent }) {
  if (!readDay(today)) throw new Error(`"${today}" isn't a date I can read. Write it like 2027-01-04.`);
  const at = (...p) => path.join(folder, ...p), seen = new Set(), voice = loadVoice(folder, today), held = []; let hidden = 0;
  const rows = readCsv(at("history/pairs.csv"), PAIRS), pairs = [];
  for (const r of rows) {
    safeId(r.id);
    if (seen.has(r.id)) throw new Error(`${r.id} is in history/pairs.csv twice.`);
    seen.add(r.id);
    if (r.private && !/^no?$/i.test(r.private.trim())) { hidden++; continue; } // not opened at all. Anything but "no" counts
    r.setting = r.setting.trim().toLowerCase(); r.worked = r.worked.trim().toLowerCase();
    if (!r.setting) throw new Error(`${r.id} has no setting. Say email or post, because they're scored apart.`);
    if (!readDay(r.drafted_on) || (r.sent_on && !readDay(r.sent_on))) throw new Error(`${r.id} has a date I can't read. Write it like 2027-01-04.`);
    if (r.drafted_on > today) continue;
    const file = at("history/drafts", `${r.id}.md`);
    if (!fs.existsSync(file)) throw new Error(`I can't find ${file}. Keep every draft exactly as it was first written.`);
    const draft = noHeader(fs.readFileSync(file, "utf8")), out = r.sent_on && r.sent_on <= today, found = out ? sent(folder, r.id) : null, went = found === null ? null : noHeader(found);
    // Nobody has marked it, and it looks private. It isn't scored, learned from or printed until somebody says.
    const secret = r.private ? [] : privateIn(`${draft}\n${went || ""}`, voice.namesOk, { message: true });
    if (secret.length) { held.push({ id: r.id, why: secret.join(", and ").replace(/ \([^)]*\)/g, "") }); continue; }
    // A sent date with no words to go with it is unread. It isn't "not sent", and it teaches nothing.
    pairs.push({ ...r, draft, sent: went, waiting: !out && !r.reason && daysBetween(r.drafted_on, today) <= WAIT, result: out && went === null ? { grade: "unread", score: null, exact: false, edits: [], wrote: [], back: [] } : compare(draft, went) });
  }
  const stated = readCsv(at("history/stated.csv"), STATED);
  for (const s of stated) {
    if (!s.id || !readDay(s.on) || !s.by || !s.setting || !s.text) throw new Error(`In history/stated.csv, ${s.id || "a row"} needs an id, a date, a name, a setting and the words.`);
    if (stated.some((x) => x !== s && x.id === s.id)) throw new Error(`${s.id} is in history/stated.csv twice.`);
    s.setting = s.setting.trim().toLowerCase();
    if (!isApprover({ voice }, s.by)) throw new Error(`In history/stated.csv, ${s.id} is from ${s.by}. Only ${voice.approvers.join(" or ") || "a person named in settings.json"} can make a rule.`);
    if (!["cut", "add", "note", "fact", "yes cut", "yes add", "yes swap"].includes(s.kind)) throw new Error(`In history/stated.csv, ${s.id} has the kind "${s.kind}". Use cut, add or note. Or "yes cut", "yes add" or "yes swap", to agree to a rule it asked about, or fact, for a change that was never about style.`);
  }
  pairs.sort((a, b) => (a.drafted_on < b.drafted_on ? -1 : a.drafted_on > b.drafted_on ? 1 : 0));
  return { folder, at, today, pairs, stated, hidden, held, name: voice.owner || "you", voice };
}

/** Reads every pair again and writes the page. The page is made from the history, so it can always be made again. */
export function update(b) {
  const learned = learn(b.pairs, b.stated, b.today), page = rulePage(b.name === "you" ? "this business" : b.name, learned), before = b.voice.learned;
  fs.writeFileSync(b.at("rules.json"), `${JSON.stringify({ stamp: page.stamp, made: b.today, rules: page.rules }, null, 1)}\n`);
  fs.writeFileSync(b.at("rule-page.md"), page.text);
  b.voice = loadVoice(b.folder, b.today);
  const had = new Set((before?.rules || []).map((r) => `${r.setting}|${r.key}`));
  return { ...learned, page, before, fresh: page.rules.filter((r) => !had.has(`${r.setting}|${r.key}`)) };
}

const PICKED = ["id", "before", "after", "by", "on"];
/** Real edits the owner picked for the page. Both halves have to be in that pair, word for word. */
function picked(b, setting) {
  const f = b.at("history/examples.csv"); if (!fs.existsSync(f)) return [];
  const flat = (t) => t.replace(/\s+/g, " ");
  return readCsv(f, PICKED).filter((r) => { const p = b.pairs.find((x) => x.id === r.id && x.setting === setting); return p?.sent && r.before && r.after && flat(p.draft).includes(flat(r.before)) && flat(p.sent).includes(flat(r.after)) && isApprover(b, r.by) && readDay(r.on) && r.on <= b.today && !privateIn(`${r.before}\n${r.after}`, b.voice.namesOk).length; }).slice(0, 5);
}
/** If the history has changed since the page was made, make the page again first. A pair marked private takes its rule with it. */
function current(b) {
  if (!b.voice.learned) throw new Error("There's no rule page yet. Run: node run.mjs learn");
  if (rulePage("", learn(b.pairs, b.stated, b.today)).stamp !== b.voice.learned.stamp) update(b);
}
/** Everything a drafter has to read, in one piece: a person, a chat window or a script.
 *  It's built from checked parts and never copied from a page, so a note or an extra table can't ride along. */
export function brief(b, setting) {
  setting = setting.toLowerCase(); current(b);
  const yes = settingsOf(b.folder).voice_yes_on; if (!b.voice.owner || !readDay(yes || "")) throw new Error(`Nobody has written down that ${b.name === "you" ? "the owner of this voice" : b.name} said yes to being copied. Ask, then put the name and the date in settings.json, next to name and voice_yes_on.`);
  const live = forSetting(b.voice.learned.rules, setting), here = live.filter((r) => r.setting === setting).slice(0, MOST), all = live.filter((r) => r.setting === "all").slice(0, MOST - here.length), list = (rs) => rs.map((r) => `- ${wording(r)}`).join("\n");
  const claims = b.voice.claims.filter((c) => !c.until || c.until >= b.today), rows = otherRows(b.folder, b.voice.usable, b.today).filter((r) => r.ok), pairs = picked(b, setting);
  return [`# Read this before you write one ${setting}`, `Page version: ${b.voice.learned.stamp}`, `This is ${b.voice.owner}'s voice. ${b.voice.owner} said yes to that on ${yes}.`, "If two parts disagree, the claims list wins, then the rules, then the voice bank.",
    here.length && `## In ${/s$/.test(setting) ? setting : `${setting}s`}\n\n${list(here)}`, all.length && `## Everywhere\n\n${list(all)}`, !live.length && "(No rules for this setting yet.)",
    pairs.length && `## Before and after\n\nReal edits. Copy the change and never the facts.\n\n${pairs.map((p) => `- Draft: "${p.before}" Sent: "${p.after}" (${p.id})`).join("\n")}`,
    `## Claims we can make\n\n${claims.map((c) => `- ${c.id}: ${c.text}${c.until ? ` (until ${c.until})` : ""}`).join("\n") || "(None yet.)"}`, b.voice.never.length && `## Claims we never make\n\n${b.voice.never.map((n) => `- ${n.phrase}. Say instead: ${n.instead || "nothing"}`).join("\n")}`,
    b.voice.banned.length && `## Words we don't use\n\n${b.voice.banned.map((n) => `- ${n.phrase}. Instead: ${n.instead || "cut it"}`).join("\n")}`,
    `## Real lines\n\n${b.voice.lines.map((l, i) => (b.voice.usable.includes(l) ? `${i + 1}. ${l}` : "")).filter(Boolean).join("\n") || "(None cleared yet.)"}`, rows.length && `## Notes the owner cleared\n\n${rows.map((r) => `- ${r.line.replace(/ \| /g, ": ")}`).join("\n")}`].filter(Boolean).join("\n\n") + "\n";
}

export async function write(b, request, drafter, { page = true } = {}) {
  safeId(request.id);
  const first = b.at("history/drafts", `${request.id}.md`);
  if (fs.existsSync(first) && (!fs.existsSync(b.at("drafts", `${request.id}.md`)) || readCsv(b.at("history/pairs.csv"), PAIRS).some((r) => r.id === request.id))) throw new Error(`${request.id} is already in your history. Give the new draft a new id.`);
  if (page && !b.voice.learned) throw new Error("There's no rule page yet. Run: node run.mjs learn");
  if (page) current(b);
  // Nothing is drafted until it's an everyday question, or the owner has spoken. If the drafter goes first, it picks what to feel.
  const kind = settled(b, request, [request.asked, ...(request.facts || [])].join("\n"));
  const rules = page ? b.voice.learned?.rules || [] : [], text = await drafter({ ...request, own: ownWords(b, request.id), page: page ? brief(b, request.setting) : "", breaks: (s) => broken(s, rules, request.setting).length > 0 });
  const file = b.at("drafts", `${request.id}.md`); fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `---\nid: ${request.id}\nsetting: ${request.setting}\npage: ${page ? b.voice.learned.stamp : "none"}\nkind: ${kind}\n---\n\n${text}\n`);
  // Kept now, before anybody can touch it. Your changes are only a lesson if the first version is still here.
  fs.mkdirSync(path.dirname(first), { recursive: true }); fs.copyFileSync(file, first);
  return { file, text, problems: gate(fs.readFileSync(file, "utf8"), b.voice, b.today) };
}

/** Why a message looks hard. A setting on the reserved list always does. */
function hardKinds(b, r, text) {
  const kind = (r.kind || "").trim().toLowerCase(), setting = (r.setting || "").trim().toLowerCase();
  return [...new Set([...(kind && !["routine", "nobody has said", "not sure", SPOKEN].includes(kind) ? [kind] : []), ...(b.voice.reserved.includes(setting) ? [setting] : []), ...hardIn(text)])];
}
/** Is it all right to go on? Only if what came in looks like an everyday message, or the owner has answered. "kind: routine" in a file isn't an answer. */
function settled(b, r, text) {
  const hard = hardKinds(b, r, text), said = ownWords(b, r.id), plain = /^routine[.!]?$/i.test(said);
  if (said && !(plain && hard.length)) return hard.length ? hard.join(" and ") : plain ? "routine" : SPOKEN;
  // Two nets. The owner's AI reads the message and writes one word, and the code looks at its shape. Either one can hold it.
  const word = (requestsOf(b).find((x) => x.id === r.id)?.kind || r.kind || "").trim().toLowerCase();
  if (!hard.length && word !== "not sure" && everyday(r.asked, b.voice, word === "routine")) return "routine";
  throw new Error(`Not yet. ${hard.length ? `This looks like ${hard.join(" and ")}.` : `I can't tell what ${r.id} is about, and it could be bad news.`}${r.asked ? ` They wrote: "${r.asked}"` : ""}\nAsk ${b.name}: "What do you want to say first?" ${hard.length ? "" : `If it's an everyday message, the answer can be one word: Routine. `}Save the answer, word for word, in ${b.at("history/own", `${r.id}.md`)}. Start that file with these lines:\n---\nby: ${b.name}\ndate: ${b.today}\n---`);
}
/** What the owner said, before anything was drafted: what to say, or that it's routine. */
function ownWords(b, id) {
  const f = b.at("history/own", `${id}.md`); if (!fs.existsSync(f)) return "";
  const raw = fs.readFileSync(f, "utf8"), h = header(raw), words = noHeader(raw).trim();
  return isApprover(b, h.by) && readDay(h.date) && h.date <= b.today && (words.split(/\s+/).length >= 3 || /^routine[.!]?$/i.test(words)) ? words : "";
}
const requestsOf = (b) => { const f = b.at("requests.json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : []; };
const isApprover = (b, name) => !!name && !/\b(ai|assistant|agent|bot|model|\w*gpt)\b/i.test(name) && b.voice.approvers.some((n) => n.toLowerCase() === name.trim().toLowerCase());
const approvals = (b) => (fs.existsSync(b.at("history/approved.csv")) ? readCsv(b.at("history/approved.csv"), APPROVED.slice(0, 4)) : []);
const inDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const listed = (ps) => ps.map((p) => `  - ${p.what}`).join("\n");
/** Only the lines a person has to read, one row each. */
export const toRead = (ps) => ps.filter((p) => p.level === "ask").map((p, i) => `  ${i + 1}. "${p.text}"${p.fix ? `  ${p.fix}` : ""}`).join("\n");
// What nobody has proved in these words today. If a claim ends, changes or goes, this changes too, and the yes stops counting.
const backing = (problems) => mark(problems.filter((p) => p.level === "ask").map((p) => p.text).join("\n"));

/** A person says yes to these exact words. The kit has no way to send. It can't tell who is typing, either: it checks the name against a list. */
export function approve(b, { id, name, read }) {
  const file = b.at("drafts", `${safeId(id)}.md`), list = b.at("history/approved.csv");
  if (!isApprover(b, name)) throw new Error(`Whose yes is this? Add --name and a person's name. ${b.voice.approvers.length ? `Only ${b.voice.approvers.join(" or ")} can say yes here. That list is in settings.json, and only the owner changes it.` : "Nobody can say yes yet. Put the owner's name in settings.json."}`);
  if (!fs.existsSync(file)) throw new Error(`I can't find a draft called ${id}.`);
  if (b.voice.learned) current(b); // a rule added a minute ago counts
  const text = fs.readFileSync(file, "utf8"), h = header(text), problems = gate(text, b.voice, b.today), stops = problems.filter((p) => p.level === "stop"), reads = problems.filter((p) => p.level === "ask");
  if (!h.setting || (b.voice.learned && !h.page)) throw new Error(`Not approved. ${id} doesn't say ${h.setting ? "which page it was drafted from" : "what it is"}. Start the file with these lines, then the draft:\n---\nsetting: ${h.setting || "email"}\npage: the version at the top of the brief you used\n---`);
  if (stops.length) throw new Error(`Not approved. ${id} has ${stops.length} ${stops.length === 1 ? "thing" : "things"} to fix first:\n${listed(stops)}`);
  const rows = approvals(b), old = rows.find((r) => r.id === id);
  if (old && old.mark !== mark(text)) throw new Error(`${id} was approved on ${old.on}, and the words have changed since. Give the new draft a new id.`);
  if (old && !stale(b, id)) return { again: true };
  settled(b, { ...requestsOf(b).find((x) => x.id === id), ...h, id }, noHeader(text));
  if (reads.length) {
    const code = mark(`${text}|${b.today}|${toRead(problems)}`).slice(0, 6);
    if (read !== code) throw new Error(`Not approved yet. The rest is in the claims list or a plain hello. ${name} only has to read ${reads.length === 1 ? "this line" : `these ${reads.length} lines`} and say if ${reads.length === 1 ? "it's" : "they're"} true:\n${toRead(problems)}\nWhen ${name} has said yes to every line, approve it again with --read ${code}. The code is for these words, today.`);
  }
  // It runs out, because a price or a closing day can change while a draft waits.
  fs.writeFileSync(list, toCsv([...rows.filter((r) => r.id !== id), { id, on: b.today, by: name, mark: mark(text), until: inDays(b.today, WAIT), read: reads.length, backed: backing(problems) }], APPROVED));
  // With no untouched first draft there's nothing to compare. These words may have been edited already, so they can't stand in for it.
  const kept = fs.existsSync(b.at("history/drafts", `${id}.md`));
  const pairs = readCsv(b.at("history/pairs.csv"), PAIRS);
  if (kept && !pairs.some((r) => r.id === id)) fs.writeFileSync(b.at("history/pairs.csv"), toCsv([...pairs, { id, setting: h.setting, drafted_on: b.today, sent_on: "", worked: "", private: "", reason: "" }], PAIRS));
  return { again: false, until: inDays(b.today, WAIT), kept };
}

/** Does the yes still hold? Ask this right before anybody sends. It answers with a reason, or with nothing. */
export function stale(b, id) {
  const row = approvals(b).find((r) => r.id === safeId(id)), file = b.at("drafts", `${id}.md`);
  if (!row) return `Nobody has said yes to ${id}.`;
  if (!fs.existsSync(file)) return `The draft of ${id} is gone.`;
  const text = fs.readFileSync(file, "utf8");
  if (row.mark !== mark(text)) return `The words of ${id} have changed since ${row.by} said yes.`;
  if (!isApprover(b, row.by)) return `${row.by} isn't on the list of people who can say yes.`;
  if (!row.until || row.until < b.today) return `The yes to ${id} ran out on ${row.until || row.on}. Read it again and approve it again.`;
  const problems = gate(text, b.voice, b.today), stop = problems.find((p) => p.level === "stop");
  if (stop) return `Something has changed since the yes to ${id}. ${stop.what}`;
  return row.backed !== backing(problems) ? `A claim behind ${id} has ended or changed since ${row.by} said yes. Read it again.` : "";
}

export const bank = (b) => [...checkBank(b.voice.lines, b.folder, b.today), ...otherRows(b.folder, b.voice.usable, b.today).filter((r) => !r.ok)];
export const readRuns = (b) => (fs.existsSync(b.at("history/runs.csv")) ? readCsv(b.at("history/runs.csv"), RUNS) : []);
export function logRun(b, job, state, did, needs = 0) {
  const row = { at: b.today, job, state, did, needs };
  fs.writeFileSync(b.at("history/runs.csv"), toCsv([...readRuns(b).filter((r) => !(r.at === row.at && r.job === job)), row], RUNS));
}

/** What's late, and what a person has to settle. Silence counts as a problem. */
export function asks(b, { every = 31, wait = WAIT } = {}) {
  const late = [], out = [], runs = readRuns(b).filter((r) => r.job === "learn" && r.state !== "failed" && r.at <= b.today).map((r) => r.at).sort(), last = runs.at(-1);
  const push = (list, x) => list.push(card({ recommend: "answer", expires: new Date(Date.parse(b.today) + 7 * 864e5).toISOString().slice(0, 10), ...x }));
  if (!last) push(late, { id: "late-learn", kind: "problem", title: "It has never learned anything", why: "The rule page has never been made. Run: node run.mjs learn" });
  else if (daysBetween(last, b.today) > every) push(late, { id: "late-learn", kind: "problem", title: "The rule page is out of date", why: `It was last made on ${last}, ${daysBetween(last, b.today)} days ago. It should be made every ${every} days.` });
  const newest = b.pairs.map((p) => p.sent_on).filter((d) => d && d <= b.today).sort().at(-1);
  if (b.pairs.length && (!newest || daysBetween(newest, b.today) > every)) push(late, { id: "late-sent", kind: "problem", title: "Nothing sent has come in", why: newest ? `The last one is from ${newest}. Either nobody has written anything, or the sent mail has stopped arriving.` : "No sent message has ever come in." });
  for (const p of b.pairs) {
    if (p.result.grade === "unread") push(late, { id: `unread-${p.id}`, kind: "problem", title: `${p.id} went out, and its words are missing`, why: "Put what really went out in history/sent. Until then it teaches nothing and isn't scored." });
    else if (p.result.grade === "not sent" && !p.reason && daysBetween(p.drafted_on, b.today) > wait) push(out, { id: `why-${p.id}`, kind: "decide", title: `${p.id} was never sent. Why?`, why: `Drafted ${p.drafted_on}. One word in the reason column is enough: wrong, late, not needed.` });
  }
  if (!b.pairs.length && runs[0] && daysBetween(runs[0], b.today) > QUIET) out.unshift(card({ id: "quiet", kind: "decide", title: "No drafts have been saved yet.", why: "It can't learn until you save a draft and what you sent.", recommend: "answer", expires: inDays(b.today, 7) }));
  if (newest && daysBetween(newest, b.today) > QUIET && daysBetween(newest, b.today) <= every) out.unshift(card({ id: "quiet", kind: "decide", title: `Nothing new saved for ${daysBetween(newest, b.today)} days.`, why: "If you've sent something, save the draft and what you sent. If you haven't, there's nothing to do.", recommend: "answer", expires: inDays(b.today, 7) }));
  for (const r of approvals(b)) { const p = b.pairs.find((x) => x.id === r.id), why = (p ? !p.sent_on && !p.reason : daysBetween(r.on, b.today) <= every) ? stale(b, r.id) : ""; if (why) push(late, { id: `yes-${r.id}`, kind: "problem", title: `The yes to ${r.id} no longer holds`, why: `${why} Don't send it.` }); }
  for (const r of learn(b.pairs, b.stated, b.today).ask) push(out, { id: `ask-${mark(r.setting + r.key)}`, kind: "decide", title: "Should this edit be a rule?", why: `You made it in ${r.sightings.join(" and ")}: ${wording(r)} Say yes if it's how you write. Say no if it was a fact, private, or only for those messages.` });
  for (const p of b.held) push(out, { id: `private-${p.id}`, kind: "decide", title: `Is ${p.id} private?`, why: `I set it aside because ${p.why}. Take the detail out, or say yes or no in the private column.` });
  if (b.voice.lines.length && !readDay(settingsOf(b.folder).voice_yes_on || "")) push(out, { id: "whose", kind: "decide", title: "Did the owner of this voice say yes?", why: `Ask ${b.name} if it's all right to copy how they write. Then put the date in settings.json, next to voice_yes_on.` });
  for (const c of b.voice.refused) push(out, { id: `claim-${c.id}`, kind: "decide", title: `Is claim ${c.id} about one person?`, why: "I've set it aside, because a claim goes in front of every writer. If it's about a customer, take it out. If the name is a place or a product, add it to names_ok in settings.json." });
  for (const p of b.pairs) if (p.result.score !== null && p.result.score < 15 && !p.worked) push(out, { id: `match-${p.id}`, kind: "decide", title: `Is this the right message for ${p.id}?`, why: "What you sent shares hardly any words with the draft. If it's the wrong one, swap it before it teaches anything. If it's right, write yes or no under worked." });
  for (const l of bank(b)) if (!l.ok) push(out, { id: `bank-${mark(l.line)}`, kind: "decide", title: l.file || l.page ? "May this voice bank line be shared?" : "Is this line in the voice bank real?", why: `${/^It looks private/.test(l.why) ? `${l.page ? "A note on the page" : `Line ${b.voice.lines.indexOf(l.line) + 1}`} looks private, so its words aren't shown here. Take it out, or take the detail out.` : `"${l.line}" ${l.why}`} No draft can use it yet.` });
  return { late, questions: out };
}
export { gate, scores, ladders, wording, forSetting };
