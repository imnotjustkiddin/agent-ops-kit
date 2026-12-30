// The middle of the system: prepare, approve, send, replies, reconcile, report. Each can be run again safely.
// Before it: research.mjs, study.mjs and content.mjs. After it: touches.mjs, desk.mjs, booking.mjs, handoff.mjs, cases.mjs and learn.mjs.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { InputError, readJson, readCsv, readText, writeSafely } from "./files.mjs";
import { makeClock, day, weekday, daysBetween, addDays, minutes, hhmm, isDate } from "./clock.mjs";
import { scoreAccount } from "./score.mjs";
import { checkSuppressionRows, normal, domainOf, offLimits } from "./suppress.mjs";
import { off, offWho, sayOff, whoOf } from "./never.mjs";
import { keepSettled, refresh } from "./keep.mjs";
import { goesOut, guard } from "./gate.mjs";
import { checkCopy, safeField } from "./copycheck.mjs";
import { holdsAll, lookFirst, replies } from "./inbox.mjs";
import { factProblem, isName, known, legalProblem, needLegal, notTheirs, roleProblem, titleProblem } from "./facts.mjs";
import { crmProblem } from "./crm.mjs";
import { needCode, person, tooOld, waitingCode } from "./yes.mjs";
import { ended, costs } from "./money.mjs";
import { chooseSender } from "./sendgate.mjs";
import { compileProfile, NOTE_COLUMNS } from "./research.mjs";
import { bridgeFor, checkBar, grade, misses, subjectProblem } from "./bar.mjs";
import { verdict } from "./ladder.mjs";
import { halted } from "./desk.mjs";
import { mailboxes } from "./mailbox.mjs";
import { STAGES } from "./stages.mjs";

const hash = m => createHash("sha256").update(JSON.stringify([m.to, m.subject, m.body])).digest("hex").slice(0, 16);
const JOBS = ["accounts", "contacts", "enrichment", "verification", "crm", "writer", "replies", "posts", "scheduler", "network", "calendar", "history"];

