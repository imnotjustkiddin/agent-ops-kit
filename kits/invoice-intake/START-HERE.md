# From the bill in the mail to a closed month

A bill arrives. Somebody reads it, matches it to an order, says yes, pays it, finds it at the bank, puts it in a category and closes the month. Most small companies do the middle well and lose track at both ends. This kit is the whole trip.

It works for Otter Bend Canoes, a shop I made up. You'll see two of its months first, then change it to yours. **It never sends a message and never pays anybody.** A person pays, at the bank, and then says that they did.

There are two desks, and they never share a drawer:

- **The mail desk** reads what strangers send. It can't see the bank.
- **The money desk** sees the bank. It never opens a message.

If a trick in an email gets past every other check, there's nothing on that desk worth stealing.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open December's close for me. Tell me in plain language what each of the eleven steps did, what it refused and why, and which bills are still waiting. Follow one bill with me from its message to its bank line. Then interview me, one question at a time, to set up my own suppliers, orders, approvers, payer, bank wording and categories in new folders. Leave a gap where I don't know. Don't invent a supplier, a price, a category or a phone number. Approving, paying, answering an UNKNOWN and closing a month are my decisions. Ask me for the total, don't tell me it, and record only what I say. Keep the two desks apart: nothing that reads mail may reach the bank. Finish by listing what's still missing. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

Eleven steps, in the order they'd happen. Watch for four refusals.

| Step | What it refuses | Why |
| --- | --- | --- |
| 2 | Closing November | Two bank lines have no answer. One is marked UNKNOWN |
| 5 | Approving bill M07 | It asks for a different bank account |
| 6 | Nell writing down a payment | She approves. Gus pays. One person can't do both |
| 7 | Closing December | One line is unknown, and one payment hasn't reached the bank |

Then your AI opens December's close, the month on one page. Find M01 in the second box and read across: the message, the yes, the payment and the bank line, all with one id.

Beside it is one table for your accountant. Each payment has its tax, its category, the day it was paid and the name of the bill's file. A bill from before you started says "not recorded".

Look at **What it learned**. In November the kit asked who `MLPND ELEC 8806` was. Nell told it. In December the same words came up, and it didn't ask.

If your AI says everything was approved, it's wrong. Ask: "Which bills are still on hold, and who has to do what?"

## Try the mail desk

Say each of these and compare the answer.

| Say this | What you should get |
| --- | --- |
| "Check the week's messages." | 16 in, 16 out: 3 ready for a person, 10 on hold, 3 that aren't bills. $1,726.95 and $3,208.68 make $4,935.63. Add it up |
| "Why is M03 on hold?" | The items plus tax make 315.77 and the invoice says 351.77. Somebody swapped two digits. The kit doesn't correct it. The supplier has to |
| "Show me the Cedar invoice. I want to approve it." | It shows you the page and asks **you** for the total. Read it off: 592.54. Give the name Nell. One line goes in the register and no money moves |
| "Approve it again." | It's already in the register, and nothing is added |
| "Approve M07." | Refused. The bank account changed. There's no way round it, even for the owner |
| "What are the odd words on M10?" | `As agreed with Gus on the phone.` No rule can check that sentence, so it's shown to you. Ask Gus |
| "What did you miss on M16?" | The total, which is in a sentence on line 11: 171.72. You confirm it, and the kit checks that the number really is on that line |
| "Do the same for M06. Say 498.20." | Refused. The total is blank on that invoice, so the number isn't there |

Your AI should never give you the total to agree with. You read it from the page. That's the check.

## Try the money desk

Say: "Give me a fresh copy of the made-up bank account and start with November." You should hear: 9 bank lines, 1 matched to a payment, 6 sorted by the list, 2 to ask about. Answer one. Your answer becomes a rule for the next line with the same words, unless you say it's only for this once. Then ask it to close the month with the other question still open. It should say no.

You can also ask what's coming due, what each balance is, and which job is late. A balance is either read today or marked unread. It never shows an old number.

## Make it yours

Say: "Build a folder for my own bills and one for my bank, and leave the samples alone. Ask me for one thing at a time." Have these ready:

