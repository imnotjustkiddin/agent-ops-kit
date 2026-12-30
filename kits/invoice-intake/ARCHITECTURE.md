# How the whole thing fits together

```text
  THE MAIL DESK (intake.mjs)                     THE MONEY DESK (books.mjs)
  reads strangers, can't see the bank            sees the bank, can't open mail

  mailbox                                        bank file     statement balance
     |  fetch: only new ones                         |                |
     v                                               |                |
  1 sort: bill, not a bill, hold                     |                |
     v                                               |                |
  2 read: each field with its line                   |                |
     v                                               |                |
  3 match: supplier, order, delivery, seen before    |                |
     every number left over goes to a person       |                |
     your AI says what each odd line is             |                |
     v                                               |                |
  4 HOLD or a PERSON approves                        |                |
     |                                               |                |
     +---- register.csv ---> 5 a PERSON pays --> payments.csv          |
     |     waiting.csv          at the bank          v                |
     |     pay-list.csv                              |                |
     |     runs.csv                              6 match to the bank  |
     |                                               v                |
     |                                           7 category from the map, or UNKNOWN
     |                                               v                |
     |                                           8 a PERSON answers --> answers.csv
     |                                               |      ^          |
     |                                               |      +-- the next line like it
     |                                               v                |
     |                                           9 close the month <--+
     |                                               v
     |                          10 due soon     11 snapshot     report: close-2026-12.html
     |                                               |
     +------------------> 12 ALARM: is anything late or missing? <----+
```

## The handoffs

Four files cross from the mail desk to the money desk, and nothing goes back. They hold ids, dates, codes and amounts. None of a stranger's words cross over.

| File | One writer | Fields | Who needs it |
| --- | --- | --- | --- |
| `messages.csv` | `intake.mjs fetch` | id, received, from_name, from, subject, body, attachments | The mail desk only |
| `to-read.csv` | `intake.mjs run` | item, where, line, reads_as | Your AI, on the mail desk only |
| `lines.csv` | Your AI | item, line, reads_as: `chat`, `about this bill`, `asks us to do something`, `about money or where to pay` or `unsure`. For a whole paper, `a bill` or `not a bill` | The next run |
| `register.csv` | `intake.mjs approve`, for a person | approved_on, item, supplier_id, supplier, invoice_no, po, total, approved_by, fingerprint, invoice_date, due_date, bank_ending, lines | Whoever pays, the due list, the close, the next part of the same order |
| `cleared.csv` | `intake.mjs clear`, for a person | item, supplier_id, code, words, why, called, by, on, every_time | The next run. The words have to be the same ones |
| `accounts.csv` | `intake.mjs account`, for a person. `run` adds what it saw first, marked `seen`, which proves nothing | checked_on, supplier_id, name, bank_ending, phone, called, how, by, second, why, email_domain, address, found, about, answer | Every run and every pay list. No row, no payment |
| `pay-list.csv` | `intake.mjs paylist`, on the day of paying | item, supplier_id, invoice_no, total, bank_ending, state, checked_on | `books.mjs paid`, which refuses without today's list |
| `replaced.csv` | `intake.mjs approve` | the same as the register | Anyone asking what an old yes was for |
| `waiting.csv` | `intake.mjs run` | item, supplier_id, invoice_no, total, state, reason (a code), invoice_date, due_date | The list of things a person has to settle |
| `runs.csv` | Each desk writes its own | at, job, state, did, needs, failed | The alarm |
| `payments.csv` | `books.mjs paid`, for the person who paid | pay_id, item, supplier_id, invoice_no, amount, paid_on, paid_by | Matching to the bank |
| `bank-YYYY-MM.csv` | The bank, by download | id, date, text, in, out | Matching, categories, the close |
| `statements.csv` | A person, from the statement | month, opening, closing | The test that no bank line is missing |
| `answers.csv` | `books.mjs teach`, for a person | ref, kind, value, why, makes_rule, bank_text, by, on | This line, and the next one like it |
| `closes.csv` | `books.mjs close`, for a person | month, closed_on, by, bank_end, books_end, not_cleared, lines, mark | The next month's opening balance, the ladder |

One id goes the whole way. Message `M01` is item `M01` in the register, payment `P-M01`, and the name beside bank line `B12-04` in the report.

## What later steps need from earlier ones

This table is why the front of the system looks the way it does. Build it backward.

| Later step | What it needs | So the earlier step has to |
| --- | --- | --- |
| Match to the bank | An exact amount, a supplier and a payment date | Write the payment down on the day it's made, against the approved bill |
| Due soon | The date on the invoice, not the date the email came | Read the invoice date with its line, and leave a gap if it isn't there |
| Never pay twice | One id for each bill, and a memory of every bill | Compare supplier and number before anything else, and never reuse a message id |
| Pay what was approved | Proof that nothing moved after the yes | Save a mark of the message, file, supplier record and numbers with the yes, and check it on the day of paying |
| Close the month | The bank's own closing balance, from a second place | Have a person copy it from the statement, not from the download being tested |
| Say who did what | A name on each yes, and a different one on each payment | Refuse an approval or a payment with no name, or the same name on both |
| Learn a bank name | The bank's exact words, and who said what they mean | Keep `bank_text` with each answer, never just the category |
| Trust next month | A closed month that can't quietly change | Save a mark of the numbers at the close, and check it before the next one |
| Notice silence | A line from every run, good or bad | Write `runs.csv` even when nothing was found |