export async function open({ root, dataDir, outDir, date, env = process.env, flag = false, override = {}, practice = false }) {
  const cfg = n => readJson(path.join(root, "config", n));
  const campaign = cfg("campaign.json"), team = cfg("reps.json"), sequence = cfg("sequence.json"), offer = cfg("offer.json"), sending = cfg("sending.json"), adapters = cfg("adapters.json");
  Object.assign(sending, override.sending);
  if (!/^[a-z0-9-]+$/i.test(campaign.id)) throw new InputError("config/campaign.json: id may only use letters, numbers and dashes.");
  if (!(Number.isInteger(sending.daily_cap) && sending.daily_cap >= 0 && sending.minutes_between >= 1)) throw new InputError("config/sending.json: daily_cap must be a whole number and minutes_between at least 1.");
  const sampleDir = path.join(root, "data");
  const file = n => { const f = dataDir && path.join(dataDir, n); return f && fs.existsSync(f) ? f : path.join(sampleDir, n); };
  if (dataDir && !fs.existsSync(dataDir)) throw new InputError(`Can't find the folder ${dataDir}.`);

  if (new Set(team.reps.map(r => r.id)).size !== team.reps.length) throw new InputError("config/reps.json: two reps share an id.");
  for (const n of [campaign.sender.owner, ...team.reps.map(r => r.name)]) if (!isName(n, 3)) throw new InputError(`"${n}" goes at the end of every message, and it doesn't look like a person's name.`);
  const stateFile = path.join(outDir, "state.json"), saved = fs.existsSync(stateFile) ? readJson(stateFile) : {};
  const notes = [...readCsv(path.join(root, "config", "market-notes.csv"), NOTE_COLUMNS), ...(saved.adopted || [])];
  const profile = compileProfile(cfg("customer-profile.json"), notes), bar = checkBar(cfg("copy-bar.json"));

  const ctx = { root, outDir, file, campaign, team, profile, bar, offer, desk: cfg("desk.json"), moves: cfg("reply-moves.json"), learning: cfg("learning.json"), mailRules: cfg("mailboxes.json"), sequence, sending, adapters, now: makeClock(date || campaign.sample_clock), clock: () => makeClock(date || campaign.sample_clock), env, flag };
  ctx.repName = id => team.reps.find(r => r.id === id)?.name || id;
  ctx.repFor = account => team.reps.find(r => r.industries.includes(account.industry)) || team.reps[0];
  ctx.barFor = more => ({ bar, profile, postal_address: campaign.sender.postal_address, opt_out_line: campaign.opt_out_line, sales_line: campaign.sales_line, now: ctx.now, team: team.reps.map(r => r.name).concat(campaign.sender.owner), ...more });
  const load = async (job, choice, box) => {
    if (!/^[a-z-]+$/.test(choice || "")) throw new InputError(`config/adapters.json: "${job}" needs a file name such as "sample".`);
    const at = path.join(root, "adapters", job, `${choice}.mjs`);
    if (!fs.existsSync(at)) throw new InputError(`There is no adapter at adapters/${job}/${choice}.mjs.`);
    return (await import(new URL(`../adapters/${job}/${choice}.mjs`, import.meta.url))).default(box ? { ...ctx, box } : ctx);
  };
  for (const job of JOBS) ctx[job] = override[job] || await load(job, adapters[job]);
  // The three things that can reach a person. From here on they only work inside the gate.
  ctx.network = guard(ctx, ctx.network, "task"); ctx.calendar = guard(ctx, ctx.calendar, "create");
  const choose = () => chooseSender({ sending, campaign, adapters, env, flag, reps: team.reps });
  ctx.getSender = async () => { const choice = choose(); return guard(ctx, override.sender || await load("sender", choice), "send"); };
  ctx.getReplySender = async () => { const choice = choose(); return guard(ctx, override.replySender || await load("sender", choice, "outbox-replies"), "send"); };

  ctx.state = fs.existsSync(stateFile) ? saved
    : { campaign: campaign.id, contacts: {}, accounts: {}, drafts: {}, approvals: {}, sends: {}, suppression: [], events: {}, unmatched: {}, paused: null };
  for (const k of ["posts", "touches", "touch_drafts", "touch_stops", "answers", "meetings", "deals", "recaps", "cases", "door", "missed", "fact_checks", "standing", "shown", "readings", "form_read", "desk_read"]) ctx.state[k] ??= {};
  for (const k of ["verdicts", "edits", "faq", "adopted", "runs", "heard", "asks"]) ctx.state[k] ??= [];
  if (ctx.state.campaign !== campaign.id) throw new InputError(`output/ belongs to the campaign "${ctx.state.campaign}". Copy that folder somewhere safe if you want its records, then use reset and start "${campaign.id}". The do-not-contact list stays where it is, and it counts for the new campaign too.`);
  // A practice run belongs to the made-up people it started with. Real people never go on its list.
  const people = createHash("sha256").update(readText(file("contacts.csv")) + readText(file("accounts.csv"))).digest("hex").slice(0, 16);
  if (practice && !fs.existsSync(stateFile)) ctx.state.practice = people;
  if (ctx.state.practice && ctx.state.practice !== people) throw new InputError("output/ holds a practice run, and the people in data/ have changed since. Use reset first, then start.");
  ctx.save = () => { writeSafely(stateFile, ctx.state); keepSettled(ctx); };
  // Your own list counts wherever the other files came from.
  ctx.reread = more => { ctx.fileSuppression = [...new Set([file("suppression.csv"), path.join(sampleDir, "suppression.csv")])].flatMap(f => checkSuppressionRows(readCsv(f, ["type", "value", "reason", "added_on"]), InputError)); refresh(ctx, more); };
  ctx.reread({ all: true });
  ctx.suppression = () => [...ctx.fileSuppression, ...ctx.state.suppression, ...ctx.state.asks];
  return ctx;
}

