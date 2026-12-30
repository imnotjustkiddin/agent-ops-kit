// Turns everything that needs a person into cards, and holds some back so the person isn't buried.
import { card, limitCards } from "./spine.mjs";
import { daysBetween, addDays, monthName } from "./books.mjs";

// The mail desk hands over codes, not a stranger's words. This is what each code means.
const WHY = {
  bank_change: ["The bank account on it isn't the one we have.", "Call the number in your supplier list.", true], lookalike: ["The sender looks like a supplier and isn't one.", "Don't reply. Call the real supplier.", true], instructions: ["It has words in it aimed at an AI assistant.", "Read it yourself, then call the supplier.", true],
  duplicate: ["We already have this bill.", "Don't enter it. See if the first one is paid."], total_wrong: ["The numbers on it don't add up.", "Ask for a corrected invoice."], missing: ["Something isn't on the page.", "Look at the page. If it isn't there, ask."],
  unread_words: ["It has words on it that nobody has checked.", "Read them. A checker settles it, and somebody else approves."], other_money: ["There's an amount on it that isn't in the total.", "Ask for a bill that shows only what's owed now."], other_paper: ["It isn't a bill to pay. It's a quote, a receipt or a paper like that.", "Don't enter it."], changed: ["It changed after somebody said yes.", "Don't pay it. Find out who changed what.", true], came_with: ["Another paper in the same message isn't settled.", "Open the mail desk's review. It names the paper and the next step."], aside_copy: ["It's like a bill somebody put aside.", "Read why that one was put aside. A checker says if this one is owed."], link: ["The bill may be behind a link.", "Don't click. Get it from the supplier's own site."],
  looks_same: ["It looks like a bill we already have, with a new number.", "Put the two side by side. A checker says if both are real."], shared_mail: ["It came from a mail service anybody can use.", "Call the supplier. Write their whole address in your list.", true], missing_bill: ["Their statement has a bill we don't.", "Ask them for a copy."],
  no_po: ["There's no order number.", "Ask who ordered it."], short_delivery: ["Billed for more than arrived.", "Ask whoever checked the delivery."],
};
export function asks(b, { late, soon, check }) {
  const cards = [], until = addDays(b.today, 7), who = (id) => b.payees.find((p) => p.supplier_id === id)?.name || "a sender we don't know";
  for (const a of late) cards.push(card({ id: `late-${a.job}`, kind: "problem", title: `${a.job[0].toUpperCase()}${a.job.slice(1)} is late`, why: a.why, recommend: "Find out why it stopped, then run it.", expires: b.today }));
  for (const r of soon.rows.filter((r) => ["late", 1].includes(r.tier) && !r.id.startsWith("hold-"))) cards.push(card({ id: r.id, kind: "problem", title: r.what.split(" ").slice(0, 10).join(" "), why: r.tier === "late" ? `It was due on ${r.due}.` : `It's due on ${r.due}.`, recommend: `${r.who} does it, and writes down the receipt.`, expires: r.due }));
  for (const s of check.stop) cards.push(card({ id: `close-${cards.length}`, kind: "decide", title: `Settle this to close ${monthName(check.month)}`, why: s, recommend: "Answer it with node books.mjs teach.", expires: until }));
  for (const w of b.waiting.filter((w) => w.state === "hold")) {
    const code = w.reason.split("; ")[0], [why, recommend, serious] = WHY[code] || [`On hold: ${code}.`, "Open the mail desk's review and read it."];
    cards.push(card({ id: w.item, kind: serious ? "problem" : "decide", title: `${w.item}, ${who(w.supplier_id)}${w.total ? `, ${w.total}` : ""}`.split(" ").slice(0, 10).join(" "), why, recommend, expires: until, reserved: true }));
  }
  const closed = b.answers.filter((a) => daysBetween(a.on, b.today) <= 7).length + b.bills.filter((x) => x.approved_on && daysBetween(x.approved_on, b.today) <= 7 && daysBetween(x.approved_on, b.today) >= 0).length;
  return { ...limitCards(cards, closed), closed };
}