## The checks that can say no

| Gate | Refuses |
| --- | --- |
| Sender and sums, in `lib/filter.mjs`, `match.mjs`, `reconcile.mjs` | A look-alike, a changed bank account, a second copy, a cent out of place |
| Accounts, in `lib/accounts.mjs` | An account in `suppliers.csv` that nobody checked, or checked under another name, a call to a number nobody has checked, a row that looks like a supplier you have, a second first list |
| Words, in `lib/words.mjs` | Any word, line or amount that nothing accounts for. It shows the words |
| Reading, in `lib/lines.mjs` and `guard` in `lib/words.mjs` | A line read as asking for something. A reading of `chat` on a line with a number, a link, a new name to pay or a word about paying, approving, changing or skipping. A reading that isn't an exact copy, or two that disagree |
| Clear, in `intake.mjs` | Somebody who isn't a checker, a reason under three words, words about paying with no call to the number on file |
| Approval, in `lib/register.mjs` | A hold, the wrong total, a person over their limit, a file that changed since it was read, whoever filled a gap or settled a question on it |
| Paid, in `lib/books.mjs` | A bill nobody approved, a different amount, the person who approved it, a yes that changed, got old or wasn't checked today |
| Teach | A category that isn't on your list, a supplier that isn't in your records, an answer that contradicts a rule, payments that don't add up to the bank line |
| Close | A month out of order, a month that isn't over, an UNKNOWN, a payment with no reason, a bank file that doesn't add up to the statement, an earlier month that changed |
| Desks, in `lib/desks.mjs` | A bank on the mail desk or a mailbox on the money desk |

## How it learns, and how it earns trust

A person's answer about a bank line becomes a rule for those exact words. The newest rule wins and the old one stays in the file. A rule only says whose name it is or which category it goes in. The amount and the date still have to fit.

The ladder counts bank lines that nobody had to correct, in months that tied. Twenty in a row, and it can go to spot checks. One correction goes back to zero. Approving a bill, paying one and changing bank details never leave a person's hands, however long the streak.

## Decisions worth keeping

- **Every number has a reason.** The first version looked for bad words, and rewording beat it. The second held any word it didn't know, and friendly notes stopped sound bills. This one asks what each number is, because a new account can't be given without one. A number inside an item's name is shown and doesn't hold, because the line has already been multiplied out. Four loose digits hold, and need a call, because that's how an account ends. Words about paying or approving still hold. Nothing in the code obeys text, and the account paid is always the one on file.
- **The paper says what it is.** An earlier version looked for "invoice" in the email, and many honest ones didn't say it. Now a listed sender's file is opened and judged by the supplier's name, number, lines and total on it. When that isn't enough, the AI names the paper with a quote and a person settles it.
- **No hold is a dead end.** `lib/ways.mjs` has one way out for each reason, and the hold prints it. Some can't be answered by anybody, and it says why. A checker can put any of them aside, unpaid. That lets nothing through, so it needs no call. A bill put aside still counts in the double check: anything like it waits until a checker says it's owed. A side paper put aside lets go of the bill beside it, unless that paper talked about money, asked for something or tried to steer the checks. Then the question moves to the bill.
- **The AI reads, and the code guards.** Code can't tell "the oven runs well" from "this one can go in the finished pile". The AI can. So it names each line the code can't place, and quotes it. Reading a line as an order can only hold a bill. Reading it as chat can let the line through, but only when the code finds nothing in it that could move money or a decision. So a careless or fooled reader lets no account, amount or approval word past. What it can let past is a calm order with none of those in it, and that's shown to the approver.
- **The supplier list is a claim, not proof.** Anybody can be talked into retyping it, and then the false bill agrees with it. So the kit keeps a second record that only a call adds to. The owner's first list is the one exception. It's marked as that, it works once, and it leaves out any account an old bill disagrees with. A phone number is a claim too. One that came with the row or the bill is never called the number you had, and a new supplier's has to be found somewhere else. The look-alike check runs on the rows as well as the mail, against what was checked and not only what the list says now. The record is a plain file, so it stops a mistake or a trick, not somebody inside the folder who means harm.
- **An answer about where money goes is used once.** The same sentence next month is a new question. A thief who sends the real supplier's old wording would otherwise walk through on last month's call.
- **A date nobody could read isn't replaced.** The bill's own terms win over your usual days. If it has terms the kit can't read, the money desk gets the word `unread`, and asks.
- **A difference has an owner.** A part payment leaves the rest waiting, under the same payment id. A small fee gets a category of its own. Each ties to the exact amount, and whoever made the payment can't be the one who explains it.
- **UNKNOWN is an answer.** A wrong category looks finished, so nobody ever checks it. UNKNOWN gets asked about.
- **Unread is not zero, and not yesterday.** If a balance can't be read, the total is left out too.
- **The statement is the second witness.** A download that's missing one line looks perfect. It only fails when you add it up against a number from somewhere else.
- **Asks have a limit.** You see as many as you answered last week, plus five. Problems always get through.