// ---------- 1. prepare: score, find, enrich, verify, suppress, record, write ----------
export async function prepare(ctx) {
  const { state, campaign, profile, now } = ctx;
  needLegal(ctx); needOffer(ctx);
  const accounts = await ctx.accounts.list();
  const allContacts = await ctx.contacts.list();
  const listed = new Set(accounts.map(a => a.id));
  for (const c of allContacts) if (!listed.has(c.account_id)) throw new InputError(`Contact ${c.id} points at account ${c.account_id}, which is not in the account list.`);
  state.accounts = {}; const before = state.contacts; state.contacts = {};
  const emails = new Map();

  for (const account of accounts) {
    const s = scoreAccount(account, profile, now), rep = ctx.repFor(account);
    state.accounts[account.id] = { name: account.name, domain: account.domain, signal: account.signal, signal_source: account.signal_source, signal_kind: account.signal_kind || "", known: known(ctx, account)?.known_by || "", ...s };
    const knows = known(ctx, account), fact = s.decision === "pass" ? factProblem(ctx, account, accounts) : "";
    const people = allContacts.filter(c => c.account_id === account.id);
    const wroteTo = id => Object.values(state.sends).some(x => x.contact_id === id && x.status !== "not sent");
    // People already written to count here, so a no never leads to a note to their colleague.
    let used = people.filter(c => wroteTo(c.id)).length;
    for (const c of people) {
      const put = (stage, reason, more = {}) => { state.contacts[c.id] = { id: c.id, account_id: account.id, name: `${c.first_name} ${c.last_name}`, company: account.name, rep: rep.id, title: c.title, linkedin: c.linkedin || "", stage, reason, ...more }; };
      const old = before[c.id];
      if (s.decision !== "pass") { put(s.decision, `Account: ${s.reason}`); continue; }
      // Before we pay for an address, or read the title. A no goes with the person, whatever address we hold for them.
      const who = { name: `${c.first_name} ${c.last_name}`, places: [account.name, account.domain] }, out = email => { const r = offWho(ctx, { ...who, email }); if (r) put(r.how === "no" ? "stop" : "hold", sayOff(r), email ? { email, first_name: c.first_name } : {}); return Boolean(r); };
      if (out()) continue;
      const role = roleProblem(c.title, campaign); if (role) { put(role.stage, role.why); continue; }
      const oddTitle = titleProblem(c.title, campaign, account); if (oddTitle) { put("hold", oddTitle); continue; }
      if (!campaign.countries_allowed.includes(c.country)) { put("hold", `Country ${c.country || "unknown"} is not on the allowed list. Get legal advice before you add one`); continue; }
      if (knows) { put("hold", `${knows.known_by} already knows them (${knows.how}). Ask ${knows.known_by} for an introduction. No cold note`); continue; }
      if (fact && !wroteTo(c.id)) { put("hold", fact); continue; }
      if (![c.first_name, c.last_name, account.name, account.signal].every(safeField) || !isName(c.first_name) || !isName(c.last_name, 4)) { put("hold", "A name or reason has characters that don't belong in an email"); continue; }

      const found = await twice(() => ctx.enrichment.lookup(c, account));
      if (found.failed) { put("hold", "Enrichment did not answer. Run prepare again later"); continue; }
      if (!found.value?.email) { put("stop", "No address found"); continue; }
      const email = normal(found.value.email), more = { email, first_name: c.first_name, title: c.title, email_source: found.value.source };
      if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) { put("hold", "Address is not in a normal form"); continue; }
      if (domainOf(email) !== normal(account.domain)) { put("hold", "Address is not at the account's own domain", more); continue; }
      if (notTheirs(email, c)) { put("hold", notTheirs(email, c), more); continue; }
      if (emails.has(email)) { put("stop", `Same address as ${emails.get(email)}`, more); continue; }
      emails.set(email, c.id);

      if (out(email)) continue;
      const taken = await crmProblem(ctx, email, account); if (taken) { put("hold", taken, more); continue; }

      const v = await twice(() => ctx.verification.check(email));
      if (v.failed) { put("hold", "Verification did not answer. Run prepare again later", more); continue; }
      if (v.value.status === "undeliverable") { put("stop", "Address does not work", more); continue; }
      if (v.value.status !== "deliverable") { put("hold", `Address check came back "${v.value.status}"`, more); continue; }
      const age = isDate(v.value.checked_on) ? daysBetween(v.value.checked_on, now) : Infinity;
      // Someone already in the sequence was checked when they entered it.
      const started = wroteTo(c.id);
      if (!started && (age < 0 || age > campaign.verification_max_age_days)) { put("hold", `Address check is ${age} days old. Limit ${campaign.verification_max_age_days}`, more); continue; }
      if (!started && used >= campaign.max_contacts_per_account) { put("hold", "Enough people at this account already", more); continue; }

      const drafts = [], problems = [];
      for (const [i, step] of ctx.sequence.steps.entries()) {
        const msg = await ctx.writer.write({ contact: c, account, step, stepNumber: i, rep });
        const x = ctx.barFor({ account, values: valuesFor(ctx, c, account, rep) }), results = grade(msg.body, i ? "follow-up" : "first", x);
        const bad = [...checkCopy(msg, { step: i, account, campaign, sequence: ctx.sequence }), ...subjectProblem(msg.subject, x), ...misses(results)];
        if (!i && !bridgeFor(ctx.bar, account.signal_kind, ctx.barFor({}))) bad.unshift(`No approved line says why "${account.signal_kind || "this reason"}" would matter to them`);
        problems.push(...bad.map(p => `${step.id}: ${p}`));
        drafts.push({ key: `${campaign.id}.${c.id}.${step.id}`, contact_id: c.id, step: i, step_id: step.id, to: email, subject: msg.subject, body: msg.body, source: account.signal_source, rep: rep.id, account, values: x.values, bar: results });
      }
      if (problems.length) { put("hold", `Copy: ${problems.join("; ")}`, more); continue; }
      if (!started) used++;
      for (const d of drafts) {
        d.hash = hash(d);
        if (state.sends[d.key]) continue; // Already gone out. History is not rewritten.
        if (state.approvals[d.key] && state.approvals[d.key].hash !== d.hash) delete state.approvals[d.key]; // Text changed, so the yes no longer counts.
        state.drafts[d.key] = d;
      }
      const keep = old && old.stage !== "ready" && old.from_reply ? old : null; // A reply already decided this person's stage.
      if (keep) state.contacts[c.id] = keep;
      else put("ready", s.reason, { ...more, ...(old?.wait_until ? { wait_until: old.wait_until } : {}) });
      await ctx.crm.upsert({ email, name: `${c.first_name} ${c.last_name}`, company: account.name, domain: account.domain, title: c.title, campaign: campaign.id, reason: account.signal, reason_source: account.signal_source, owner: rep.name });
    }
  }
  // Someone who was contacted keeps the outcome of their reply, whatever the new data says.
  for (const [id, c] of Object.entries(before)) if (c.from_reply) state.contacts[id] = c;
  for (const [key, d] of Object.entries(state.drafts)) if (!state.sends[key] && state.contacts[d.contact_id]?.stage !== "ready") { delete state.drafts[key]; delete state.approvals[key]; }
  ctx.save();
  writeSafely(path.join(ctx.outDir, "review.md"), reviewPage(ctx));
  return { accounts: Object.values(state.accounts), contacts: Object.values(state.contacts) };
}

