// Refund limits, enforced here and nowhere else. Nothing a customer writes and nothing a model says
// can change an amount: every number comes from orders.csv, policy.json and the refund log.
// Money is counted in cents, because computers make small errors with decimals like 0.1 + 0.2.

import fs from "node:fs";
import path from "node:path";
import { readCsv, toCsv } from "./csv.mjs";

export const cents = (value) => {
  const s = String(value ?? "").trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`"${value}" isn't an amount I can read. Write it like 24.00.`);
  return Math.round(Number(s) * 100);
};
export const dollars = (c) => (c / 100).toFixed(2);

export function readDay(s, what = "date") {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== s) throw new Error(`The ${what} "${s}" isn't a date I can read. Write it like 2026-12-24.`);
  return d;
}
const daysBetween = (from, to, what) => Math.round((readDay(to) - readDay(from, what)) / 86400000);

export const RANK = ["front_desk", "manager", "owner"];
export const whoCanApprove = (amount, policy) => RANK.find((r) => amount <= policy.limits[r] * 100) || null;

export function leftToRefund(order, log = []) {
  const logged = log.filter((r) => r.order_id === order.order_id).reduce((n, r) => n + cents(r.amount), 0);
  return Math.max(0, cents(order.paid) - cents(order.refunded || "0") - logged);
}

// What may be offered for this order, and who may say yes. "up_to" is a ceiling, not a suggestion.
export function refundOptions({ order, from, today, policy, log = [] }) {
  const result = (status, approver, why, up_to = 0, where = "") => ({ status, approver, why, up_to, where });
  if (!order) return result("ask_for_order", "front_desk", "No order number that matches our records.");
  if (from.trim().toLowerCase() !== order.email.trim().toLowerCase()) return result("check_who", "manager", "The email isn't the one on the order.");
  const left = leftToRefund(order, log);
  if (left === 0) return result("already_refunded", "manager", "This order has been refunded in full.");
  // Limits are per order, so money already refunded counts. Two halves can't add up to a way round.
  const approver = whoCanApprove(cents(order.paid), policy);
  if (!approver) return result("over_every_limit", "owner", "The amount is above every limit in policy.json.");
  if (!order.shipped_on) return result("propose", approver, "Not shipped yet.", left, "not shipped");
  if (!order.delivered_on) {
    const days = daysBetween(order.shipped_on, today, "shipped_on date");
    if (days <= policy.late_after_days) return result("too_soon", "front_desk", `Shipped ${days} days ago. Late means more than ${policy.late_after_days}.`);
    return result("propose", approver, `Shipped ${days} days ago and not delivered.`, left, "late");
  }
  const days = daysBetween(order.delivered_on, today, "delivered_on date");
  if (days > policy.refund_window_days) return result("outside_window", "manager", `Delivered ${days} days ago. The window is ${policy.refund_window_days}.`);
  return result("propose", approver, `Delivered ${days} days ago, inside the window.`, left);
}

// One list of refunds for each desk, kept beside its own files. It doesn't move when the results are saved somewhere else,
// because a second list would forget what was paid and start the day's total again. The older place is still read.
const LOG = ["date", "message_id", "order_id", "amount", "role", "approved_by", "items"];
export function readLedger(folder) {
  const rows = [path.join(folder, "out", "refunds.csv"), path.join(folder, "refunds.csv")].filter((p) => fs.existsSync(p)).flatMap((p) => readCsv(p, LOG.slice(0, 5)));
  return [...new Map(rows.map((r) => [r.message_id, r])).values()];
}
export function writeLedger(folder, log) { const p = path.join(folder, "refunds.csv"); fs.writeFileSync(`${p}.new`, toCsv(log, LOG)); fs.renameSync(`${p}.new`, p); return p; }

const SHIPPING = /ship|post|deliver|freight|courier|handling|carriage/i;
/** What they paid for shipping, if the order's items are listed. */
export const shippingOn = (order, lines = []) => lines.filter((l) => l.order_id === order.order_id && SHIPPING.test(l.item)).reduce((n, l) => n + cents(l.paid), 0);
const itemsIn = (row) => String(row.items || "").split(";").map((x) => x.trim()).filter(Boolean);

// Part of an order comes back: add up what was paid for those items, from the order record. Returns the steps too.
// An item that has been paid back is taken off the list first, so nobody is paid for the same mug twice.
export function sumFor(order, lines, items, log = []) {
  const mine = lines.filter((l) => l.order_id === order.order_id), left = [...mine], took = [], gone = [], find = (name) => left.findIndex((l) => l.item.toLowerCase() === name.trim().toLowerCase());
  for (const row of log.filter((r) => r.order_id === order.order_id)) for (const name of itemsIn(row)) { const i = find(name); if (i >= 0) left.splice(i, 1); gone.push(`${name} on ${row.date} for ${row.message_id}`); }
  for (const name of items) {
    const i = find(name);
    if (i < 0 && gone.some((g) => g.toLowerCase().startsWith(`${name.trim().toLowerCase()} on `))) throw new Error(`"${name}" has been refunded already: ${gone.join(", ")}.`);
    if (i < 0) throw new Error(`"${name}" isn't on ${order.order_id}. It has: ${mine.map((l) => l.item).join(", ")}.`);
    took.push(...left.splice(i, 1));
  }
  return { total: took.reduce((n, l) => n + cents(l.paid), 0), steps: took.map((l) => `${l.item} $${dollars(cents(l.paid))}`).join(" + ") };
}

