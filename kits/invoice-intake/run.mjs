#!/usr/bin/env node
import { resetOutput } from "./output-safety.mjs";
// The whole system, start to finish, on made-up data. Type: node run.mjs demo
// It copies the samples into output/ and works there, so the samples stay as they are.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `  node run.mjs demo      two months, from the mail to a closed month and a report
  node run.mjs reset     delete output/

The two desks can also be run alone:
  node intake.mjs        the mail desk
  node books.mjs         the money desk`;

const MARK = "made-by-the-demo.txt";   // it only ever clears a folder that has this in it
function demo(root) {
  resetOutput(root);
  fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(path.join(root, MARK), "The demo made this folder, and clears it each time it runs.\n");
  const mail = path.join(root, "mail"), money = path.join(root, "money"), out = path.join(root, "mail-out");
  fs.mkdirSync(path.join(mail, "attachments"), { recursive: true });
  // The mail folder starts with your records and no messages. The messages come from the mailbox.
  for (const f of ["suppliers.csv", "accounts.csv", "orders.csv", "deliveries.csv", "ledger.csv"]) fs.copyFileSync(path.join(HERE, "sample", f), path.join(mail, f));
  fs.writeFileSync(path.join(mail, "readings.csv"), "item,field,value,line,read_by\n");
  fs.cpSync(path.join(HERE, "sample-money"), money, { recursive: true });
  const step = (n, t) => console.log(`\n${n}. ${t}`);
  // Each desk is its own program, started with only its own folders.
  const run = (who, script, want, args, show = (t) => t) => {
    const r = spawnSync(process.execPath, [path.join(HERE, script), ...args], { cwd: root, encoding: "utf8" }), text = `${r.stdout}${r.stderr}`.replace(/^\n+|\s+$/g, "");
    if (r.status !== want) throw new Error(`Step failed: ${script} ${args.join(" ")}\n${text}`);
    console.log(show(text).split("\n").map((l) => `   ${who ? `${who}: ` : ""}${l}`).join("\n"));
  };
  const mailDesk = (want, on, args, show) => run("", "intake.mjs", want, [...args, "--folder", mail, "--today", on, ...(args[0] === "fetch" ? [] : ["--out", out])], show);
  const moneyDesk = (want, on, args, show) => run("", "books.mjs", want, [...args, "--folder", money, "--mail", mail, "--mail-out", out, "--out", root, "--today", on], show);
  const first = (n) => (t) => t.split("\n").slice(0, n).join("\n");

  step(1, "1 December. The bank's November file is in. Match it and sort it");
  moneyDesk(0, "2026-12-01", ["check"]);
  step(2, "Try to close November before anybody answers. It refuses");
  moneyDesk(2, "2026-12-01", ["close", "--month", "2026-11", "--name", "Nell"]);
  step(3, "Nell answers, and each answer becomes a rule. Then November closes");
  moneyDesk(0, "2026-12-01", ["teach", "--line", "B11-05", "--payee", "S05", "--name", "Nell"]);
  moneyDesk(0, "2026-12-01", ["teach", "--line", "B11-07", "--category", "Shop supplies", "--name", "Nell"]);
  moneyDesk(0, "2026-12-01", ["close", "--month", "2026-11", "--name", "Nell"]);

  step(4, "7 December. The mail desk brings in a week of messages, and checks each one");
  mailDesk(0, "2026-12-07", ["fetch"]);
  mailDesk(0, "2026-12-07", ["fetch"]);
  mailDesk(0, "2026-12-07", ["run"], first(7));
  // On real bills your AI writes these. Here they were read once and saved, so the demo gives the same result each time.
  fs.copyFileSync(path.join(HERE, "sample", "lines.csv"), path.join(mail, "lines.csv"));
  console.log("   Your AI reads each line the rules can't place, and says what it is. (These were read earlier and saved.)");
  mailDesk(0, "2026-12-07", ["run"], (t) => t.split("\n").filter((l) => /^ {2}(Ready|On hold)/.test(l)).join("\n"));
  step(5, "Tess finds a total the rules missed. Nell says yes to four bills. The changed bank account is refused");
  fs.appendFileSync(path.join(mail, "readings.csv"), "M16,total,171.72,11,Tess\n");
  mailDesk(0, "2026-12-07", ["run"], (t) => t.split("\n").find((l) => l.includes("Ready")));
  for (const [item, total] of [["M01", "592.54"], ["M02", "919.55"], ["M11", "214.86"], ["M16", "171.72"]]) mailDesk(0, "2026-12-07", ["approve", "--item", item, "--total", total, "--name", "Nell"], first(1));
  mailDesk(2, "2026-12-07", ["approve", "--item", "M07", "--total", "447.32", "--name", "Gus"], first(2));
  mailDesk(0, "2026-12-07", ["run"], first(5));

  step(6, "11 December. Gus pays at the bank, then writes down what he paid. The kit can't pay");
  mailDesk(0, "2026-12-11", ["paylist"]);
  for (const [item, amount] of [["M01", "592.54"], ["E-33", "259.70"], ["M11", "214.86"]]) moneyDesk(0, "2026-12-11", ["paid", "--item", item, "--amount", amount, "--name", "Gus", "--on", "2026-12-11"]);
  moneyDesk(2, "2026-12-11", ["paid", "--item", "M02", "--amount", "919.55", "--name", "Nell", "--on", "2026-12-11"]);
  mailDesk(0, "2026-12-31", ["paylist"], first(1));
  moneyDesk(0, "2026-12-31", ["paid", "--item", "M16", "--amount", "171.72", "--name", "Gus", "--on", "2026-12-31"]);

  step(7, "4 January. December's bank file. Two lines that were questions in November aren't any more");
  moneyDesk(0, "2027-01-04", ["check"]);
  moneyDesk(2, "2027-01-04", ["close", "--month", "2026-12", "--name", "Nell"]);
  step(8, "Nell settles both, and December closes");
  moneyDesk(0, "2027-01-04", ["teach", "--line", "B12-09", "--category", "Memberships", "--name", "Nell"]);
  moneyDesk(0, "2027-01-04", ["teach", "--line", "P-M16", "--why", "Paid on the 31st, so it reaches the bank in January", "--name", "Nell"]);
  moneyDesk(0, "2027-01-04", ["close", "--month", "2026-12", "--name", "Nell"]);
  step(9, "What's coming, at 21, 7 and 1 days");
  moneyDesk(0, "2027-01-04", ["due"]);
  step(10, "Today's balances. One can't be read, so there's no total");
  moneyDesk(0, "2027-01-04", ["snapshot"]);
  step(11, "Did everything run?");
  moneyDesk(1, "2027-01-04", ["alarm"]);
  moneyDesk(0, "2027-01-04", ["report", "--month", "2026-12"], () => `Open ${path.relative(process.cwd(), path.join(root, "close-2026-12.html"))} in your browser.`);
  console.log("\nNothing was sent, and no money moved.");
}

const [command, where] = process.argv.slice(2), root = path.resolve(where || path.join(HERE, "output"));
try {
  if (command === "demo") {
    if (where && fs.existsSync(root) && !fs.existsSync(path.join(root, MARK)) && fs.readdirSync(root).length) throw new Error(`${root} has other files in it. Choose an empty folder.`);
    demo(root);
  } else if (command === "reset") { resetOutput(path.join(HERE, "output"), { record: false }); console.log("Cleared output/."); }
  else { console.log(HELP); process.exitCode = command && command !== "help" ? 2 : 0; }
} catch (e) { console.error(e.message); process.exitCode = 2; }