const valuesFor = (ctx, c, account, rep) => ({ first_name: c.first_name, company: account.name, signal: account.signal, sender_name: rep.name, insight: ctx.profile.insight });
/** You can't offer something that doesn't exist yet. */
function needOffer(ctx) {
  const at = path.join(ctx.root, ctx.offer.file || "");
  if (!ctx.offer.name || !ctx.offer.file || !fs.existsSync(at) || fs.readFileSync(at, "utf8").trim().length < 100) throw new InputError(`Your notes offer "${ctx.offer.name || "something"}", and there's no finished copy at ${ctx.offer.file || "config/offer.json > file"}. Make it first.`);
}

async function twice(fn) {
  for (let i = 0; i < 2; i++) try { return { value: await fn() }; } catch (e) { if (e instanceof InputError) throw e; }
  return { failed: true };
}

export function reviewPage(ctx) {
  const { state } = ctx;
  const lines = ["# Messages waiting for your yes", "", "Read each one. Open the source and check that it says what the message says.", ""];
  for (const d of Object.values(state.drafts)) {
    if (state.sends[d.key]) continue;
    lines.push(`## ${d.contact_id}, ${d.step_id}`, "", `- To: ${d.to}`, `- Source: ${d.source}`, `- Approved: ${state.approvals[d.key] ? `yes, by ${state.approvals[d.key].by} on ${state.approvals[d.key].at.replace("T", " ")}` : "no"}`, "", "```text", `Subject: ${d.subject}`, "", d.body, "```", "");
  }
  for (const d of Object.values(state.touch_drafts)) lines.push(`## ${d.contact_id}, LinkedIn ${d.kind}`, "", `- To: ${d.name}`, `- Approved: ${state.approvals[d.key] ? `yes, by ${state.approvals[d.key].by}` : "no"}`, "", "```text", d.text, "```", "");
  lines.push("## Your code", "", `If you have read every message above, your yes goes with this code: ${waitingCode(ctx)}`, "", "The kit can't know that you read them. The code only proves which page your yes belongs to.", "");
  return lines.join("\n");
}

