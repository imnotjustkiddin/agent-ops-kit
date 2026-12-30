// One run, from what arrived to what's left for a person. This is the only file that changes the state, so nothing is written twice.
import { card, result, lane, record, outcome, limitCards } from "./spine.mjs";
import { findCalls, mayRead, recordingDoubt, missing } from "./find.mjs";
import { whoSpoke, worthKeeping, byEmail, first, lookalike } from "./people.mjs";
import { sealOf as wordsSeal, form, answersDoubt, toFound, takenBack } from "./reading.mjs";
import { LEAD, AN_ORDER } from "./readers/rules.mjs";
import { intoLedger, warning, when, move, close } from "./ledger.mjs";
import { sentAlready, sentElsewhere, taskFor, draftFor, saysDraftReady } from "./look.mjs";
import { writeDraft, checkDraft, sorted, lateNote } from "./draft.mjs";
import { readReply } from "./replies.mjs";
import { same, whatChanged, learn, apply } from "./lessons.mjs";
import { groups } from "./report.mjs";
import { about, sameThing, fullName, nameOf, gist, told, fromOurSide, asSaid, plain, seal, words, fresh as newWords } from "./words.mjs";
import { day, nice, niceTime, workingDays, addDays, daysBetween, checkTime, findDate, hasDay } from "./time.mjs";

export const OWNER = "follow-through";
export const fresh = () => ({ calls: [], promises: [], work: [], drafts: [], cards: [], lessons: [], lanes: {}, heard: {}, mail_read: [], sent_read: [], quiet: [], answered: [], refused: [], runs: [] });
const cap = s => s[0].toUpperCase() + s.slice(1), short = (s, n = 10) => { const w = s.split(/\s+/); return w.length > n ? w.slice(0, n).join(" ") + "\u2026" : s; };

/** Somebody may be sitting in for the person who was invited. */
const COVER = /\b(?:cover(?:ing)?|stand(?:ing)?|fill(?:ing)?|sitt?(?:ing)?) in for\b|\bcovering for\b|\bstand-?in\b|\binstead of (?:her|him|them)\b|\bon (?:her|his|their) behalf\b|\b(?:couldn't|can't|won't|didn't) make it\b|\b(?:off|out) sick\b|\b(?:deputy|assistant)\b|\bon (?:her|his) line\b/i;