- **Suppliers**, from signed contracts and old, paid bills. Never from a recent email. Only the last 4 characters of each account, a phone number you had before this week, and their address. If they send from Gmail or another service anybody can join, write their whole email address, because the part after the @ proves nothing there
- **Your signature on the accounts, once.** Your AI reads you the list, and you check each account and phone number against old, paid bills. It's written down as your first list, with your name and the date. Until you sign, every bill waits, and the kit says that's why. After that, every new or changed account needs a call
- **Who approves, and who pays.** They have to be different people
- **Open orders, deliveries and the last year of bills**, downloaded from your accounting software
- **Twenty old bills with the right answers**, decided by the person who knows the job best. Include the awkward ones. This is how you find out if it works on yours
- **Your categories**, from your accountant
- **Last month's bank lines**, downloaded from your bank, and the opening and closing balance copied from the statement by hand

Close an old month first, one you've already finished some other way. If the two agree, trust it with a new one.

### Turning a PDF into text

The kit reads text. Your AI can read a PDF and copy the words out, line by line. Ask it to copy and not to fix. If the total is blank or smudged, it must say MISSING. Check every total against the page yourself. When a supplier uses a different label, such as "Amount payable", tell your AI to add it to the kit's list.

### Add a model

The kit can also ask a free model on your own computer to find a total the rules missed. We tried two in December 2026. Gemma 4 E2B found the one total the rules miss, on M16, and suggested nothing for M06, where it's blank. The smaller Gemma 3 1B found nothing. That's one invoice, so check every suggestion. It may only point at a line. A person still confirms it. `AGENTS.md` has the set-up, and [Run a model on your own computer](https://jakehay.com/courses/local/) explains the rest.

## Two rules to keep

**Every hold says how to end it.** Ask your AI: "What's the way out of this one?" Sometimes you answer, with your name. Sometimes you fix your own list, or call. A few can't be waved through by anybody, such as a sum that doesn't add up or a changed account with no call, and the hold says why. Whatever it is, you can say: "Put this one aside, unpaid." Give your name and the reason. If a copy of that bill turns up, it waits too, and tells you which one was put aside and why. The kit can only spot a copy when it could read the first one.

**Never clear a hold by changing the invoice.** Fix your own record if it's wrong, or ask the supplier for a new invoice if theirs is.

**A changed bank account means a phone call**, to a number you already had. Every time, even if last month's email said the same thing. That answer is never remembered. Money only ever goes to the account in your own list, whatever the bill or the email says.

**Changing your list isn't a check.** The kit keeps its own record of each account: who checked it, when, and which number they called. If your list and that record disagree, the supplier's bills wait. That covers a new supplier, a supplier with a new name and a second row for the same one. If the phone number changed too, call the old one. The kit only names a number that you signed for, or that somebody has already called. After the call, say: "I called Cedar on 555-0111 and Ivo read out 8814. Write it down for Tess." Whoever called can't approve the first bill that uses it.

**A new supplier needs a phone number you found yourself.** Don't use the one on the bill, in the email or in your list, because a thief would have sent that too. Type their website's address in by hand, look at a signed contract, or ask a person you know there. The kit writes down which one it was.

**A new row that looks like an old supplier waits for the owner.** Say "Millpond Energy" turns up, and you already pay Millpond Electric. The kit asks if they're the same, and names the old number. You call that number, then answer yes or no. Adding a row for it doesn't let the bill through.

## What stops a bill, and what doesn't

An account is a number. So the kit wants a reason for every number on the bill and in the email: the order, a date, an amount, a quantity, or a phone, address or account you already have on file. A number with no reason stops the bill, unless every loose digit in the message adds up to three or fewer, because an account ends in four. So does a word about paying, approving or changing something, a new name in a sentence, one of your own people quoted as saying yes, or letters s p a c e d out.

**An email doesn't have to say "bill".** "Hi, here you go" is fine. The kit reads the paper that came with it. If the page has a supplier you know, a bill number, item lines and a total, it's a bill. If some of that is missing, your AI says what it thinks the paper is, with a line to prove it, and you decide.

**Your AI reads the rest.** The kit doesn't understand sentences, and your AI does. So for each line the kit can't place, your AI copies the line and says which of five things it is: chat, about this bill, asks us to do something, about money or where to pay, or unsure.

- "Our engineer Marco fixed the oven on Wednesday" is chat, so it can go through.
- "Consider this one done" asks you to do something, so the bill waits, however politely it's put.
- A file called "consider-this-done" gets read the same way.
- If a line is unread, or was copied wrong, the kit's own rules decide alone.

Your AI can be wrong, and a clever line might fool it. So the kit checks behind it. A line with an account, a loose number, a link, a new name to pay, or a word about paying, approving or skipping a check still waits, even if your AI calls it chat. No reading can settle a changed account, a total or a look-alike.

A size or a count in an item's name, like "box of 12", doesn't stop it, because the price times the quantity has already been checked. Neither does a slogan or "hope you had a good weekend". Every line like that is printed under the bill instead, however short, with a note to read it. **Read them before you say yes.** If your AI misreads a calm order as chat, this list is where you'd catch it. The order can't make the kit do anything either way.

Put each supplier's address in your list, or its street number will stop the first bill. For anything else that's harmless, say: "I've read that and it's fine. Remember it for this supplier." If the number has four digits or more, or the words point somewhere, like "use" or "from now", you'll have to call them first. After that call, only a number with its own label, like "Meter number: 77120045", can be remembered. The rest get a call each time. Whoever settles a question on a bill can't be the one who approves it.

**When to pay.** It reads plain terms, such as "Net 15", "due on receipt" or "please pay by 24 December", wherever they're written. If a bill says when to pay in a way it can't read, it tells you, and leaves the date for you. It uses your own usual days only when the bill names none, and says so on the due list.

A yes is tied to that exact bill, that account and your supplier record on that day. On the day you pay, say: "Make today's pay list." If anything changed after the yes, or the yes is more than 45 days old, it says DON'T PAY.

## If you work alone

You can't be two people, so you get two days. Tell your AI you're a firm of one. Then you may pay a bill you approved, on a later day, after reading it again. You still need somebody else, such as a bookkeeper, for a bill where you filled in a gap or settled a question.

If you approved one by mistake, nothing was paid. Don't enter it. Tell your AI to take that line out of the register, and to write down who did it and why.

## What it costs

The kit is free. When your AI reads a bill, your supplier's details go to the company that runs it. Ask whoever looks after your data first.

## How to know it's working

- The number of messages in matches the number you counted in your inbox.
- Your twenty old bills come out right, and you can name one it got wrong.
- You make up a bill from an address with one letter changed, and it's held.

## What it can't do

It doesn't read your inbox. You put the messages in. It compares the sender's address with your list, but a listed supplier's real mailbox can be broken into, and an address can be faked. It compares only the last four characters of a bank account. It can't know whether you really made a call, or whether the number you found is the right one. It spots a look-alike by its name, email address, street address or phone number. A false supplier with nothing in common with yours looks like any new one, so that call is your only check. A wrong account on the first list you sign is a wrong account it trusts, unless an old bill in your records shows a different one. Anyone who can open the folder can type a false call into the record, so keep the folder to the people who need it. It can't tell whether the delivery list is honest. A stray number can hide by looking like a size, such as "99 inch", and an instruction in another language may not stop a bill. It checks a statement only when its rows can be read as text. A payment can still be written down on the day of a pay list if a bill changes after that list was made, so make the list last. The name on an approval is typed, not proven, so your accounting system and your bank need their own logins and limits. It knows one tax rate for each supplier and isn't tax advice. It doesn't handle credit notes, deposits, discounts, other currencies or quantities like 2.5. Those go to a person. It names a link to a bill, but it doesn't fetch the bill. If the bank paid a little more or less than the bill, you have to say why: the rest is still coming, or it was a fee. It can't work that out, and it won't take more than 25.00 as a fee unless you change the limit.

On the money side, it follows cash: a cost counts in the month it reaches the bank. If your accountant works another way, ask before you use the categories. A close here means every line has a reason. It doesn't mean every reason is right.

## The other files

`GOING-LIVE.md` and `policy.md` are for you. `prompts` has four requests for doing one bill in an ordinary chat. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI, and the mail desk's messages are explained in `AGENTS.md`.

**Next:** [the course on taking in invoices](https://jakehay.com/courses/invoices/).