// ---------- 2. approve: a named person says yes to exact text ----------
export function approve(ctx, { all, ids = [], by, code }) {
  const { state } = ctx, who = person(ctx, by, "is approving");
  if (!all && !ids.length) throw new InputError("Name the contacts to approve, such as: approve C01 C04. Or use --all after reading output/review.md.");
  const unknown = ids.filter(id => !Object.values(state.drafts).some(d => d.contact_id === id && !state.sends[d.key]));
  if (unknown.length) throw new InputError(`No waiting draft for ${unknown.join(", ")}.`);
  needCode(ctx, code);
  // Somebody may have said no since the page was written. A yes can't be given for them.
  const shut = d => { const c = state.contacts[d.contact_id], r = c && off(ctx, { ...c, email: d.to }); return r ? sayOff(r) : ""; };
  for (const d of Object.values(state.drafts)) if (ids.includes(d.contact_id) && !state.sends[d.key] && shut(d)) throw new InputError(`${d.contact_id} can't be approved. ${shut(d)}.`);
  const done = [];
  for (const d of Object.values(state.drafts)) {
    if (state.sends[d.key] || !(all || ids.includes(d.contact_id)) || shut(d)) continue;
    if (![ctx.repName(d.rep), campaignOwner(ctx)].includes(who)) { if (all) continue; person(ctx, who, "is approving", d.rep); }
    state.approvals[d.key] = { hash: d.hash, by: who, at: ctx.now, text: `Subject: ${d.subject}\n\n${d.body}` };
    done.push(d.key);
  }
  ctx.save();
  writeSafely(path.join(ctx.outDir, "review.md"), reviewPage(ctx));
  return done;
}

const campaignOwner = ctx => ctx.campaign.sender.owner;

