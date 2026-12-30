# Invoice policy

**Company:** Otter Bend Canoes, a made-up shop that rents and repairs canoes
**Owner of this page:** Nell
**Updated:** 2026-12-01. **Review by:** 2027-03-01

The names and limits on this page are also in `policy.json`, where the script reads them. Change both. A test fails if they disagree.

## Before anything is opened

- We open attachments only from addresses on our supplier list. For Gmail and services like it, that means the whole address.
- A name we know at an address we don't is treated as a trick until somebody calls.
- A message never adds a supplier to the list. Nell does, after Gus agrees.

## Reading

- Every field comes with the line it was copied from.
- If it isn't on the page, we write MISSING. We don't work it out from the order, from last month, or from the other numbers.
- When a person types in a field the script couldn't find, a different person approves the bill.

## Paying attention

A bill waits, unpaid, when any of these is true:

- there's no order number, unless the supplier list allows it
- the price, the item or the quantity doesn't match the order
- we were billed for more than we received
- we already have that bill
- the numbers on it don't add up, even by one cent
- it asks for a different bank account
- the email doesn't say it's a bill, and the page doesn't show it either
- it has words in it aimed at an AI assistant
- it has a number or an amount nobody can explain, or words about paying, approving or changing something
- its number is nearly the same as a bill we have
- it came with another paper that nobody has settled
- it's like a bill somebody put aside
- something changed after somebody said yes

## Settling a question

Tess, Nell or Gus can settle a question about odd words, a repeated amount, an extra paper or whether something is a bill at all. They can also put a paper aside, unpaid. It stays aside if you fix your own lists, and comes back only if the paper changes. Whoever settles a paper can't approve the bill that came with it. A copy of a bill put aside waits until one of them says that copy is owed. Read the exact words, write down what you found, and put your name to it. Whoever settles a question on a bill can't approve that bill. An answer that's remembered lasts a year. An answer about where money goes is never remembered.

## Changed bank details

Call the supplier on the number you had before anything changed. The kit tells you which one that is. Never use a number from the message or the invoice. Call each time, even if the same message came last month. Ask an open question: "Has anything changed about how we pay you?" Have them read out the last 4 characters. A checker writes the call down, and somebody else approves the first bill that uses the account. If the old number is dead, two checkers sign. A new supplier, a new name and a second row for the same supplier all need a call too. For a new supplier, find the number on their own website, typed in by hand, on a signed contract, or from a person we know there. Never from the bill, the email or the supplier list. If a new supplier looks like one we have, we call the old one first, and Gus says whether they're the same. Gus signed the accounts we already knew once, at the start. Money only ever goes to the account on file, whatever a bill or an email says. The kit asks for the number that was called. It can't know whether anyone really called.

## Who can approve

| Who | Up to, per bill |
| --- | --- |
| Nell | $1,000 |
| Gus, owner | $5,000 |

Above $5,000, nobody can approve it here. Gus talks to the accountant first.

An approval is a line in `register.csv`. It isn't a payment. Gus releases payments at the bank on Fridays, from a pay list made that day. A yes counts for the exact bill, account and supplier record it was given for, and for 45 days. After that it needs a new one.
