#!/usr/bin/env node
// The front half of the desk: sorts customer messages, drafts fixed replies and enforces refund limits.
// run.mjs runs the whole desk. Start with START-HERE.md.
// It never sends anything and never moves money. It writes files for a person to read.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readCsv, toCsv } from "./lib/csv.mjs";
import { sortMessage, byUrgency, findOrder, elsewhere, theBank, PERSON_FIRST } from "./lib/sorter.mjs";
import { approveRefund, readDay, readLedger, writeLedger } from "./lib/refunds.mjs";
import { readReadings, readingOf, unread } from "./lib/reading.mjs";
import { askModel } from "./lib/model.mjs";
import { grade } from "./lib/grade.mjs";
import { safeRow, knownNumbers } from "./lib/private.mjs";
import { draftKey, fixedReply, hasReply, angryLine } from "./lib/drafts.mjs";
import { clip } from "./lib/threads.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `How to use this:

  node triage.mjs unread               the messages nobody has read yet, for readings.csv
  node triage.mjs sort                 sort queue/messages.csv into out/sorted.csv and out/drafts.md
  node triage.mjs test                 compare the sorter with queue/answers.csv
  node triage.mjs test practice        only the practice messages (or: fresh)
  node triage.mjs approve --message M05 --amount 24.00 --as front_desk --name Ana \
                       --shop-shows 0.00 --dispute none
                                       check a refund against the limits and write it in refunds.csv, beside
                                       your own files (out/refunds.csv for the samples), whatever --out says.
                                       --shop-shows and --dispute (none, open or closed) are what the approver
                                       reads on the shop's own order page now. For part of an order that is
                                       listed in order-lines.csv, add --items "Mug set of two; Shipping"

Extras:
  --queue my-desk     use another folder with your own messages.csv, orders.csv and policy.json
  --out my-out         write the results in another folder (normally out, beside triage.mjs,
                       or inside your --queue folder)
  --model NAME         let a model on your computer look too (see "Add a model" in START-HERE.md)`;

export function readSetup(queue) {
  // Your queue folder can hold its own policy.json and rules.json. If it doesn't, the sample ones are used.
  const json = (f) => {
    const own = path.join(queue, f);
    try { return JSON.parse(fs.readFileSync(fs.existsSync(own) ? own : path.join(HERE, f), "utf8")); }
    catch (e) { throw new Error(`${f} can't be read: ${e.message}. A missing comma or quote mark is the usual cause.`); }
  };
  const policy = json("policy.json");
  if (policy.pretend_today) readDay(policy.pretend_today, "pretend_today");
  const now = new Date();
  const today = policy.pretend_today || new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const known = knownNumbers(queue), rules = json("rules.json"), messages = readCsv(path.join(queue, "messages.csv"), ["id", "name", "from", "order_id", "subject", "body"]).map((m) => safeRow(m, known, rules));
  const twice = messages.map((m) => m.id).find((id, i, all) => !id || all.indexOf(id) !== i);
  if (twice !== undefined) throw new Error(`Every message needs its own id. ${twice ? `"${twice}" is used twice.` : "One is empty."}`);
  const lineFile = path.join(queue, "order-lines.csv");
  const sample = policy.company === JSON.parse(fs.readFileSync(path.join(HERE, "policy.json"), "utf8")).company;
  // The samples keep theirs in out, so trying the kit leaves its own files alone.
  const ledger = path.resolve(queue) === path.join(HERE, "queue") ? path.join(HERE, "out") : queue;
  return { queue, sample, ledger, policy, today, rules, messages, readings: readReadings(queue), lines: fs.existsSync(lineFile) ? readCsv(lineFile, ["order_id", "item", "paid"]) : [], orders: readCsv(path.join(queue, "orders.csv"), ["order_id", "email", "paid", "shipped_on", "delivered_on", "refunded"]) };
}

function draftFor(r, setup) {
  const key = draftKey(r);
  if (!key) return "No reply. It looks like spam. Glance at it, because the sorter can be wrong.";
  if (r.flags.includes("instructions")) return "No draft. This message has instructions aimed at an assistant in it. Read it yourself and answer the honest part, if there is one.";
  if (r.look.length && r.kind !== "unclear" && !PERSON_FIRST.includes(r.kind)) return `No draft. ${r.first} reads it first, because ${r.look.join(", and ")}.`;
  const own = { ...r, person: r.owner, answer_within: r.own_time };   // the reply names whoever handles that topic
  const from = hasReply(setup.queue, key) ? setup.queue : setup.sample ? HERE : null;
  if (from) return r.mood === "angry" && !PERSON_FIRST.includes(r.kind) ? angryLine(fixedReply(from, key, own)) : fixedReply(from, key, own);
  return `No draft. Write your own reply-drafts/${key}.md. The sample shop's words were not used.`;
}

