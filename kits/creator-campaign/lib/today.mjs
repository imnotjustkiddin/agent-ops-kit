// What a person has to do on a given day, and what's late. Late counts as broken, even when nobody noticed.
import { addDays, cents, usd, nameOf, mayPost, disclosure, readyToPay, wrongDue, dueBy, reading, hired } from "./chain.mjs";
import { partOf, saysYes, hide } from "./trust.mjs";
import { card, lane, record, limitCards } from "./spine.mjs";

export function todayList(c, day) {
  const late = [], due = [], wait = [], who = (id) => nameOf(c, id), soon = (d) => d && d <= addDays(day, 7);
  const put = (list, id, title, why, reserved = true) => list.push(card({ id, kind: list === late ? "problem" : "approve", title, why, recommend: "do it", expires: addDays(day, 1), reserved }));
  for (const a of c.approvals) if (!a.decision && a.due_back) put(a.due_back < day ? late : due, a.id, `Answer ${who(a.creator_id)} about ${a.id}`, `${a.piece}. You promised an answer by ${a.due_back}.`);
  for (const p of c.posts) {
    const cutDue = p.draft_due || (p.due && addDays(p.due, -7)); if (!p.posted && cutDue < day && !c.approvals.some((a) => a.post_id === p.post_id && partOf(a) === "video")) put(late, `${p.post_id}-draft`, `No draft yet for ${p.post_id}, from ${who(p.creator_id)}`, `It was due on ${cutDue}${p.draft_due ? "" : ", a week before the post"}. Ask how it's going, and whether the date still works.`);
    const title = `${p.post_id}, ${who(p.creator_id)}'s video`, yes = c.approvals.find((a) => a.id === p.approval_id);
    if (!p.posted) { const no = mayPost(c, p); if (p.due < day) put(late, p.post_id, `${title} is late`, `It was due on ${p.due}. ${no || "It's approved."}`); else if (no) { if (p.due <= addDays(day, 14)) wait.push(`${title} is due on ${p.due} and can't go up yet. ${no}`); } else if (soon(p.due)) put(due, p.post_id, `${title} goes up ${p.due === day ? "today" : `on ${p.due}`}`, `It's approved: version ${yes.version}, fingerprint ${yes.fingerprint}, and no other file. ${yes.reviewer} said yes as it is${yes.reason ? `, and wrote: "${hide(yes.reason)}"` : ""}. Check the label as soon as it's live.`); }
    else for (const no of disclosure(p, c)) put(late, `${p.post_id}-label`, `${p.post_id} has a label problem`, `${no[0].toUpperCase()}${no.slice(1)}. ${/in a checked fact/.test(no) ? "The creator doesn't have to do anything." : "Call the creator now, and save a screenshot first."}`);
  }
  for (const y of c.payouts) if (!y.paid_on) { const no = readyToPay(c, y), by = (wrongDue(c, y) && dueBy(c, y).to) || y.due, dim = dueBy(c, y)?.unclear, what = `${usd(cents(y.amount))} to ${who(y.creator_id)}`; if (no && by && by < day) put(late, `${y.pay_id}-held`, `${y.pay_id} is late and on hold`, `${what} was due by ${by}. ${no[0].toUpperCase()}${no.slice(1)} Tell the creator today what's holding it up.`); else if (no) wait.push(`${y.pay_id}, ${what}: not yet. ${no}`); else put(y.due < day ? late : due, y.pay_id, `Pay ${what}`, `${y.for}. The work is done, and it's due by ${y.due}. ${dim ? "I can't match that day to pay_plan, so read the signed deal first. " : ""}A person pays, then writes the date in the sheet.`); }
  for (const r of c.results) if (r.date && r.date < day && r.check_ins === "") put(late, `W${r.week}`, `The count for ${r.date} is missing`, "Don't fill in last week's number. Ask whoever does the counting.");
  const counted = c.results.filter((r) => r.check_ins !== "" && r.date <= day), half = counted.at(-1); if (c.stop.week && half && Number(half.week) === c.stop.week && Number(half.check_ins) < c.stop.under) put(late, "STOP-LINE", `Week ${half.week} is under your stop line`, `${half.check_ins} came, and you agreed that under ${c.stop.under} means a change. Open the measurement plan and do what it says. Pause the ads until you have.`);
  if (c.posts.some((p) => p.posted)) for (const about of ["ALL", ...hired(c).map((r) => r.creator_id)]) for (const n of [7, 30]) { const first = c.posts.filter((p) => p.posted && (about === "ALL" || p.creator_id === about)).map((p) => p.posted).sort()[0]; if (first && addDays(first, n) <= day && reading(c, about, n) && !c.readings.some((r) => r.about === about && Number(r.day) === n && r.check_ins)) put(late, `R-${about}-${n}`, `Take the day ${n} reading for ${about === "ALL" ? "everyone" : who(about)}`, `It was due on ${addDays(first, n)}.`); }
  for (const d of c.decisions) if (!d.decided_on) put(d.decide_by < day ? late : due, d.id, `Decide: ${d.decision} ${d.about === "ADS" ? "the ads" : who(d.about)}`, `${d.because}. By ${d.decide_by}.`);
  const rank = (x) => (/-label$/.test(x.id) ? 0 : x.id === "STOP-LINE" ? 1 : 2); late.sort((a, b) => rank(a) - rank(b)); // worst first
  const { show, wait: more } = limitCards([...late, ...due], 5);
  return { late, due, wait, show, more };
}

/** How many videos in a row were right the first time. It's a fair thing to know, and it never removes the check. */
export function firstCuts(c) {
  let l = lane("first cuts", { reserved: true });
  const seen = new Set();
  for (const a of c.approvals) { if (partOf(a) !== "video") continue; const k = a.post_id || `${a.creator_id}|${a.piece.replace(/ (rough cut|final)$/i, "")}`; if (seen.has(k) || !a.decision) continue; seen.add(k); l = record(l, { item: a.id, verdict: saysYes(a) ? "same" : /^no$/i.test(a.facts_right) || /^no$/i.test(a.disclosure_right) ? "unsafe" : "edited", at: a.received }); }
  return l;
}
