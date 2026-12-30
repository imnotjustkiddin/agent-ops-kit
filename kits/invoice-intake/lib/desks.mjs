// Two desks that never share a drawer.
// The mail desk reads what strangers send, so it can't see the bank or record a payment.
// The money desk sees the bank, so it never opens a message or an attachment.
// If a trick in an email gets past every other check, there's nothing on that desk worth stealing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DESKS = {
  mail: { connects: ["mailbox", "pdf"] },
  money: {
    connects: ["bank"],
    reads: ["start.json", "payees.csv", "category-map.csv", "statements.csv", "balances.csv", "earlier-bills.csv", "payments.csv", "answers.csv", "closes.csv", "obligations.csv", "alerts.csv", "snapshots.csv", "runs.csv", "register.csv", "waiting.csv", "pay-list.csv"],
  },
};

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export function readConnections(file = path.join(HERE, "connections.json")) {
  const c = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [desk, parts] of Object.entries(c)) {
    if (!DESKS[desk]) throw new Error(`connections.json has a desk called "${desk}". There are two: mail and money.`);
    for (const part of Object.keys(parts)) if (!DESKS[desk].connects.includes(part)) throw new Error(`connections.json gives the ${desk} desk a ${part}. That's refused: whoever reads outside mail can't also reach the money.`);
  }
  return c;
}

/** Every file the money desk opens goes through here. A name that isn't on its list is refused. */
export function moneyFile(folder, name) {
  if (!DESKS.money.reads.includes(name) && !/^bank-\d{4}-\d{2}\.csv$/.test(name)) throw new Error(`The money desk doesn't open ${name}. It reads ids, dates and amounts, never messages.`);
  return path.join(folder, name);
}