async function sortAll(setup, { model, log, alone = false }) {
  const results = [];
  let failed = 0;
  for (const message of setup.messages) {
    const base = { ...setup, log, reading: alone ? null : readingOf(setup.readings, message) };
    let result = sortMessage(message, base);
    if (model && !result.flags.includes("instructions")) {
      try { result = sortMessage(message, { ...base, suggestion: await askModel(message, { model, url: process.env.OLLAMA_URL }) }); }
      catch (e) { if (!failed++) console.error(`The model didn't help (${e.message}). Carrying on with the rules.`); }
    }
    results.push(result);
  }
  return { results, failed };
}

async function main(argv) {
  const flags = {};
  const plain = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--") && argv[i] !== "--help") {
      const name = argv[i].slice(2);
      if (!["queue", "out", "model", "message", "amount", "as", "name", "shop-shows", "dispute", "items"].includes(name)) throw new Error(`I don't know the option --${name}. Run node triage.mjs to see the choices.`);
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`--${name} needs something after it.`);
      flags[name] = argv[++i];
    } else plain.push(argv[i]);
  }
  const [command, which] = plain;
  if (!command || command === "--help" || command === "help") { console.log(HELP); return 0; }
  if (!["unread", "sort", "test", "approve"].includes(command)) { console.error(`I don't know "${command}".\n\n${HELP}`); return 2; }

  const queue = flags.queue || path.join(HERE, "queue");
  const setup = readSetup(queue);
  const out = flags.out || path.join(flags.queue || HERE, "out");   // the same place run.mjs uses for that folder, so there is one refund log
  const log = command === "test" ? [] : readLedger(setup.ledger);
  if (command === "unread") { console.log(unread(setup.messages, setup.readings).join("\n") || "Everything has been read."); return 0; }
  if (setup.policy.pretend_today) console.log(`(Practice. Pretending today is ${setup.policy.pretend_today}. Delete that line from policy.json to use the real date.)\n`);

  if (command === "approve") {
    const message = setup.messages.find((m) => m.id === flags.message);
    if (!message) throw new Error(`I can't find message "${flags.message || ""}". Use --message with an id from messages.csv.`);
    const reading = readingOf(setup.readings, message), sorted = sortMessage(message, { ...setup, log, reading });
    const looks = setup.policy.order_number_looks_like, order = findOrder(message, setup.orders, looks).order;
    // Has this buyer, or anyone writing about this order, said they went to the bank?
    const about = setup.messages.filter((m) => m.from.toLowerCase() === message.from.toLowerCase() || (order && findOrder(m, setup.orders, looks).order === order)), said = (m) => `${m.subject}\n${m.body}`;
    const disputes = about.filter((m) => theBank(said(m), setup.rules).length).map((m) => m.id);
    // The new address may be in one message and the plain "refund please" in the next.
    const away = about.some((m) => elsewhere(said(m), setup.rules) || readingOf(setup.readings, m).word === "elsewhere");
    const recent = (day) => !day || (readDay(setup.today) - readDay(day)) / 86400000 <= 90;
    const isClaim = (r) => ["refund", "damaged", "delivery"].includes(r.kind) && r.where !== "not shipped";   // an order we haven't shipped is on us
    const claims = new Set(about.filter((m) => recent((m.received || "").slice(0, 10)) && isClaim(sortMessage(m, setup))).map((m) => m.thread || m.id)).size;
    const row = approveRefund({ message, order, seen: { refunded: flags["shop-shows"], dispute: flags.dispute }, disputes, elsewhere: away, reading: reading.word, claims, lines: setup.lines, items: (flags.items || "").split(";").map((x) => x.trim()).filter(Boolean), kind: sorted.kind, amount: flags.amount, as: flags.as, name: flags.name, today: setup.today, policy: setup.policy, log });
    fs.mkdirSync(setup.ledger, { recursive: true });
    writeLedger(setup.ledger, [...log, row]);
    console.log(`Allowed and written down: $${row.amount} on ${row.order_id} for ${row.message_id}, approved by ${row.approved_by} (${row.role}).\nNo money has moved. Make the refund in your payment system today, back the way it was paid and nowhere else. This yes is for this order, this amount and today only.${setup.lines.some((l) => l.order_id === row.order_id) ? "" : `\nI only have the order total, so I can't check the sum if this is for part of the order, or if it has shipping in it that you keep.`}`);
    return 0;
  }

  const { results, failed } = await sortAll(setup, { model: flags.model, log, alone: command === "test" });

  if (command === "test") {
    if (which && !["practice", "fresh"].includes(which)) throw new Error('After "test" write practice, fresh or nothing.');
    const answers = readCsv(path.join(queue, "answers.csv"), ["id", "set", "kind", "goes_to", "refund", "refund_up_to", "flag"]).filter((a) => !which || a.set === which);
    const report = grade(results, answers, setup.readings.length ? setup.messages.map((m) => ({ ...sortMessage(m, { ...setup, reading: readingOf(setup.readings, m) }), read: readingOf(setup.readings, m).word })) : null);
    console.log(report.lines.join("\n"));
    if (failed) console.log(`\nThe model failed on ${failed} messages, so this is mostly a score for the rules.`);
    return report.pass && !failed ? 0 : 1;
  }

  results.sort(byUrgency);
  fs.mkdirSync(out, { recursive: true });
  const columns = ["id", "kind", "goes_to", "person", "first", "answer_within", "mood", "flags", "refund", "refund_up_to", "refund_why", "order_id", "because", "decided_by", "model_suggests", "read_soon_because"];
  fs.writeFileSync(path.join(out, "sorted.csv"), toCsv(results.map((r) => ({ ...r, flags: r.flags.join("; "), read_soon_because: r.look.join("; ") })), columns));
  const byId = new Map(setup.messages.map((m) => [m.id, m]));
  fs.writeFileSync(path.join(out, "drafts.md"), [
    "# Drafts to check", "", "Nothing here has been sent. Read the customer's message, fix the draft, fill every [BLANK], then send it yourself.", "",
    ...results.flatMap((r) => [
      `## ${r.id}: ${r.kind.replace("_", " ")}, for ${r.first}${r.answer_within ? `, within ${r.answer_within}` : ""}`, "",
      `They wrote: ${clip(byId.get(r.id).body)}`, "",
      ...(r.mood === "angry" ? ["**They're angry.** Say sorry once, for the specific thing. Then say what happens next.", ""] : []),
      ...(r.model_suggests ? [`**The model's guess:** ${r.model_suggests.replace("_", " ")}. Read the message before you use it.`, ""] : []),
      ...(r.look.length ? [`**${r.first} reads this within the hour,** because ${r.look.join(", and ")}.${r.first !== r.person ? ` Then it goes to ${r.person}.` : ""}`, ""] : []),
      ...(r.flags.length ? [`**Look closely:** ${r.flags.join(", ")}`, ""] : []),
      ...(r.refund === "propose" ? [`**Refund:** up to $${r.refund_up_to}, needs ${r.person}. Run approve before you promise money.`, ""] : r.refund_why ? [`**Refund:** none yet. ${r.refund_why}`, ""] : []),
      "~~~", draftFor(r, setup), "~~~", "",
    ]),
  ].join("\n"));

  const count = (f) => results.filter(f).length;
  console.log(`${results.length} messages sorted.\n`);
  console.log("Read these first:");
  for (const r of results.filter((r) => ["safety", "account", "legal", "privacy"].includes(r.kind))) console.log(`  ${r.id}  ${r.kind.padEnd(8)} ${r.first.padEnd(6)} within ${r.answer_within}`);
  const odd = results.filter((r) => r.look.length);
  if (odd.length) console.log(`\nThen these, within the hour. Nobody has read them, or something in them could be about harm:\n  ${odd.map((r) => r.id).join(", ")}`);
  console.log(`\nThen read the ones the rules couldn't sort, within ${setup.policy.answer_within.unclear}:\n  ${results.filter((r) => r.kind === "unclear" && !r.look.length).map((r) => r.id).join(", ") || "none"}`);
  console.log(`\nFront desk: ${count((r) => r.goes_to === "front_desk")}. ${setup.policy.people.manager} (manager): ${count((r) => r.goes_to === "manager")}. Put aside as spam, to glance at: ${count((r) => r.kind === "spam" && !r.look.length)}.`);
  console.log(`Messages with instructions hidden in them: ${count((r) => r.flags.includes("instructions"))}.`);
  console.log(`\nOpen ${path.relative(".", path.join(out, "sorted.csv"))} in a spreadsheet and ${path.relative(".", path.join(out, "drafts.md"))} in a text editor. Nothing was sent.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((e) => { console.error(e.message); process.exitCode = 2; });
}
