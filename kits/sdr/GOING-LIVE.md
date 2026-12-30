# Before you use this for real

The kit doesn't include a live sender. That is deliberate. Everything up to sending is worth getting right first, and most of the value is there. This page is what I'd want settled before anyone builds the last part.

## What to prove first

Go in this order. Don't start a step until the one before it has worked for two weeks.

1. **Your notes.** Can you name a source for each rule about your buyer?
2. **Your reps' pages.** Three posts a week from each person, posted by hand. This costs nothing and can't annoy anyone.
3. **The desk, on mail you already get.** Connect your mail to your assistant to read only, and have it read each reply and bring it into the kit. Compare its drafts with what you really send.
4. **Finding and checking people**, five companies at a time. Ask your AI to research them, with a link for each fact, and check every row by hand.
5. **Email**, sent by you from your own mail, to addresses you own, then very few a day.
6. **The front door.** People who write to you first come before anyone you write to. [One study of web leads](https://hbr.org/2011/03/the-short-life-of-online-sales-leads) found that firms who tried to reach people within an hour were nearly seven times as likely to have a real talk with a decision maker as those who waited an hour longer. It's from 2011, and it shows a link, not a cause. Answering quickly is still free.
7. **The ladder.** It fills up from what you do with each draft. Made-up rows don't count. After 20 of your own, the owner may sign for one kind of message for 30 days. Only a short plain yes gets an answer alone even then. Saved answers and cold emails never go unread, and any change to the wording ends the signature.

You can stop after step 5 and have a good system. Your AI finds, drafts and keeps track. You read and press send.

## What you'd need, and what it costs

Prices for these services change often and depend on volume, so I'm not quoting them. Check each provider's own pricing page on the day, and write the date beside the number.

| Part | What to get | How it's usually charged |
| --- | --- | --- |
| Company and contact data | A provider whose terms allow outreach | A monthly plan, or credits for each record |
| Address lookup | Often the same provider | For each lookup, sometimes only when one is found |
| Address checking | A verification service | For each address |
| CRM | The one you already use. Ask for a test account | For each user, each month |
| Post scheduler | One such as Buffer, which can queue a LinkedIn PDF for a person's own page | Monthly, by connected page |
| LinkedIn steps | A to-do list. Your CRM has one, and so do sequence tools such as lemlist | Often part of what you already pay for |
| Calendar | The one you already use, through its official connection | Usually included |
| Posts to study | An hour of a person's time. | Free, or by the number of posts |
| Sending | A sales sending tool or an email service that allows cold outreach. Many don't, so read the rules | Monthly, by mailbox or volume |
| A sending domain | A separate domain from your main one, so a mistake doesn't harm your everyday email | Yearly |

To work out a budget, ask your AI for the numbers in the sample month's report. There, 18 contacts led to 8 people written to. You pay for lookups on more people than you write to.

## Look after the mailbox

An address with a bad name stays that way for a long time. Before the first cold email, have whoever runs your domain set up SPF, DKIM and DMARC. Those three records prove the mail is yours. Start each new mailbox at a couple a day and add more every two weeks. If a mailbox is new and gets one spam report or two bounces, the kit stops it and asks you to find out why. [Gmail asks](https://support.google.com/mail/answer/81126) senders to keep spam reports under 0.1% and never to reach 0.3%. The kit stops a mailbox at 0.1%.

Type each mailbox's numbers into `data/mailboxes.json` once a week, or ask your AI to. The kit can't look them up, and it can't tell if they're wrong.

## The law, briefly

This is a starting point, not legal advice. Ask a lawyer before your first campaign.

- **United States.** CAN-SPAM covers business email too. You need honest sender and subject lines, words that make clear it's an advertisement, a postal address and a working way to opt out, which you must honor within 10 business days. The penalty can reach $53,088 for each email. The kit puts all three lines in every cold note, and stops if one is blank. It can't tell whether your wording is enough, so ask. Check the current figure in the [FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).
- **Everywhere else.** Many countries are stricter, and some want consent first. That's why the kit holds anyone outside the United States. Don't add a country until you have legal advice for it.
- **Mail services have their own rules.** Gmail expects authentication, easy unsubscribe for marketing mail at volume, and very few spam reports. See the [Gmail sender FAQ](https://support.google.com/mail/answer/14229414).

## LinkedIn, plainly

LinkedIn [doesn't allow](https://www.linkedin.com/help/linkedin/answer/a1341387) software that scrapes its site or automates what you do there, and it restricts accounts that break the rule. Read the current page before you decide anything, because the wording changes. That includes an assistant that can click around your browser.

So this kit works out who, when and what, and a person does the steps by hand. Three reps with five invites a day each is about ten minutes' work.

Free accounts also get only a few [invites with a note](https://www.linkedin.com/help/linkedin/answer/46662) each month. Save the notes for people who fit best.

## The three locks

If you ever have a live sender built, the kit only asks for it when three separate settings agree. They live in three places so that one wrong edit can't open the gate. It also refuses while any part still uses sample data, while the practice date is on, or while the sender's address is a made-up one. After all that it still refuses, because there's nothing in it that can send.

This is a job for a technical person, working from `AGENTS.md`. These need to be true first:

- A named person owns the campaign and reads every reply.
- The reply reader works. The kit reads the inbox again for each message, at the moment it goes, and sends nothing if it can't.
- The first run goes only to addresses you own.
- The daily limit starts very low, in the kit and at the provider.
- You have tested the stop switch: an empty file with the word "stop" in its name, anywhere in the kit folder.
- When it isn't sure whether a message went out, it says "unknown". Then a crash can't turn into a second email.
- Opt-outs flow back from every tool you send from, including ones outside this kit.

## Look after the data

Real names, addresses, replies and call notes are personal information, and your AI's company receives whatever it reads. Tell people before you record or transcribe a call. Some places need everyone's yes, so ask every time. Keep these files out of shared folders. Decide how long you'll keep them, and delete them when that day comes. Keep the do-not-contact list, because that's how you go on respecting it. The kit writes each new no in one place, the `do-not-contact` folder inside the kit. Every campaign and every results folder reads it, and a reset leaves it alone. It also holds the ones you haven't decided about yet, and what people said on the phone. If you move the kit, take that folder with you. Two copies of the kit are two lists, so run every campaign from one.

Two things the kit can't stop. A no that lands in the second after its last look is seen next time. And if you write to somebody from your own mailbox without asking the kit first, it doesn't know.

A row in your own list may also have a name and a company, so it still works when somebody gets a new address.
