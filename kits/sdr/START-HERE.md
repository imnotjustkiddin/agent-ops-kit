# Start here: the sales development system

This kit runs a small sales team's month on made-up data. It starts with market notes and each rep's own posts. It finds companies, drafts messages, works the replies, books a call, writes up what was agreed and looks after the customer. At the end it says what to change.

**It can't send email or touch LinkedIn.** Where a real system would send, this one writes a text file into a folder called `outbox`. LinkedIn steps become a to-do list for a person. You can't change that by accident.

The example is Loop, a made-up bike shop in the made-up town of Marlow. Loop offers workplaces a one-hour class on fixing a flat tire. Sam owns it. Wren, Luca and Odette sell it. Every company, person, post and address in here is made up.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the main page for me. Tell me in plain language which rep could send invites and why, who was written to, which count went back to zero, who said no and what stopped, how the call got booked, which part of the system is weakest and what a person still has to do. Then ask me, one question at a time, who my customers are and how I know, which job titles I write to, which companies we already know, what I offer and where the finished copy of it is, who my reps are and one true story from each of them. Ask me to approve each sentence a cold note may use, one at a time, and ask how I know it's true. Then show me the reply wording, the invite and message templates, and the questions people ask me most, and change them to fit what I sell. Read every new reply yourself before the word lists do. Show me each change before you save it. If I can't name a source for something, save it as proposed. Keep using made-up companies and people. Don't connect a real service, don't build anything that sends, don't automate anything on LinkedIn, and don't approve a message I haven't read. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

Four weeks go by in a few seconds: 4 to 29 January 2027. Your AI should walk you through these seven moments.

1. **Mon 4 Jan.** Luca's post S6 is held. It copies one of Wren's.
2. **Tue 12 Jan.** Wren and Odette may send LinkedIn invites. Luca may not, because he has two live posts and needs three.
3. **Thu 14 Jan.** Nineteen replies in a row went out with no changes. Those 19 are made up and come with the kit. Wren edits the twentieth, and the count goes to 0.
4. **Thu 14 Jan, later.** Three people write to Loop first. One sent the form twice and gets one answer. One asked about price, so a person writes that. One already knows Sam, so he stays with Sam.
5. **Wed 20 Jan.** Colin picks a time. The kit says "booked" only after the calendar shows a record.
6. **Fri 29 Jan.** One reason for writing reached 160 people and got no real replies. The kit proposes dropping it. Sam decides.
7. **Fri 29 Jan, later.** The kit grades all 25 parts and picks one to work on. It's the reply desk. The messages were fine. About one reply in four was answered late.

It should end by saying that all the records agree and nothing was sent.

Then it opens a page that links to everything. Look at these.

- **Every part, on one page** shows all 25 parts, what you can change in each and what A+ means. The box at the top is the one to work on.
- **The pipeline board** shows each person's stage and the proof behind it.
- **The reply desk** shows who is owed an answer. Beside each draft you see what we want, the move, the sales method and the tests it passed.
- **Twenty in a row** shows each kind of message and its count. A full count still sends nothing. Sam has to sign for that kind, after 20 of your own.
- **Every yes** shows who approved each message, when, and the exact words.
- **Colin Marsh, start to finish** is one person's whole path. Pick any step and check that there's a record for it.
- **The carousels.** Print one to a PDF and you'd have a file you could post.

## Now you decide

The demo decided everything for you. Say: "Start again, and stop for me at every decision." This is what should happen.

1. It shows which market note set each rule. Two notes aren't used, because nobody has approved them.
2. It shows 16 messages, two for each of 8 people, and a four-letter code at the bottom of the page. Read the two for Ines and Omar, and approve only those. Your AI records it as Sam, because only people on the team list can say yes. **2 go to the outbox and 14 wait.** Twelve wait because you haven't approved them. Two are follow-ups, and those wait five days.
3. Ask to jump to 15 January and see the reply desk. Ines and Omar are both late. They wrote on the 13th, and the rule is eight working hours. Omar asked about price, so there's **no draft** for him. A person answers prices.
4. Ines's draft is waiting at 19 of 20 in a row. Change a few words and say "send my version". The count goes to **0 of 20**. That's the rule working. One change means the draft wasn't ready.
5. Ask to jump to the 18th. Nothing goes out, because both people wrote back. The kit reads the inbox again before each message, so a no that came in a minute ago counts. It counts for the older draft you already had open, too.

If your AI approves a message you haven't read, stop it. Your yes to the exact words is the whole point of that step.

Want to see it refuse? Say: "Try the broken files." It stops, and names the file and the problem in one sentence each time.

## Make it yours

Say: "Interview me, one question at a time, and show me each change before you save it." You'll be asked for these.

