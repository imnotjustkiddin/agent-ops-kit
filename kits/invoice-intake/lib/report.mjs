// The month's close on one page. Every number here is in a file you can open.
import { page, esc, tag, table } from "./page.mjs";
import { dollars } from "./money.mjs";
import { monthName, ladder, sortLines, changedSinceClose } from "./books.mjs";
import { may } from "./spine.mjs";

const usd = (c) => `${c < 0 ? "-" : ""}$${dollars(Math.abs(c)).replace(/\B(?=(\d{3})+(?=\.))/g, ",")}`;
const nice = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");

export function report({ b, month, check, late, soon, asks }) {
  const c = b.closes.find((x) => x.month === month), name = monthName(month), moved = changedSinceClose(b).includes(month), who = (id) => esc(b.payees.find((p) => p.supplier_id === id)?.name || id);
  const lines = check.lines, out = [];
  out.push(`<h1>${name} ${moved ? "was closed, and has changed since" : c ? "is closed" : "is still open"}</h1><p class="lead">${esc(b.start.company)}. ${moved ? `Closed by ${esc(c.by)} on ${nice(c.closed_on)}. Somebody has edited the bank file, a payment or a balance after that. Find out who.` : c ? `Closed by ${esc(c.by)} on ${nice(c.closed_on)}. Every line at the bank has a reason.` : `${check.stop.length} ${check.stop.length === 1 ? "thing" : "things"} to settle first.`}</p>`);

  if (check.closing !== undefined) out.push(`<section><h2>Do the books agree with the bank?</h2><div class="nums"><div><b>${usd(check.closing)}</b><span>The bank's statement ends at</span></div><div><b>${usd(-check.waiting)}</b><span>Paid, and not at the bank yet</span></div><div><b>${usd(check.booksEnd)}</b><span>Our own books end at</span></div><div class="hot"><b>${check.stop.length ? "Not yet" : usd(check.left)}</b><span>Left unexplained</span></div></div>${check.uncleared.map((p) => `<p class="dim">${esc(p.pay_id)}, ${who(p.supplier_id)}, ${usd(Math.round(p.amount * 100))}: ${p.reason ? `"${esc(p.reason.why)}" (${esc(p.reason.by)})` : "nobody has said why."}</p>`).join("")}${check.stop.length ? `<ul>${check.stop.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}</section>`);

  const paidLines = lines.filter((l) => l.pay), chain = [...paidLines.flatMap((l) => (l.pays || [l.pay]).map((p) => ({ p, l }))), ...check.uncleared.map((p) => ({ p }))];
  if (chain.length) out.push(`<section><h2>Follow one bill all the way</h2><p class="dim">The id a message got on the day it arrived is still on it at the bank.</p>${table(["Bill", "Supplier and number", "Yes from", "Paid by", "Bank line", "Amount"], chain.map(({ p, l }) => { const bill = b.bills.find((x) => x.item === p.item) || {}; return [`<span class="id">${esc(p.item)}</span>`, `${who(p.supplier_id)}<br><span class="dim">${esc(p.invoice_no)}</span>`, `${esc(bill.approved_by)}<br><span class="dim">${nice(bill.approved_on)}</span>`, `${esc(p.paid_by)}<br><span class="dim">${nice(p.paid_on)}</span>`, l ? `<span class="id">${esc(l.id)}</span><br><span class="dim">${nice(l.date)}</span>` : tag("mid", "on its way"), usd(Math.round(p.amount * 100))]; }), [5])}</section>`);

  const groups = {}; for (const l of lines) { const k = l.category || "UNKNOWN"; groups[k] = (groups[k] || 0) + l.amount - (l.rest?.cents || 0); if (l.rest) groups[l.rest.category] = (groups[l.rest.category] || 0) + l.rest.cents; }
  const sorted = Object.entries(groups).sort((x, y) => (y[1] > 0) - (x[1] > 0) || Math.abs(y[1]) - Math.abs(x[1])), top = Math.max(1, ...sorted.map(([, v]) => Math.abs(v)));
  if (sorted.length) out.push(`<section><h2>What moved, by category</h2><p class="dim">When it reached the bank. Green came in, blue went out. A category comes from your map or from a person.</p>${sorted.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i class="${v > 0 ? "in" : ""}" style="width:${((Math.abs(v) / top) * 100).toFixed(1)}%"></i><span class="n">${usd(v)}</span></div>`).join("")}</section>`);

  const taught = b.answers.filter((a) => a.makes_rule === "yes"), used = lines.filter((l) => l.taught), l = ladder(b);
  out.push(`<div class="two"><section><h2>What it learned</h2>${taught.length ? `<ul>${taught.map((a) => { const n = sortLines(b, month).lines.filter((x) => x.taught === a.ref).length; return `<li>"${esc(a.bank_text)}" is ${a.kind === "payee" ? who(a.value) : esc(a.value)}. <span class="dim">${esc(a.by)}, ${nice(a.on)}. Used ${n} ${n === 1 ? "time" : "times"} since.</span></li>`; }).join("")}</ul>` : "<p>Nobody has corrected it yet.</p>"}<p class="dim">${used.length} ${used.length === 1 ? "question" : "questions"} it didn't have to ask this month.</p></section><section><h2>Can it work with less checking?</h2><p><b>${may(l, "next").go === "ask" ? "Not yet." : "Yes, with spot checks."}</b> ${esc(may(l, "next").why)}</p><p class="dim">This counts bank lines sorted right, in months that tied. One correction starts it again from zero. Approving, paying and bank details always go to a person.</p></section></div>`);

  const next = soon.rows.filter((r) => r.tier !== "");
  out.push(`<section><h2>Due soon</h2>${next.length ? table(["Due", "What", "Who", "Amount", ""], next.map((r) => [nice(r.due), esc(r.what), esc(r.who), r.amount ? usd(Math.round(r.amount * 100)) : '<span class="dim">not known yet</span>', r.tier === "late" ? tag("bad", `${-r.days} ${r.days === -1 ? "day" : "days"} late`) : tag(r.tier === 1 ? "bad" : r.tier === 7 ? "mid" : "ok", r.days === 0 ? "today" : r.days === 1 ? "tomorrow" : `${r.days} days`)]), [3]) : "<p>Nothing in the next three weeks.</p>"}${soon.unknown.map((u) => `<p class="dim">${esc(u)}</p>`).join("")}</section>`);

  const day = b.snapshots.at(-1)?.date, snap = b.snapshots.filter((s) => s.date === day), blind = snap.filter((s) => s.state === "unread");
  out.push(`<div class="two">${snap.length ? `<section><h2>Balances on ${nice(day)}</h2>${table(["Source", "Amount"], snap.map((s) => [`${esc(s.source)}${s.state === "unread" ? `<br><span class="dim">${esc(s.why)}</span>` : ""}`, s.state === "read" ? usd(Math.round(s.amount * 100)) : tag("bad", "unread")]), [1])}<p class="dim">${blind.length ? "No total. I won't add an old number to new ones." : ""}</p></section>` : ""}<section><h2>Did everything run?</h2>${late.length ? `<ul>${late.map((a) => `<li>${tag("bad", "late")} ${esc(a.why)}</li>`).join("")}</ul>` : `<p>${tag("ok", "yes")} Every job ran on time.</p>`}</section></div>`);

  if (asks.show.length) out.push(`<section><h2>Waiting for a person</h2><p class="dim">${asks.show.length} now${asks.wait.length ? `, and ${asks.wait.length} more held back. You answered ${asks.closed} last week, so you see up to ${asks.closed + 5}` : ""}. Problems always come first.</p>${table(["", "What", "Do this"], asks.show.map((k) => [k.kind === "problem" ? tag("bad", "problem") : tag("mid", "decide"), `<b>${esc(k.title)}</b><br><span class="dim">${esc(k.why)}</span>`, esc(k.recommend)]))}</section>`);
  out.push(`<footer>Made by the kit on ${nice(b.today)}, from files in its folder. It moved no money. Made up if you're running the sample.</footer>`);
  return page(`${name} close, ${b.start.company}`, out.join("\n"));
}