export async function run({ world, state, now, read, voice, playbooks, settings }) {
  const s = structuredClone(state), today = day(now), did = [], skipped = [], needs = [], failed = [], forms = [], by = a => a.filter(x => x.at <= now);
  const w = { ...world, inbox: by(world.inbox), sent: by(world.sent), drafts: by(world.drafts), decisions: by(world.decisions) }, who = e => byEmail(w.people, e), name = e => who(e) ? first(who(e)) : "Someone";
  const promise = id => s.promises.find(p => p.id === id), of = c => s.promises.filter(p => p.call === c);
  const open = (id, c, again = false) => { const old = s.cards.find(x => x.id === id); if (old) { if (!old.closed || again) Object.assign(old, card({ id, ...c, title: short(c.title) }), old.closed ? { opened: now, closed: null } : {}); return; } s.cards.push({ ...card({ id, ...c, title: short(c.title) }), opened: now, closed: null }); };
  const shut = (id, why) => { const c = s.cards.find(x => x.id === id && !x.closed); if (c) { c.closed = now; c.how = why; } };

  // Which guest is this for? One guest is easy. With more than one, it stays empty until you say.
  const placed = c => { const known = c.invited.map(who), guests = known.filter(p => p && p.kind !== "us"), other = guests.find(p => p.email === c.to) || guests[0], us = known.length && known.every(Boolean); return { kind: other?.kind || (us ? "team" : "unknown"), with: guests.length > 1 && !c.to ? null : other?.email || null, company: guests.length > 1 && !c.to ? [...new Set(guests.map(p => p.company))].join(" and ") : other?.company || (us ? "Us" : "Not known") }; };

  // The same promise said twice, with two days, stays one row. Neither day is thrown away: you're asked, and until you answer I watch the sooner one.
  const sayDays = p => open(`days:${p.id}`, { kind: "decide", title: `Which day? ${told(p)}`, why: `${p.side === "ours" ? "You've" : "They've"} said ${p.two.map(nice).join(" and ")} for the same thing. ${p.history.at(-1)}`, recommend: `Pick one, and ${p.side === "ours" ? `tell ${name(p.with)} if it moved` : `check it with ${name(p.with)}`}. Until then I watch the sooner day, and drafts leave this line out.`, expires: workingDays(today, 1) }, true);
  const join = (p, q) => {
    if (!q.by || q.date_is === "suggested" || (p.two || [p.by]).includes(q.by)) return;
    if (!p.by || p.date_is === "suggested" || p.state === "asked") { move(p, { by: q.by, said: q.by_said, at: q.at, quote: q.quote, unsure: q.date_is === "unsure" }); shut(`due:${p.id}`, "It has a day now"); return; }
    p.two = [...new Set([...(p.two || [p.by]), q.by])].sort(); p.history.push(`${nice(day(q.at))}: also said for ${nice(q.by)}. "${q.quote}"`);
    if (q.by < p.by) { p.by = q.by; p.by_said = q.by_said; p.date_is = q.date_is; p.warned = []; }
    const d = s.drafts.find(d => d.call === p.call && !d.sent_as); if (d) d.redo = true; sayDays(p);
  };
  const askTwo = (p, old) => { p.twin = old.id; open(`two:${p.id}`, { kind: "decide", title: `One thing or two? ${told(p)}`, why: `${p.side === "ours" ? `You told ${name(p.with)}` : `${name(p.with)} told you`} "${old.quotes[0]}" and also "${p.quotes[0]}" They may be the same thing, and I can't tell. Both are on the list.`, recommend: "Say one or two. If it's one, I'll keep one row and ask about the day if they differ.", expires: workingDays(today, 1) }); };
  const LIVE = ["open", "unsure", "maybe", "asked"], asJoin = q => ({ by: q.by, by_said: q.by_said, date_is: q.date_is, at: s.calls.find(c => c.id === q.call).start, quote: q.quotes[0] });
  // Folds an earlier promise into the row that stays.
  const fold = (p, old) => { const { two, ...q } = { ...asJoin(old), two: old.two }; for (const by of two || [q.by]) join(p, { ...q, by }); s.promises = s.promises.filter(x => x !== old); s.work = s.work.filter(x => x.promise !== old.id); const c = s.calls.find(c => c.id === old.call); if (c.promises) c.promises--; const d = s.drafts.find(d => d.call === old.call && !d.sent_as); if (d) d.redo = true; for (const k of ["due", "nofile", "days", "two"]) shut(`${k}:${old.id}`, "It's one row now"); };

  // 1. What you decided since last time.
  const askName = p => open(`name:${p.id}`, { kind: "decide", title: `Who did they mean by "${p.names[0].word}"?`, why: `"${p.quotes[0]}" It could be ${p.names[0].could_be.map(e => `${who(e).name} at ${who(e).company}`).join(" or ")}. They sound the same.`, recommend: `Check. ${s.calls.find(c => c.id === p.call).company} is the company on this call.`, expires: workingDays(today, 1) }, true);
  s.answered ||= []; s.sent_read ||= []; s.quiet ||= [];
  for (const d of w.decisions) {
    const key = `${d.at} ${d.card}`, kind = d.card.slice(0, d.card.indexOf(":")), ref = d.card.slice(d.card.indexOf(":") + 1), p0 = promise(ref);
    // A line left out of a draft, a line that may be a promise and a rule you've changed your mind about have no card of their own.
    const ownCard = s.cards.find(x => x.id === d.card && !x.closed), rule = s.lessons.find(l => l.key === ref && l.state === "rule"), c = ownCard || (kind === "share" && p0?.state === "open" ? { title: `May they see "${told(p0)}"?` } : kind === "ask" && ["unsure", "maybe", "asked"].includes(p0?.state) ? { title: `Is it a promise? ${told(p0)}` } : kind === "rule" && rule ? { title: rule.say } : null);
    if (!c || s.answered.includes(key)) continue;
    if (d.by) checkTime(`${d.by}T00:00`, `decisions.json, ${d.card}: "by"`);
    const person = w.people.find(p => p.kind === "us" && d.who && [p.name.toLowerCase(), p.email.toLowerCase()].includes(d.who.toLowerCase()));
    // A yes that lets something out, or lets a recording in, needs a name you can ask later.
    if (["share", "consent"].includes(kind) && d.answer === "yes" && !person) { needs.push(`${d.card}: a yes needs "who", the full name of the person on your side who said it`); continue; }
    if (kind === "share") {
      const p = p0, row = s.calls.find(x => x.id === p.call); if (d.answer !== "yes") { p.hidden = true; delete p.shown; } else {
        if (!row.with) { needs.push(`${d.card}: say who the follow-up goes to first`); continue; }
        if (!d.line || /[$\u00a3\u20ac]\s?\d/.test(d.line)) { needs.push(`${d.card}: a yes needs "line", the exact words they may read. Write a price in yourself, when you send it`); continue; }
        p.hidden = false; p.shown = { what: p.what, to: row.with, line: d.line.trim().replace(/[.]$/, ""), who: person.name, at: d.at, until: workingDays(day(d.at), 3) }; }
      const old = s.drafts.find(x => x.call === p.call && !x.sent_as); if (old) old.redo = true; else if (row.drafted === "no") row.drafted = null;
    }
    if (kind === "consent" && d.answer === "yes") { const row = s.calls.find(x => x.id === ref); row.agreed = { who: person.name, at: d.at, seal: row.seal }; row.state = "new"; }
    if (kind === "to") { const row = s.calls.find(x => x.id === ref); if (!row.invited.includes(d.answer) || who(d.answer)?.kind === "us") { needs.push(`${d.card}: "${d.answer}" isn't one of the guests`); continue; } row.to = d.answer; Object.assign(row, placed(row)); }
    if (kind === "reply") { const p = promise(ref); if (d.answer === "done") { close(p, { at: d.at, evidence: `You said it came, on ${nice(day(d.at))}.` }); shut(`due:${ref}`, "Done"); } else if (d.answer === "move" && d.by) move(p, { by: d.by, said: "your answer", at: d.at, quote: "You moved it." }); else if (d.answer === "drop") p.state = "declined"; else if (d.answer !== "open") { needs.push(`${d.card}: answer "done", "open", "drop", or "move" with a "by" date`); continue; } }
    if (kind === "name") { const p = promise(ref), n = p.names[0]; if (!n.could_be.includes(d.answer)) { needs.push(`${d.card}: "${d.answer}" isn't one of the choices`); continue; } if (!p.exact) p.what = p.what.replace(new RegExp(`\\b${n.word}\\b`, "i"), name(d.answer)); p.settled = { ...p.settled, [n.word]: who(d.answer).email }; p.history.push(`You said "${n.word}" is ${who(d.answer).name}.`); p.thing = p.thing?.replace(new RegExp(`\\b${n.word}\\b`, "i"), name(d.answer)); p.names = p.names.slice(1); shut(d.card, ""); if (p.names.length) askName(p); }
    if (kind === "speaker") { const [call, label] = ref.split("|"), row = s.calls.find(x => x.id === call); if (!who(d.answer)) { needs.push(`${d.card}: ${d.answer} isn't in the address book`); continue; } row.named = { ...row.named, [label]: who(d.answer).email }; if (!label.includes("@") && worthKeeping(label, w.people)) s.heard[label.toLowerCase()] = d.answer.toLowerCase(); row.added = [...new Set([...(row.added || []), who(d.answer).email])]; row.state = "new"; }
    if (kind === "ask") { const p = promise(ref); if (d.answer === "yes" && !d.by) { needs.push(`${d.card}: a yes needs a date. Add "by", such as "2027-02-09"`); continue; } if (d.answer === "yes") { p.state = "open"; p.by = d.by; p.date_is = "said"; p.by_said = "your answer"; p.thing = p.exact && !d.what ? p.thing : null; if (d.what) delete p.exact; p.what = d.what ? d.what.trim() : p.exact ? p.what : p.what.replace(/\b(to|for|with) (?:me|us)\b/gi, "$1 you"); } else if (d.answer === "done") close(p, { at: d.at, evidence: `You said it's done, on ${nice(day(d.at))}.` }); else p.state = "declined"; }
    if (kind === "rule") { const l = s.lessons.find(x => x.key === ref); l.state = d.answer === "yes" ? "rule" : "no"; l.decided = now; }
    if (kind === "two") { const p = promise(ref), old = promise(p?.twin); if (!["one", "two"].includes(d.answer)) { needs.push(`${d.card}: answer "one" or "two"`); continue; } if (d.answer === "one" && p && old) fold(old, p); }
    if (kind === "due" || kind === "nofile" || kind === "days") {
      const p = promise(ref);
      if (d.answer === "done") { close(p, { at: d.at, evidence: `You said it's done, on ${nice(day(d.at))}.` }); shut(`due:${ref}`, "Done"); shut(`nofile:${ref}`, "Done"); }
      else if (d.answer === "move" && d.by) { move(p, { by: d.by, said: "your answer", at: d.at, quote: "You moved it." }); shut(`days:${ref}`, "You picked a day"); if (kind === "days") { shut(`due:${ref}`, "You picked a day"); const old = s.drafts.find(x => x.call === p.call && !x.sent_as); if (old) old.redo = true; } }
      else if (d.answer === "drop") p.state = "declined";
      else { needs.push(`${d.card}: answer "done", "drop", or "move" with a "by" date`); continue; }
    }
    if (kind !== "name" || !promise(ref).names.length) shut(d.card, `You answered: ${d.answer}`);
    s.answered.push(key);
    did.push(`Used your answer to "${c.title}"`);
  }
  const mine = apply(s.lessons, voice, playbooks);

  const sealOf = c => seal(`${c.recording}\n${c.lines.map(l => `${l.who}: ${l.text}`).join("\n")}`), whyNot = c => c.doubt || recordingDoubt(c);
  const noYes = c => ({ kind: "problem", title: `No yes to recording: ${c.title}`, why: whyNot(c), recommend: "Ask the people on the call, or type your own notes. If anyone didn't agree, delete the recording. Next time, start with: \"I'd like to record this so I don't miss anything. Is that all right with everyone?\"", expires: workingDays(today, 1) });

  // 2. Find calls in every place, one row for each, even when nothing is owed.
  for (const call of findCalls({ ...w, now, recorders: settings.recorder_mail })) {
    let row = s.calls.find(x => x.id === call.id);
    if (row) { row.found_in = [...new Set([...row.found_in, ...call.found_in])].sort(); 
      if (row.state === "no notes") { const { lines, ...facts } = call; Object.assign(row, facts, { state: "new", note: "" }); shut(`missing:${call.event}`, "The notes turned up"); did.push(`The notes turned up for ${call.title}`); }
      if (row.state === "held" && mayRead(call)) { row.state = "new"; row.note = ""; }
      if (row.state === "to read") row.state = "new";
      if (row.state === "read" && !mayRead(call) && !(row.agreed?.seal === sealOf(call)) && row.seal !== sealOf(call)) { row.state = "held"; row.note = "Another copy turned up, and it doesn't show a clear yes. Nothing more is drafted from this call."; shut(`send:${call.id}`, "Held"); open(`consent:${call.id}`, noYes(call)); }
      if (row.state !== "new") continue; }
    else {
      const claim = w.claims.find(x => x.call === call.id && x.owner !== OWNER);
      const { lines, ...facts } = call; row = { ...facts, ...placed(call), owner: claim?.owner || OWNER, state: "new", logged: now, note: "" };
      s.calls.push(row); did.push(`Logged ${call.title}`);
      shut(`missing:${call.event}`, "The transcript turned up");
      if (claim) { row.state = "not ours"; row.note = `Looked after by ${claim.owner}. Logged here, and nothing drafted.`; continue; }
    }
    row.seal = sealOf(call);
    if (!mayRead(call) && row.agreed?.seal !== row.seal) { row.state = "held"; row.note = `Held, and not used. ${whyNot(call)}`; open(`consent:${call.id}`, noYes(call), true); continue; }
    // Your AI reads it first. Until then nobody's promises are listed, and you're told which call is waiting.
    const reading = (w.readings || []).find(r => r.seal === wordsSeal(call.lines));
    if (!reading) { row.state = "to read"; row.note = "Waiting for your AI to read it."; forms.push(form(call)); open(`read:${call.id}`, { kind: "unblock", title: `Not read yet: ${call.title}`, why: "The words are here. Your AI hasn't written down what was promised, and I don't guess.", recommend: "Ask your AI to read it.", expires: today }); continue; }
    shut(`read:${call.id}`, "It's been read");
    call.invited = [...new Set([...call.invited, ...(row.added || [])])].filter(e => who(e) || !row.added?.length); Object.assign(row, placed(call), { invited: call.invited });
    const labels = [...new Set(call.lines.map(l => l.who))], spoke = whoSpoke(labels, call.invited, w.people, s.heard, row.named);
    // If the reading hears somebody else behind a name, that's a question too.
    spoke.unknown.push(...labels.filter(l => !spoke.unknown.includes(l) && !row.named?.[l] && spoke.found[l] !== reading.people[l]));
    if (spoke.unknown.length || row.kind === "unknown") {
      row.state = "needs a name"; const label = spoke.unknown[0] || call.invited.find(e => !who(e)) || labels[0]; row.note = `Can't tell who "${label}" is.`;
      open(`speaker:${call.id}|${label}`, { kind: "decide", title: `Who is "${label}" on this call?`, why: `${call.title}, ${nice(day(call.start))}. The invitation doesn't settle it, and I won't guess.`, recommend: "Add the person to people.json if they're new, then answer with their email.", expires: workingDays(today, 1) }, true); continue;
    }
    const noPlainYes = !/^typed/i.test(call.recording) && row.agreed?.seal !== row.seal && answersDoubt({ lines: call.lines, reading, ours: labels.filter(l => who(spoke.found[l]).kind === "us") });
    if (noPlainYes) { row.state = "held"; row.note = `Held, and not used. ${noPlainYes}`; open(`consent:${call.id}`, { ...noYes(call), why: noPlainYes }, s.cards.find(c => c.id === `consent:${call.id}`)?.why !== noPlainYes); continue; }
    shut(`consent:${call.id}`, "There's a clear yes now, or typed notes");
    for (const [label, email] of Object.entries(spoke.found)) if (spoke.how[label] === "the only other person invited") { if (worthKeeping(label, w.people)) s.heard[label.toLowerCase()] = email.toLowerCase(); row.note = `The transcript calls ${who(email).name} "${label}". The invitation settled it.`; }
    row.speakers = spoke.found; row.cover = call.lines.find(l => COVER.test(l.text.replace(/\u2019/g, "'")))?.text || ""; if (call.differ) row.note = `${row.note} Two sets of notes don't match. I read the longer one, so look at the other.`.trim();
    if (call.differ) open(`differ:${call.id}`, { kind: "decide", title: `One call or two? ${call.title}`, why: `Two sets of notes start close together and don't say the same things: ${call.found_in.join(" and ")}. I used the longer one.`, recommend: "Look at the other one. If it's a second call, or it has a promise mine hasn't, tell me.", expires: workingDays(today, 1) });
    if (/^Waiting for your AI/.test(row.note)) row.note = ""; row.read_by = reading.by; const saidOn = day(call.start), got = intoLedger({ call, found: toFound({ reading, lines: call.lines, saidOn, rules: await read({ lines: call.lines, saidOn, title: call.title }) }), who: spoke, people: w.people });
    // The same thing may have been said in a mail or on another call. It becomes one row, with both days shown if they differ.
    for (const p of got.promises.filter(p => p.state === "open")) for (const old of s.promises.filter(q => q.side === p.side && q.with === p.with && q.with && q.state === "open" && q.id !== p.id)) { const k = sameThing(nameOf(p), nameOf(old)); if (k === "yes") fold(p, old); else if (k === "unsure" && !old.twin) askTwo(old, p); }
    s.promises.push(...got.promises.filter(p => !promise(p.id)).map(p => ({ ...p, since: call.start, unread: p.side === "theirs" }))); s.refused.push(...got.refused.map(r => ({ ...r, call: call.id })));
    row.state = "read"; row.promises = got.promises.filter(p => p.state !== "unsure").length;
    for (const p of got.promises) {
      if (p.names.length) askName(p);
      if (p.state === "asked") open(`ask:${p.id}`, { kind: "decide", title: `They asked. Nobody said yes: ${told(p)}`, why: `"${p.quotes[0]}"`, recommend: "Say yes with a date, or say no.", expires: workingDays(today, 1) });
    }
  }

  // Lines that may be promises. One card for each call, and every line is on the page with its words.
  for (const row of s.calls) { const xs = of(row.id).filter(p => p.state === "unsure" && !p.names.length), id = `lines:${row.id}`; if (xs.length) open(id, { kind: "decide", title: `${xs.length === 1 ? "A line" : `${xs.length} lines`} I'm not sure about: ${row.title}`, why: xs.map(p => `"${p.quotes.join('" "')}" ${p.why}`).join(" "), recommend: "Say which are promises, with a date. Skip the rest.", expires: workingDays(today, 2) }); else shut(id, "Settled"); }

  // 3. The other side's mail. A reply can close a wait, move it or ask for something new.
  // A mail can land before the call it answers has been read. So a new wait goes back over the mail that came after its call.
  const waiting = () => s.promises.filter(p => p.side === "theirs" && p.state === "open"), late = new Set(waiting().filter(p => p.unread).map(p => p.id));
  for (const m of w.inbox) {
    const again = s.mail_read.includes(m.id); if (again && !(late.size && who(m.from))) continue;
    if (!again) s.mail_read.push(m.id); const from = who(m.from); if (!from) { const real = lookalike(w.people, m.from); if (real) open(`problem:${m.id}`, { kind: "problem", title: `This isn't ${first(real)}'s address`, why: `"${m.subject}" came from ${m.from}. ${first(real)} uses ${real.email}. It changed nothing here.`, recommend: `Don't reply. Call ${first(real)} on a number you already have.`, expires: today }); skipped.push(`${m.from} isn't in the address book, so "${m.subject}" changed nothing`); continue; }
    const r = readReply(m, waiting()); if (again) { for (const k of ["delivers", "moves", "unsure"]) r[k] = r[k].filter(x => late.has(x.id)); r.flags = []; r.asks = []; if (r.delivers.length + r.moves.length + r.unsure.length) s.quiet = s.quiet.filter(q => q.id !== m.id); else continue; }
    for (const f of r.flags) needs.push(`${from.name}, "${m.subject}": ${f}`);
    for (const x of r.delivers) { close(promise(x.id), { at: m.at, evidence: `${from.name} wrote on ${nice(day(m.at))}: "${x.quote}"` }); shut(`due:${x.id}`, "It came"); did.push(`${from.name} delivered: ${told(promise(x.id))}`); }
    for (const x of r.unsure) open(`reply:${x.id}`, { kind: "decide", title: `Does this settle it? ${told(promise(x.id))}`, why: `${from.name} wrote "${x.quote}" ${x.why}.`, recommend: "Read the message. Say it's done, moved to a new day, dropped or still open.", expires: workingDays(today, 1) }, true);
    if (![r.flags, r.delivers, r.moves, r.asks, r.unsure].some(x => x.length)) s.quiet.push({ id: m.id, at: m.at, from: from.name, subject: m.subject, words: short(newWords(m.text).trim(), 25) });
    for (const x of r.moves) { if (x.less) { join(promise(x.id), { by: x.by, by_said: x.said, date_is: x.unsure ? "unsure" : "said", at: m.at, quote: x.quote }); continue; } move(promise(x.id), { ...x, at: m.at }); shut(`due:${x.id}`, "The date moved"); did.push(`${from.name} moved a date to ${nice(x.by)}: ${told(promise(x.id))}`); }
    if (r.asks.length) {
      const id = `E-${m.id}`; s.calls.push({ id, start: m.at, title: m.subject, company: from.company, kind: "email", with: from.email, owner: OWNER, state: "read", found_in: [`inbox: ${m.id}`], logged: now, promises: r.asks.length, note: "", invited: [from.email] });
      r.asks.forEach((a, i) => { const asked = a.what.replace(a.due?.said || "\u0000", "").replace(/^(send) (?:me|us) /i, "$1 ").trim(), mine = fromOurSide(asked, [{ ours: false, text: a.quote }]), p = { id: `${id}-P${i + 1}`, call: id, side: "ours", who: null, with: from.email, what: mine ?? asSaid([{ by: first(from), text: a.quote }]), ...(mine === null ? { exact: true, thing: asked } : {}), by: a.due?.date || null, by_said: a.due?.said || null, date_is: a.due ? "said" : "suggested", quotes: [a.quote], t: "", state: "asked", names: [], money: false, room: "yes", raised: true, number: "", why: "", warned: [], history: [], evidence: null }; s.promises.push(p);
        open(`ask:${p.id}`, { kind: "decide", title: `${first(from)} asked: ${told(p)}`, why: `"${a.quote}" Nobody has said yes, so it isn't a promise yet.`, recommend: p.by ? `Say yes for ${nice(p.by)}, or say no today.` : "Say yes with a date, or say no.", expires: p.by || workingDays(today, 1) }); });
    }
  }

  for (const p of s.promises) delete p.unread;

  // 4a. A promise you wrote in a mail counts too. The same one said twice stays one row. Mail from before the first run isn't new work.
  for (const m of w.sent.filter(m => !s.sent_read.includes(m.id))) {
    s.sent_read.push(m.id); const to = m.to.map(who).find(p => p && p.kind !== "us"); if (!to || daysBetween(day(m.at), day(s.runs[0]?.at || now)) > 1 || s.drafts.some(d => d.subject === m.subject)) continue;
    // Whatever has a day in it, or sounds soft, is shown as a question. Only a hello is skipped.
    const mine_ = newWords(m.text).replace(/^\s*(?:hi|hello|hey|dear|morning|afternoon)\b[^,.\n]{0,30},\s*/i, ""), said = (await read({ lines: [{ t: "", who: "me", text: mine_ }], saidOn: day(m.at), title: m.subject })).map(f => ({ ...f, due: f.due || findDate(f.quotes[0], day(m.at)) })).filter(f => (f.sure === "yes" || (f.sure !== "asked" && f.why !== AN_ORDER && (LEAD.test(f.quotes[0]) || (f.due?.date > day(m.at) || !f.due || /\b(?:will|expect|going to)\b|'ll\b/i.test(f.quotes[0])) && !/^(?:thanks|thank you|it was|(?:so |very )?(?:good|great|lovely|nice) (?:to|talking|speaking|seeing)|hope)\b/i.test(f.quotes[0])))) && f.quotes.every(q => plain(m.text).includes(plain(q)))).map(f => { const why = f.sure !== "yes" ? f.why || "There's an if in it." : takenBack({ lines: [{ who: "me", text: mine_ }], words: f.quotes, what: f.what, saidOn: day(m.at) }) || (!f.due && hasDay(f.quotes[0]) ? "There's a day in it, and I can't tell which day it's due." : ""); return { ...f, what: why && !words(f.what).length ? f.quotes[0].replace(/[.!]$/, "") : f.what, why, sure: why ? "unsure" : "yes" }; }); if (!said.length) continue;
    const id = `S-${m.id}`, called = f => fullName({ what: f.what, said: f.due?.said, quotes: f.quotes }), fresh = said.filter(f => { if (f.sure !== "yes") return true; const same = s.promises.find(p => p.side === "ours" && p.with === to.email && LIVE.includes(p.state) && sameThing(called(f), nameOf(p)) === "yes"); if (!same) return true; if (f.due) join(same, { by: f.due.date, by_said: f.due.said, date_is: f.due.unsure ? "unsure" : "said", at: m.at, quote: f.quotes[0] }); else same.by ||= workingDays(day(m.at), 2); same.state = "open"; return false; }); if (!fresh.length) continue;
    s.calls.push({ id, start: m.at, title: m.subject, company: to.company, kind: "email", with: to.email, owner: OWNER, state: "read", found_in: [`sent: ${m.id}`], logged: now, promises: fresh.length, note: "", invited: [to.email] }); did.push(`Found a promise in your mail to ${to.name}`);
    fresh.forEach((f, i) => s.promises.push({ id: `${id}-P${i + 1}`, call: id, side: "ours", who: null, with: to.email, what: f.what, thing: called(f), by: f.due?.date || workingDays(day(m.at), 2), by_said: f.due?.said || null, date_is: !f.due ? "suggested" : f.due.unsure ? "unsure" : "said", quotes: f.quotes, t: "", state: f.sure === "yes" ? "open" : "unsure", names: [], money: false, room: "yes", raised: true, number: "", why: f.why, warned: [], history: [], evidence: null }));
    for (const p of of(id).filter(p => p.state === "open")) { const old = s.promises.find(q => q !== p && q.side === "ours" && q.with === p.with && LIVE.includes(q.state) && sameThing(nameOf(p), nameOf(q)) === "unsure"); if (old) askTwo(p, old); }
  }

  // 4. What you sent. It closes the card, teaches a lesson and counts toward the ladder.
  for (const d of s.drafts.filter(d => !d.sent_as)) {
    const m = w.sent.find(m => m.at >= d.made && m.to.includes(d.to[0]) && m.subject === d.subject && !s.drafts.some(o => o.sent_as === m.id)); if (!m) continue;
    const row = s.calls.find(c => c.id === d.call), unchanged = same(d.text, m.text); d.sent_as = m.id; d.unchanged = unchanged; shut(`send:${d.call}`, unchanged ? "Sent as written" : "Sent with changes");
    d.times = d.times.filter(t => m.text.includes(niceTime(t)));
    for (const p of of(d.call).filter(p => p.state === "open" && p.date_is === "suggested")) { const l = m.text.split("\n").find(l => l.toLowerCase().includes(p.what.toLowerCase())), f = l && findDate(l.toLowerCase().replace(p.what.toLowerCase(), ""), day(m.at)); if (f && !f.unsure) { p.by = f.date; p.by_said = `${f.said}, in the follow-up you sent`; p.date_is = "said"; did.push(`You gave it a day, ${nice(f.date)}: ${told(p)}`); } }
    const l = s.lanes[row.kind] ||= lane(`follow-up to a ${row.kind}`); s.lanes[row.kind] = record(l, { item: d.call, verdict: unchanged ? "same" : "edited", at: m.at });
    if (unchanged) did.push(`You sent the ${row.company} draft as written`);
    else { const found = whatChanged(d.text, m.text, row.kind); learn(s.lessons, found, { call: d.call, at: m.at }); did.push(`Compared the ${row.company} draft with what you sent. ${found.length} change${found.length === 1 ? "" : "s"} noted`); }
  }
  for (const l of s.lessons.filter(l => l.state === "offered")) open(`rule:${l.key}`, { kind: "decide", title: `Always? ${l.say}`, why: `You made the same change twice.`, recommend: "Say yes if you'd do it a third time.", expires: workingDays(today, 5) });

  // 5. Look before you build: sent mail first, then the task list.
  for (const p of s.promises.filter(p => p.side === "ours" && p.state === "open")) {
    const since = w.sent.filter(m => m.at >= s.calls.find(c => c.id === p.call).start), firm = [who(p.with)?.company, who(p.with)?.name].join(" "), hit = sentAlready(p, since, firm) || sentElsewhere(p, since, firm);
    if (hit?.state === "kept") { close(p, { at: hit.at, evidence: `Sent ${nice(day(hit.at))}${hit.file ? `, with ${hit.file}` : ""}: "${hit.words}"` }); shut(`due:${p.id}`, "Kept"); shut(`nofile:${p.id}`, "The file went out"); did.push(`Kept: ${told(p)}`); }
    else if (hit?.state === "ask") open(`nofile:${p.id}`, { kind: "decide", title: `${hit.title} ${told(p)}`, why: `Your mail says "${hit.words}" ${hit.why}`, recommend: "Open the sent copy. If it's done, say so. If it isn't, it stays open.", expires: workingDays(today, 1) });
    else if (hit) open(`nofile:${p.id}`, { kind: "problem", title: "You said it's attached. It isn't.", why: `Your mail to ${name(p.with)} says "${hit.words}" The sent copy has no file on it.`, recommend: "Send it again, then open the sent copy and look for the file.", expires: today });
  }
  for (const p of s.promises.filter(p => p.side === "ours")) {
    const have = s.work.find(x => x.promise === p.id); if (have) { have.title = cap(told(p)); have.due = p.by; if (p.state === "kept") have.state = "done"; continue; }
    if (p.state !== "open" || p.names.length) continue;
    const t = taskFor(p, w.tasks), hope = t && saysDraftReady(t) && !draftFor(p.with, "", w.drafts.filter(d => about(gist(p), `${d.subject} ${d.text}`)));
    s.work.push({ id: t ? t.id : `W-${p.id}`, promise: p.id, title: cap(told(p)), due: p.by, private: p.room === "no", state: t ? "advanced" : "filed", note: t ? `Already on your list as "${t.title}". Date and quote added.${hope ? " It says a draft is ready. There isn't one." : ""}` : "" });
    did.push(`${t ? "Moved forward" : "Filed"}: ${told(p)}`);
  }

  // 6. One draft for each call, and one card.
  const untaken = id => w.free.filter(t => !s.drafts.some(d => d.call !== id && !d.stale && d.times.includes(t)));
  const askShow = (row, to, all, why) => { const id = `left:${row.id}`, left = all.filter(p => !p.hidden), text = left.map(p => `"${p.quotes[0]}" ${why.get(p)}.`).join(" "); if (left.length) open(id, { kind: "decide", title: `${left.length === 1 ? "A line" : `${left.length} lines`} left out of the draft to ${first(to)}`, why: text, recommend: `If ${first(to)} should read one, say which, in the words you want. If not, leave it.`, expires: workingDays(today, 1) }, s.cards.find(c => c.id === id)?.why !== text); else shut(id, "Settled"); };
  for (const row of s.calls.filter(c => c.owner === OWNER && c.state === "read" && c.kind !== "email" && !c.drafted)) {
    const guests = row.invited.map(who).filter(p => p && p.kind !== "us"), book = mine.playbooks[row.kind], ps = of(row.id), live = ps.filter(p => p.state === "open"), to = who(row.with);
    if (!row.with && guests.length > 1) {
      if (!live.length) { row.drafted = "no"; row.done_note = "Nothing is still open, so there's nothing to say."; continue; }
      row.done_note = "The draft is waiting to hear who it's for."; open(`to:${row.id}`, { kind: "decide", title: `Who gets the follow-up? ${row.title}`, why: `${guests.map(p => `${p.name} at ${p.company}`).join(" and ")} were both invited, and I won't choose.`, recommend: "Name one. Only what was said to or by that person goes in, and the rest is shown to you.", expires: workingDays(today, 1) }); continue;
    }
    if (!book?.draft || !to) { row.drafted = "no"; row.done_note = book ? "This kind of call doesn't get a follow-up." : "No playbook for this kind of call."; continue; }
    if (!live.length) { row.drafted = "no"; row.done_note = "Nothing is still open, so there's nothing to say."; continue; }
    if (live.some(p => p.names.length)) { row.done_note = "The draft is waiting for a name."; continue; }
    if (!row.to && (!Object.values(row.speakers || {}).includes(to.email) || row.cover)) {
      row.done_note = "The draft is waiting to hear who it's for."; open(`to:${row.id}`, { kind: "decide", title: `Was ${to.name} on this call? ${row.title}`, why: row.cover ? `Somebody says "${row.cover}"` : `${first(to)} was invited, and nobody by that name says anything.`, recommend: `If the follow-up is for ${first(to)}, say so. If somebody stood in, write to that person instead.`, expires: workingDays(today, 1) }); continue;
    }
    const theirs = draftFor(to.email, row.start, w.drafts.filter(d => live.some(p => about(gist(p), `${d.subject} ${d.text}`)) || /\bcall\b|\bspoke\b|\btalk(?:ing|ed)?\b/i.test(`${d.subject} ${d.text}`))); if (theirs) { row.drafted = "yours"; row.done_note = `You'd already started one: "${theirs.subject}". No second draft.`; continue; }
    for (const p of live) if (p.by < today && p.date_is !== "suggested") p.gone = true; // One late line doesn't lose the whole draft.
    const pile = sorted(ps, to, w.people, now), left = [...pile.hold, ...pile.secret];
    if (!pile.show.length && pile.hold.every(p => p.gone)) { row.drafted = "no"; row.done_note = pile.hold.length ? "Everything still open is late already, so it needs a call and not a follow-up." : "What's still open was said after they'd left, so there's nothing to send."; askShow(row, to, left, pile.why); continue; }
    const d = writeDraft({ call: row, to, promises: ps, voice: mine.voice, playbook: book, free: untaken(row.id), now, people: w.people }), bad = checkDraft(d, { call: row, promises: ps, voice: mine.voice, people: w.people, heard: s.heard, now });
    if (bad.length) { row.done_note = `The draft was refused: ${bad.join("; ")}.`; open(`problem:${row.id}`, { kind: "problem", title: `Draft refused: ${row.company}`, why: bad.join("; "), draft: d.text, recommend: "Write this one yourself, then fix the cause.", expires: workingDays(today, 1) }); row.drafted = "refused"; continue; }
    const soonest = pile.show.filter(p => p.side === "ours" && p.date_is !== "suggested").sort((a, b) => a.by.localeCompare(b.by))[0], due = soonest?.by === today ? today : workingDays(today, 1);
    s.drafts.push({ ...d, made: now }); row.drafted = "yes"; row.done_note = "Do not draft another follow-up for this call."; did.push(`Drafted a follow-up to ${to.name}`); askShow(row, to, left, pile.why);
    open(`send:${row.id}`, { kind: "send", title: `Follow up with ${first(to)} at ${row.company}`, why: `Send by noon on ${nice(due)}. ${soonest ? `${soonest.exact ? told(soonest) + " That's due" : `You promised to ${told(soonest)} by`} ${nice(soonest.by)}, so check that date first.` : "They haven't seen it written down yet."}${left.length ? ` ${left.length === 1 ? "One line is" : `${left.length} lines are`} left out. See the other card.` : ""}`, draft: d.text, recommend: "Read it, change what you like, and send it yourself.", expires: due, reserved: live.some(p => p.money) });
  }

  // A draft you haven't sent goes stale. Write it again from today's ledger, or say that it can't be saved.
  for (const d of s.drafts.filter(d => !d.sent_as && !d.stale && (day(d.made) < today || d.redo))) {
    const row = s.calls.find(c => c.id === d.call), c = s.cards.find(c => c.id === `send:${d.call}` && !c.closed), ps = of(d.call), pile = sorted(ps, who(row.with), w.people, now), next = writeDraft({ call: row, to: who(row.with), promises: ps, voice: mine.voice, playbook: mine.playbooks[row.kind], free: untaken(d.call), now, people: w.people }), bad = checkDraft(next, { call: row, promises: ps, voice: mine.voice, people: w.people, heard: s.heard, now }); delete d.redo; if (!c || row.state !== "read") continue;
    askShow(row, who(row.with), [...pile.hold, ...pile.secret], pile.why);
    if (bad.length || !(pile.show.length + pile.hold.length)) { d.stale = true; shut(c.id, bad.length ? "Too old to send" : "Nothing is left in it"); if (bad.length) open(`problem:${d.call}`, { kind: "problem", title: `Too late for this draft: ${row.company}`, why: bad.join("; "), draft: d.text, recommend: "Call them, or write a new one with dates you can keep.", expires: today }); }
    else if (next.text !== d.text) { Object.assign(d, { text: next.text, times: next.times }); c.draft = next.text; }
  }

  // 7. Warn three days before, on the day, and once it's late.
  for (const p of s.promises) {
    const isNew = warning(p, today), live = s.cards.some(c => c.id === `due:${p.id}` && !c.closed), k = isNew || (live && p.state === "open" ? p.warned.at(-1) : null); if (!k || (k === "soon" && day(s.calls.find(c => c.id === p.call).logged) === today)) continue; if (isNew) p.warned.push(k); const ours = p.side === "ours";
    open(`due:${p.id}`, { kind: k === "late" ? "problem" : k === "undated" ? "decide" : ours ? "unblock" : "decide", title: `${k === "late" ? "Late" : cap(when(p, today))}: ${told(p)}`, draft: k === "late" && !s.cards.some(c => c.id === `nofile:${p.id}` && !c.closed) ? lateNote(p, { to: who(p.with), people: w.people, voice: mine.voice, now }) : "", why: `${ours ? (p.with ? `You told ${name(p.with)}` : "You said") : `${name(p.who || p.with)} told you`} "${p.quotes.at(-1)}"${p.two ? ` Two days were said, ${p.two.map(nice).join(" and ")}, and this goes by the sooner one.` : ""}${p.date_is === "suggested" ? " I found no day in the words, so it can't be late. It needs one, or it'll be forgotten." : ""}`, recommend: k === "undated" ? (ours ? "Give it a day, or drop it." : `Ask ${name(p.who || p.with)} for a day, or drop it.`) : ours ? (k === "late" ? (p.with ? `Do it now, or tell ${name(p.with)} the new date.` : "Do it now, or give it a new date.") : "Do it, or move the date before it passes.") : `Ask ${name(p.who || p.with)} for a date, or wait one more day.`, expires: ["late", "undated"].includes(k) ? today : p.by }, !!isNew);
  }

  // 8. Did it work? A call's follow-up counts as good when every promise of yours was kept by its date.
  for (const [k, l] of Object.entries(s.lanes)) for (const x of l.log) {
    if (s.lanes[k].outcomes.some(o => o.item === x.item)) continue; const ours = of(x.item).filter(p => p.side === "ours" && p.by && p.date_is !== "suggested" && ["open", "kept"].includes(p.state)), late = ours.some(p => (p.state === "open" && p.by < today) || (p.state === "kept" && day(p.closed_at) > p.by));
    if (late || (ours.length && ours.every(p => p.state === "kept"))) s.lanes[k] = outcome(s.lanes[k], { item: x.item, good: !late });
  }

  // 9. End of day: is there a row for every call on the calendar?
  for (const e of missing({ calendar: w.calendar, rows: s.calls, now, hours: settings.missing_after_hours })) {
    open(`missing:${e.id}`, { kind: "problem", title: `No record of ${e.title}`, why: `It ended more than ${settings.missing_after_hours} hours ago. No transcript or notes turned up in any of the places I look.`, recommend: "Type three lines while you remember: what you promised, what they promised, by when.", expires: workingDays(today, 1) });
    const id = `C-${day(e.start)}-${e.start.slice(11).replace(":", "")}`; if (!s.calls.some(c => c.id === id)) s.calls.push({ id, start: e.start, minutes: e.minutes, event: e.id, title: e.title, invited: e.invited, ...placed(e), owner: OWNER, state: "no notes", found_in: [], logged: now, note: "It left no notes." });
  }
  const live = s.cards.filter(c => !c.closed), weekAgo = addDays(today, -7), old = s.runs.length && day(s.runs[0].at) <= weekAgo, closed = s.cards.filter(c => c.closed && day(c.closed) > weekAgo).length;
  // One row for each client or job, worst first, and five at most on the first screen. The rest are named under it.
  const { wait } = limitCards(groups(s).map(g => ({ kind: "decide", cards: g.cards })), Math.min(old ? closed : settings.cards_closed_last_week, 2), 3); s.cards.forEach(c => { c.waiting = wait.some(g => g.cards.includes(c)); });
  for (const c of live) needs.push(c.title);
  if (s.refused.length > state.refused.length) failed.push(...s.refused.slice(state.refused.length).map(r => `Refused "${r.what}", because ${r.why}`));
  const r = result({ system: OWNER, at: now, did: did.length ? did : ["Looked everywhere. Nothing new"], skipped, needs: [...new Set(needs)], failed }); s.runs.push(r);
  return { state: s, result: r, forms };
}