1. What you know about your buyer. Each fact needs a source, a link, a date and a grade. If you can't name a source, it stays a guess and isn't used.
2. Your reps, and which industries each person looks after.
3. One true story for each post, from the person whose name goes on it. Neither the kit nor your AI makes one up.
4. What you offer, job titles you write to and ones you never do, countries and your postal address. If you offer something free, make it first. The kit stops if there's no finished copy.
5. Every sentence a cold note may use, with how you know it's true. A sentence nobody approved can't go out, whatever it says.
6. The words for replies, LinkedIn notes, reminders and web forms. They still talk about flat tires until you change them. The kit doesn't check these against your approved sentences, so read them slowly.
7. The questions people ask you most, with your answer to each. Your AI can then put the right answer in front of you.
8. Which states in your customer records are fine for a cold note, such as "new". Everything else is left alone.
9. Who you already know. Those companies get a request for an introduction, not a cold note.
10. The bar for each part. The ones in the kit are house rules to start from. Set yours before you look at results.

When you want a real first list, paste this. It finds companies and sends nothing.

```text
Find 25 real companies that fit my customer rules. Put them in a table with the name, website, town, size, industry, one public thing that happened in the last 90 days, its date and the link where you read it. Open every link yourself. If you can't find something, leave it blank and never guess. Beside each one, ask me whether anybody on my team already knows them. Don't look for people's email addresses yet, don't write to anybody, and don't approve anything for me. Then show me the five you're least sure about, and why.
```

Open the links yourself for the companies you'd write to first. Then tell your AI which ones say what the table says.

After your first month, say: "Grade every part, and tell me the one to work on." Do that one thing. Ask again next month.

Keep using made-up people until you have read `GOING-LIVE.md`.

## What the kit can't check

These need you. The kit says so where it matters, and it won't show a pass it hasn't earned.

- **Whether a link says what the note says.** It records who opened it and when. It takes their word.
- **Whether you read a message.** Your code shows which page your yes belongs to, and no more.
- **Whether you are who you say.** Your AI types the name you give it. The kit only checks that the name is on the team list.
- **Whether an approved sentence is true.** Somebody has to know. The kit makes sure there's a name, a reason and a date, and that nobody changed the words since.
- **Whether a person has left their job.** It only spots a job title that says so.
- **Your mailbox numbers.** Somebody types those in by hand.
- **Every way of saying no.** Your AI reads each reply first and quotes the words it relied on, and a list of words checks it after. Both can miss an odd one. So any reply stops the messages to that person, except a plain "I'm away until Monday". If a message comes from somebody the kit can't place, nobody gets a cold note until it has been read.
- **What a question is really about.** "Can somebody who can't stand for long come?" is a health question with no health word in it. Your AI should spot it. The kit can't, so a saved answer never goes out unread.
- **What people say away from email.** If somebody says no on LinkedIn or by phone, tell your AI, and it writes it down as a no.
- **Who a no covers.** "Please leave our whole company alone" is about more people than the one who wrote it. When a no names somebody else, or the company, nothing more goes there until you say who it covers. The kit also takes the same name at the same company as the same person, until you say it isn't. It can't match a married name or a nickname with a different family name.

## What is real and what is pretend

| Part | In this kit |
| --- | --- |
| Rules from notes, pattern study, copy tests, scoring, approved sentences, approval, limits, reply sorting, the desk, the ladder, booking checks, stages, the front door, reminders, mailbox limits, costs and the engine | Real code that works on any data in the same shape |
| Carousels | Real pages, made from the rep's own story. No AI model is used |
| Message writing and reply sorting | Real, and basic. Your AI reads each reply and says what kind it is. Word rules check it, and anything that could still be a no goes to you. The readings of the sample replies come with the kit. If nobody has read a reply, one unknown word means no draft |
| Reading old mail into cases | Real, and basic. It looks for plain phrases such as "We decided to" |
| Companies, people, posts, addresses, news, replies, last season's totals, costs, mailbox records, web forms, tests | Made up |
| Finding and checking addresses, customer records, the post queue, the calendar | Pretend. They read and write files |
| LinkedIn | Pretend. Tasks go into a list, and who accepted comes from a file |
| Sending | Pretend. It writes text files |
| The people who approve things in the demo | Played by the demo |
| The date | Fixed in January 2027, until you change it |

## The other files

`GOING-LIVE.md` covers accounts, costs, law and the locks on sending. Read it before you use a real address. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI.

## Upgrading existing output

Use a fresh `--out` folder. Old manifests could claim manually edited files and are no longer accepted for reset. Keep a copy of your old state, check the opt-out list and reconcile earlier work before continuing. Use one writer per output folder.