// ---------- 3. send: every rule is checked again for every message ----------
export async function send(ctx) {
  const { state, sending, now, campaign } = ctx;
  const sender = await ctx.getSender();
  const sent = [], waiting = [];
  if (halted(ctx)) return { sent, waiting, stopped: halted(ctx) };
  if (legalProblem(ctx)) return { sent, waiting, stopped: legalProblem(ctx) };
  // People say no between the yes and the send. So the inbox and the front door are read here, every time.
  const shut = await lookFirst(ctx) || halted(ctx) || holdsAll(ctx); if (shut) return { sent, waiting, stopped: shut };
  await settle(ctx, sender);

  const today = Object.values(state.sends).filter(s => s.status !== "not sent" && day(s.planned) === day(now));
  let count = today.length;
  const boxes = mailboxes(ctx), repOf = id => state.contacts[id]?.rep, perRep = {}; for (const s of today) perRep[repOf(s.contact_id)] = (perRep[repOf(s.contact_id)] || 0) + 1;
  const perDomain = {}; for (const s of today) perDomain[domainOf(s.to)] = (perDomain[domainOf(s.to)] || 0) + 1;
  const { window: w, minutes_between: gap } = sending;
  let next = Math.max(minutes(now.slice(11)), minutes(w.start), ...today.map(s => minutes(s.planned.slice(11)) + gap));

  // Follow-ups first, so a promise already started is finished before a new one begins.
  const queue = Object.values(state.drafts).filter(d => !state.sends[d.key] || state.sends[d.key].status === "not sent").sort((a, b) => b.step - a.step || a.key.localeCompare(b.key));
  for (const d of queue) {
    const c = state.contacts[d.contact_id];
    const taken = c ? await crmProblem(ctx, d.to, d.account) : ""; // Somebody may have bought, or asked to be left alone, since the yes.
    const why = blocker();
    if (why) { waiting.push({ key: d.key, contact_id: d.contact_id, step: d.step_id, why }); continue; }
    const planned = `${day(now)}T${hhmm(next)}`;
    let r;
    try {
      const past = await goesOut(ctx, { kind: d.step_id, id: d.contact_id, to: d.to, also: blocker }, async () => {
        // Write the intention first. If the computer dies after the send, this line says "find out", not "send again".
        state.sends[d.key] = { contact_id: d.contact_id, step: d.step, to: d.to, status: "started", planned, hash: d.hash };
        ctx.save();
        return sender.send({ key: d.key, campaign: campaign.id, from: ctx.team.reps.find(r => r.id === d.rep).from, to: d.to, subject: d.subject, body: d.body, planned });
      });
      if (past.held) { waiting.push({ key: d.key, contact_id: d.contact_id, step: d.step_id, why: past.held }); if (past.everyone) return { sent, waiting, stopped: past.held }; continue; }
      r = past.result;
    } catch (e) {
      if (e instanceof InputError) { delete state.sends[d.key]; ctx.save(); throw e; }
      waiting.push({ key: d.key, contact_id: d.contact_id, step: d.step_id, why: `Sender failed (${e.message}). Checked on the next run, not sent twice` });
      return { sent, waiting, stopped: "The sender failed, so the run stopped." };
    }
    Object.assign(state.sends[d.key], { status: "sent", provider_id: r.provider_id });
    ctx.save();
    verdict(ctx, { lane: "cold emails", item: d.key, verdict: "same", contact_id: d.contact_id, sent_at: planned }); ctx.save();
    await ctx.crm.addActivity(d.to, { key: d.key, type: "email", at: planned, detail: d.step_id });
    sent.push({ key: d.key, to: d.to, step: d.step_id, planned });
    count++; perRep[d.rep] = (perRep[d.rep] || 0) + 1; perDomain[domainOf(d.to)] = (perDomain[domainOf(d.to)] || 0) + 1; next += gap;

    function blocker() {
      if (!c || c.stage !== "ready") return c ? c.reason : "No longer on the list";
      const no = off(ctx, { ...c, email: d.to }); if (no) return sayOff(no);
      if (taken) return taken.replace(/^Already/, "Now");
      if (d.hash !== hash(d)) return "Text was changed after it was checked";
      const yes = state.approvals[d.key];
      if (!yes || yes.hash !== d.hash) return "Not approved";
      if (tooOld(yes.at, now, campaign.approval_good_for_days)) return `The yes is from ${day(yes.at)}, and it lasts ${campaign.approval_good_for_days} days. Read it again`;
      const stale = d.step === 0 && factProblem(ctx, d.account); if (stale) return stale;
      const weak = [...checkCopy(d, { step: d.step, account: d.account, campaign, sequence: ctx.sequence }), ...subjectProblem(d.subject, ctx.barFor({ account: d.account, values: d.values })), ...misses(grade(d.body, d.step ? "follow-up" : "first", ctx.barFor({ account: d.account, values: d.values })))]; if (weak.length) return `Copy: ${weak.join("; ")}`;
      if (c.wait_until && day(now) < c.wait_until) return `Waiting until ${c.wait_until}`;
      if (d.step > 0) {
        const prev = Object.values(state.sends).find(s => s.contact_id === d.contact_id && s.step === d.step - 1 && s.status === "sent");
        if (!prev) return "Earlier message has not gone out";
        const due = addDays(prev.planned, ctx.sequence.steps[d.step].wait_days);
        if (day(now) < due) return `Due ${due}`;
      }
      const near = Object.values(state.touches).find(t => t.contact_id === d.contact_id && t.kind !== "visit" && daysBetween(t.done_at, now) < ctx.sequence.days_between_written_touches);
      if (near) return `They got a LinkedIn ${near.kind} today`;
      if (!w.days.includes(weekday(now))) return `No sending on ${weekday(now)}`;
      if (!boxes[d.rep].ok) return `${ctx.repName(d.rep)}'s mailbox is stopped. ${boxes[d.rep].why}`;
      if ((perRep[d.rep] || 0) >= boxes[d.rep].allow) return `${ctx.repName(d.rep)}'s mailbox is at its limit of ${boxes[d.rep].allow} today`;
      if (count >= sending.daily_cap) return `Daily limit of ${sending.daily_cap} reached`;
      if ((perDomain[domainOf(d.to)] || 0) >= sending.daily_cap_per_domain) return "Limit for this company reached today";
      if (next >= minutes(w.end)) return `Outside sending hours (${w.start} to ${w.end})`;
      return null;
    }
  }
  return { sent, waiting, stopped: null };
}

