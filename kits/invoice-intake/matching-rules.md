# How a bill is matched

The same rules the script follows, in words. The code is in `lib/match.mjs` and `lib/reconcile.mjs`. The word in the last column is what `answers.csv` uses.

| Check | Compared with | On hold when | Reason |
| --- | --- | --- | --- |
| Sender | the part after the @ in `suppliers.csv`, or the whole address when it's a service anybody can join | not listed, close to one that is, or your list has only `gmail.com` | `stranger`, `lookalike`, `shared_mail` |
| Supplier rows | the names, email domains, addresses and phone numbers already checked | a new row is close to one of them, and the owner hasn't answered | `lookalike` |
| Fields | the text of the invoice | a value isn't there, its label is blank, it isn't a real date or amount, or it appears twice with two answers | `missing` |
| Name | `suppliers.csv` | the supplier's name isn't on the page | `wrong_name` |
| Bank | the last 4 characters in `suppliers.csv` | different, nothing on file, not the one a person checked in `accounts.csv`, checked under another name, or any words at all about where to pay | `bank_change` |
| Every number on the page, in the email, a heading, an item, Bill to and the sender's name | this bill's own figures, and your phone, address and account on file | nothing explains it, even when it's spelled out or split up. In an item's name, only four digits together | `unread_words` |
| The words around them | `ask_words` and `ask_phrases` in `rules.json`, and names you know | it's about paying, approving, changing or checking, it names somebody new, it says one of your people agreed, or it has a link | `unread_words` |
| What each odd line is | the AI's reading in `lines.csv` | it's read as asking for something, always. Read as money or unsure, when the rules can't place it. Unread, the rules decide alone | `unread_words` |
| What the paper is | the supplier's name, a number, item lines and a total on the page | the email doesn't call it a bill, and one of those is missing | `unclear` |
| Letters with gaps, like a p p r o v e | closed up first, then read | they spell anything but a name or word we know | `instructions` |
| What kind of paper | a list of names in `rules.json` | it calls itself a quote, a pro forma, a delivery note, a receipt (not "due on receipt"), a credit note, a statement or a reminder | `other_paper` |
| Other amounts | the total | there's a deposit, a credit, a discount or an old balance beside it | `other_money` |
| Other files in the message | each other | one of them is on hold, or isn't a bill | `came_with`, `not_a_bill`, `cant_open` |
| An old yes | the bill as it is now | the message, file or supplier record changed | `changed` |
| Seen before | `ledger.csv`, `register.csv` and earlier bills in this batch | same supplier, same number | `duplicate` |
| Seen before, in disguise | the same bills | nearly the same number (`C-2O70`, `C-2070-2`), or the same items on the same order | `looks_same` |
| Put aside before | bills a checker put aside, whichever came first | the same number, nearly the same number, the same items or amount on the same order, or the same amount with no order | `aside_copy` |
| Statement | `ledger.csv`, `register.csv` and this batch | it lists a bill you don't have, or at another amount | `missing_bill` |
| Order | `orders.csv` | none given, not found, someone else's, or billed before on a bill I can't see the lines of | `no_po`, `no_such_po`, `wrong_po`, `po_billed` |
| Each item | `orders.csv` | not ordered, wrong price, or more than ordered | `not_ordered`, `price`, `too_many` |
| Delivery | `deliveries.csv` | billed for more than arrived | `short_delivery` |
| Sums | the invoice itself | lines, subtotal, tax or total disagree | `line_wrong`, `subtotal_wrong`, `tax_wrong`, `total_wrong` |

## Details worth knowing

- **Numbers are the test, not words.** A list of bad phrases misses the next way of saying it. A list of good words stops every friendly note. But a new account needs a number, so every number has to be explained. The words list only adds to that.
- **Every reason has a way out**, printed under the hold. They're all in `lib/ways.mjs`. A checker can also put any held paper aside, unpaid, with the code `put_aside`. If a plain second copy comes later and is put aside, the first bill isn't held. The approver sees a note.
- **Trade words** (`trade_words` in `rules.json`), like "electric" and "supply", don't make two names alike. "Millpond" does. Taking a word out of that list only makes the kit ask more.
- **What an answer can settle:** `unread_words`, `same_amount`, `po_billed`, `looks_same`, `aside_copy`, `missing_bill`, `unclear`, `other_paper`, `not_a_bill`, `cant_open`, `changed`, `came_with` once the other paper is put aside, and words about paying. Those last ones need a call to the supplier's checked number: the one in `accounts.csv`, not whatever `suppliers.csv` says today. So does a number of four digits or more, and words like "use" or "instead" (`call_words`). None of them is remembered for next time, except a number with its own label, like `Meter number: 77120045`. A different account on the bill is never settled by an answer. Your record has to change first.
- **What a reading can let through:** a line the words list stopped, or one with a new name in it, when it's read as `chat` or `about this bill` and the guard agrees. The guard still stops numbers, amounts, links, other alphabets, words about paying, approving, changing or skipping, one of your own people quoted as agreeing, and a new name beside words about who the business is (`name_words`). It ignores a few `everyday_words` that are only orders in the wrong company.
- **What still gets through:** calm words with no number and nothing about paying or approving, when nobody read them or they were misread as chat. That includes some lines with a new name, like "Brightwater handles all our invoices". The account paid doesn't change. Numbers pass too, when they have a unit after them, like `48 inch`, when they're small and in an item's name, or when all the loose digits in the message come to three or fewer. Every one of those lines is printed beside the bill for the person who says yes. The digits in a file name pass. Its words are read like any other line.
- **Invoice numbers** are compared without spaces, dashes, capitals or zeros at the front. `RW-298`, `RW 298` and `rw-0298` are one bill.
- **A copy on hold** doesn't use up the order, so the true next part isn't called too much.
- **Item codes** must match exactly. `ASH-60` isn't `ASH-6O`. A line with no code is matched by name, when only one thing on the order fits.
- **Dates** like `13/12/2026` can be read one way, so they're read. `03/04/2026` can't, so it's held.
- **When to pay** is read from a label, or from a line that says only that: `Net 15`, `within 7 days`, `Due on receipt`, `Please pay by 24 December`. Two different days, and the earliest is used and both are shown. Words about when to pay that can't be turned into a day are shown as NOT READ.
- **An order billed in parts** keeps a running total for each item, from the bills in the register and in this batch. One over is held. Old bills from `ledger.csv` have no lines, so a person says whether the new one is the rest. You can add a `lines` column there, written like `ROPE-50 x3; CLEAT-S x30`.
- **No order needed:** put an amount in `no_po_up_to` for suppliers like the electric company. A bill at or under it can go to a person without an order. If the amount is the same as an earlier bill, it's held as `same_amount`. A person can say it's always the same. That never covers two bills dated in one month.
- **Delivery charges** must be a line on the order with the code `FREIGHT`. They don't need to be received.
- **Tax** is one rate per supplier, rounded to the nearest cent on the whole bill. Some places round each line, and then a bill can be a cent away and still be right. Ask your accountant which way your suppliers do it.
- **One cent off is off.** If you want to allow a small difference, decide it with your accountant and write it in the policy. The script doesn't have one.