// The last gate before a refund is written down. It throws unless every rule holds.
// seen is what the approver reads on the shop's own order page now: {refunded: "0.00", dispute: "none"}. The kit can't
// look for itself, and a copy from this morning doesn't know about a refund made at lunch.
export function approveRefund({ message, order, kind, amount, as, name, today, policy, log = [], seen = {}, elsewhere = false, disputes = [], lines = [], items = [], reading = "", claims = 0 }) {
  const no = (why) => { throw new Error(`Refund refused. ${why}`); };
  if (!RANK.includes(as)) no(`--as must be one of: ${RANK.join(", ")}.`);
  if (!String(name ?? "").trim()) no("Say who approved it, with --name.");
  if (as !== "front_desk" && String(name).trim().toLowerCase() !== String(policy.people?.[as] ?? "").trim().toLowerCase()) no(`Only ${policy.people?.[as] || "a person named in policy.json"} can approve as ${as}.`);
  const want = cents(amount);
  if (want === 0) no("The amount is zero.");
  if (!order) no("There's no matching order.");
  if (log.some((r) => r.message_id === message.id)) no(`Message ${message.id} already has a refund in the log.`);
  if (!["none", "open", "closed"].includes(seen.dispute) || !String(seen.refunded ?? "").trim()) no("Open the order in your shop first. Say what it shows as already refunded, and whether a bank dispute is none, open or closed.");
  if (seen.dispute === "open") no("A bank dispute is open on this order. The bank may already be sending the money back, so a refund could pay twice. Answer the dispute first.");
  if (seen.dispute === "none" && disputes.length) no(`The order page shows no dispute, but ${disputes.join(" and ")} mentions the bank. Find out first. If it's over, say the dispute is closed.`);
  const known = cents(order.paid) - leftToRefund(order, log), shop = cents(seen.refunded);
  if (shop > known) no(`The shop shows $${dollars(shop)} already refunded and our record says $${dollars(known)}. Someone has paid some of it back. Update the record first.`);
  const left = leftToRefund(order, log);
  if (want > left) no(`Only $${dollars(left)} is left on ${order.order_id}.`);
  const total = cents(order.paid) - left + want;
  if (total > policy.limits[as] * 100) no(`That makes $${dollars(total)} on ${order.order_id}, over the ${as} limit of $${dollars(policy.limits[as] * 100)} for one order.`);
  if ((kind === "safety" || kind === "legal") && as !== "owner") no(`A ${kind} message needs the owner.`);
  if (kind === "account" && as === "front_desk") no("An account message needs the manager.");
  if (kind === "delivery" && order.delivered_on && as === "front_desk") no("Tracking says it was delivered. The manager looks into that one.");
  if (elsewhere && as === "front_desk") no("They want it sent somewhere new, or someone else is involved. The manager checks who they are.");
  if (!["fine", "late"].includes(reading) && as === "front_desk") no("Nobody has read this message and called it fine, so I can't tell where they want the money to go, or if anyone was hurt. Have it read first, or ask the manager.");
  if (claims > 3 && as === "front_desk") no(`This buyer has made ${claims} claims in 90 days. The manager decides, with a photo. Don't mention the count to them.`);
  const parts = lines.filter((l) => l.order_id === order.order_id);
  if (parts.length > 1) {
    if (!items.length) no(`${order.order_id} has ${parts.length} items: ${parts.map((l) => l.item).join(", ")}. Say which ones this refund is for.`);
    let sum; try { sum = sumFor(order, lines, items, log); } catch (e) { no(e.message); }
    if (sum.total !== want) no(`${sum.steps} is $${dollars(sum.total)}, and you asked for $${dollars(want)}.`);
    // Our policy keeps the shipping when they changed their mind. It goes back when we got it wrong or it never came.
    if (items.some((x) => SHIPPING.test(x)) && kind !== "damaged" && kind !== "delivery" && order.delivered_on && as !== "owner") no("Shipping isn't paid back when they changed their mind. If this was our mistake, the owner can say so.");
  }
  // A second refund on one order is how the same thing gets paid twice.
  const before = log.filter((r) => r.order_id === order.order_id);
  if ((before.length || cents(order.refunded || "0") > 0) && as === "front_desk") no(`${order.order_id} has had a refund already${before.length ? `: ${before.map((r) => `$${r.amount} on ${r.date} for ${r.message_id}`).join(", ")}` : ""}. The manager checks this isn't the same one again.`);
  const options = refundOptions({ order, from: message.from, today, policy, log });
  if (options.status !== "propose" && as === "front_desk") no(`${options.why} The front desk can't approve this one.`);
  const most = policy[`${as}_daily_total`], who = as === "front_desk" ? "The front desk" : name;
  if (!(most > 0)) no(`policy.json has no ${as}_daily_total, so there's no limit to check against.`);
  const spent = log.filter((r) => r.date === today && r.role === as).reduce((n, r) => n + cents(r.amount), 0);
  if (spent + want > most * 100) no(`${who} has approved $${dollars(spent)} today. The daily total is $${dollars(most * 100)}.`);
  return { date: today, message_id: message.id, order_id: order.order_id, amount: dollars(want), role: as, approved_by: name, items: items.join("; ") };
}