// Any message left at "started" is looked up with the sender before anything else happens.
async function settle(ctx, sender) {
  const out = [];
  for (const [key, s] of Object.entries(ctx.state.sends)) {
    if (s.status !== "started" && s.status !== "unknown") continue;
    const r = await sender.lookup(key);
    s.status = r.status === "sent" ? "sent" : r.status === "not sent" ? "not sent" : "unknown";
    if (r.provider_id) s.provider_id = r.provider_id;
    out.push({ key, status: s.status });
    ctx.save();
    if (s.status === "sent") await ctx.crm.addActivity(s.to, { key, type: "email", at: s.planned, detail: ctx.sequence.steps[s.step].id });
  }
  return out;
}

// ---------- 4. replies are read in inbox.mjs, before anything goes out ----------
export { replies };

export function unpause(ctx, by) {
  by = person(ctx, by, "is restarting");
  const was = ctx.state.paused; ctx.state.paused = null;
  (ctx.state.restarts ||= []).push({ by, at: ctx.now, was }); ctx.save();
  return was;
}

// ---------- 5. reconcile: do our three records agree? ----------
export async function reconcile(ctx) {
  const { state } = ctx, sender = await ctx.getSender(), problems = [];
  const settled = await settle(ctx, sender);
  const answers = new Set(await (await ctx.getReplySender()).list()), told = Object.entries(state.answers).filter(([, a]) => a.provider_id);
  for (const [id] of told) if (!answers.has(`${ctx.campaign.id}.answer.${id}`)) problems.push(`Answer to ${id}: our record says sent, the sender has no copy`);
  for (const m of Object.values(state.meetings)) if (!(await ctx.calendar.get(m.record))) problems.push(`${m.contact_id}: marked as booked, but the calendar has no record ${m.record}`);
  const sends = Object.entries(state.sends).filter(([, s]) => s.status === "sent");
  const provider = new Set(await sender.list()), crm = await ctx.crm.all();
  const inCrm = new Set(crm.flatMap(r => r.activities.map(a => a.key)));
  for (const [key, s] of sends) {
    if (!provider.has(key)) problems.push(`${key}: our record says sent, the sender has no copy`);
    if (!inCrm.has(key)) problems.push(`${key}: sent, but missing from the CRM`);
    const c = state.contacts[s.contact_id], early = state.suppression.filter(x => x.added_on < day(s.planned) || ["cleared", "settled"].includes(x.type));
    if (offLimits(early, { ...(c ? whoOf(ctx, c) : {}), email: s.to })?.how === "no") problems.push(`${key}: sent after ${s.to} was added to the do-not-contact list`);
  }
  for (const key of provider) if (state.sends[key]?.status !== "sent") problems.push(`${key}: the sender has it, our record does not`);
  for (const [key, s] of Object.entries(state.sends)) if (s.status === "unknown") problems.push(`${key}: nobody can say whether this went out. Check by hand`);
  for (const e of Object.values(state.events)) if (!inCrm.has(`event.${e.id}`)) problems.push(`Reply ${e.id} is missing from the CRM`);
  const emails = crm.map(r => normal(r.email));
  if (new Set(emails).size !== emails.length) problems.push("The CRM has the same address twice");
  return { checked: { sent: sends.length, sender: provider.size, crm: crm.length, replies: Object.keys(state.events).length }, settled, problems };
}

// ---------- 6. report ----------
export function report(ctx) {
  const { state } = ctx, cs = Object.values(state.contacts), as = Object.values(state.accounts), sends = Object.values(state.sends).filter(s => s.status === "sent"), ev = Object.values(state.events);
  const people = new Set(sends.map(s => s.contact_id)).size, human = ev.filter(e => !["bounce", "auto-reply"].includes(e.kind)), k = n => ev.filter(e => e.kind === n).length;
  const here = to => Object.values(state.deals).filter(d => STAGES.indexOf(d.stage) >= STAGES.indexOf(to)).length, all = ended(ctx), money = costs(ctx, all), usd = n => n === null ? "not known yet" : `$${Math.round(n)}`;
  const every = [...ev, ...Object.values(state.unmatched)], refused = every.filter(e => e.kind === "no").length, spam = every.filter(e => e.kind === "complaint").length;
  const funnel = [["Calls held", here("Call held")], ["People written to", people], ["Customers won", here("Customer")], ["Said no", refused], ["Marked us as spam", spam], ["Bounced", k("bounce")], ["People who replied", new Set(human.map(e => e.email)).size], ["Want to talk", k("wants to talk")], ["Questions or doubts", k("question or doubt")], ["Messages written to the outbox or sent", sends.length], ["Accounts looked at", as.length], ["Accounts that fit", as.filter(a => a.decision === "pass").length], ["Contacts looked at", cs.length]];
  const L = [`# Report: ${state.campaign}`, "", `As of ${ctx.now}. Mode: ${ctx.sending.mode}.`, "", `**${funnel[0][1]} call${funnel[0][1] === 1 ? "" : "s"} held, from ${people} people written to. ${funnel[2][1]} became a customer. ${refused} said no, and ${spam} marked us as spam.**`, "", `One held call costs ${usd(money.a_call)}, counting tools and people's hours over ${all.calls} calls, last season's included. One customer is worth ${usd(money.worth)}, and winning one costs ${usd(money.a_customer)}.`, "", "| This campaign | Count |", "| --- | ---: |", ...funnel.map(([a, b]) => `| ${a} | ${b} |`), "",
    people < 100 ? `${people} people is too few to compare messages or to call any percentage a rate. Read the replies instead.` : `Replies per person written to: ${(100 * new Set(human.map(e => e.email)).size / people).toFixed(1)}%.`, "",
    "## For a person to do", "", ...list(every.filter(e => e.person && state.answers[e.id]?.status !== "done").map(e => `${e.email}: ${e.kind}. ${e.next}`)), "",
    "## Ask for an introduction", "", ...list(as.filter(a => a.known).map(a => `${a.name}: ${a.known} knows somebody there. Ask ${a.known} first.`)), "",
    "## Why people were not written to", "", ...list(cs.filter(c => ["hold", "stop"].includes(c.stage)).map(c => `${c.id} ${c.name}, ${c.company}: ${c.stage}. ${c.reason}`)), "",
    "## Accounts", "", "| Account | Known to us? | Decision | Why |", "| --- | --- | --- | --- |", ...as.map(a => `| ${a.name.replaceAll("|", "/")} | ${a.known || "not known"} | ${a.decision} | ${a.reason} |`), ""];
  writeSafely(path.join(ctx.outDir, "report.md"), L.join("\n"));
  return { funnel, people };
}
const list = a => a.length ? a.map(x => `- ${x}`) : ["- Nothing."];
