# Company brain

Ask three people at work why you stopped selling single rolls. You'll get three answers, and the person who really knows is on holiday. So you write it all down. A year later the folder has four hundred pages, two of them give different refund limits, and your assistant quotes the wrong one with total confidence.

Writing it down was never the hard part. This kit is the whole system around the pages. It decides what deserves a place. It keeps decisions, facts and rules apart. It knows which source wins when two disagree. It answers with the source, or says "Not in the brain" and names a person to ask. And every week it sits an exam, so you know whether it's any good.

It runs on Juniper Bakery, a shop I made up. See it there first, then fill it with yours.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node kb.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the report for me. Tell me in plain language why it found more pages than it answered questions, and why the fresh score didn't move. Then interview me, one question at a time, about the three things people ask me most, and write my answers as draft pages. Ask where each fact came from and whether anyone checked it. Put anything I don't know under Not decided yet. Then help me write 20 exam questions from things people really asked, with 4 that have no answer and 5 marked fresh. Don't guess, don't make a page current until I say so, and never turn on a rule for me. Finish by checking the pages, running the exam and listing what's left. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## Part 1. What you'll be shown (10 minutes)

One day at the bakery. People asked the brain 4 things: 3 were answered with a source, and 1 wasn't in the brain. It heard 12 things: 4 were filed after Mara, the owner, said yes, 1 was already there, 5 weren't kept and 2 need asking about. Then the exam:

| | Before the fixes | After |
| --- | --- | --- |
| Found the right page | 24 of 29 | 26 of 29 |
| Gave the right answer | 24 of 29 | 26 of 29 |
| Right, fresh questions only | 3 of 6 | 3 of 6 |

Your AI opens a report. Look for these.

1. **Two scores, not one.** Here they match, because this plain reader copies one line and stays quiet when it isn't sure. A chat assistant that writes its own answers can find the right page and still get it wrong. Most people only measure the first number. Your customers only get the second.
2. **The last line didn't move.** Mara rewrote eight sections and the score went up. The six fresh questions, which nobody studied for, stayed at 3. The fixes helped those questions and didn't make the brain any smarter. You'd never know without the fresh ones. It said "Not in the brain" to the other three, and all three are on a page, in other words.
3. **Five things weren't kept.** The mixer man being on his way is news, not knowledge. "We might open Mondays" isn't decided. An email from outside tried to raise the refund limit.
4. **Dev says rolls are $26. The page says $24.** The page wins, because somebody checked it against the price card. Dev might still be right, so Mara gets a card.
5. **An agent wanted a new rule.** It could propose it. It couldn't turn it on.

The answers in this demo come from a very plain reader in the kit. It answers only when one line, with the heading over it, has every word that matters in the question, and holds the sort of thing you asked for: a price, a time, a name. Then it copies the line, and gives you the rest of the section too. If nothing fits, it says "Not in the brain" and names a person. It matches words, not meaning. So it turns away a lot of fair questions, about half when they're worded in a way nobody planned for. Now and then it still copies a line that misses the point. A good assistant would do better, and you can put yours through the same exam in Part 4.

## Part 2. Make your first pages (about an hour)

**1. Read a finished page.** Ask to see the bakery's refunds page. The top says who owns it, when somebody last fixed it, and when it needs reading again. Then comes the rule, with the number in it. Then what staff can do alone, and what needs Mara.

**2. Pick three questions.** Which three things are you most tired of answering?

**3. Say: "Interview me about these three, one question at a time, and write a page for each."** It should write only what you tell it. Each page needs these at the top, so expect to be asked:

- **Owner.** One person. A team can't be asked why a page is wrong.
- **Read again by.** Prices, a month or two. A how-to, three months. Company history, a year.
- **Who can read it.** Everyone, or managers for costs and contracts. Managers' pages go in the second folder, `my-managers-pages`. Move that folder somewhere only managers can open. That's the lock. The word "managers" on a page isn't one.
- **What kind it is.** How things are now, a rule people must follow, or a decision and why. One page, one kind.
- **Where it came from**, and whether anybody checked the real thing. "Dev said so" and "I looked at the price card" aren't the same.
- **For a rule, who said yes to it.**

**4. Name the topics where a wrong answer hurts someone.** Allergies, safety, law, money: whatever yours are. For each, say which section to read out and who decides. On those topics it reads out the whole section and names that person. If the page is late for its review, or nobody checked it, it reads out nothing and sends people to them.

**5. Read each page and say "make it current"** only when it's right. Until then it's a draft, and drafts aren't used.

Read every word, and look for codes, addresses and anything about a person. Then say "I've read it, and nothing private is on it." The kit remembers those exact words. If anything on the page changes, the page stays out of the file you share until somebody reads it again. For a rules page, write your own name and today's date at the top instead. Do that the same week, because an old date with no record behind it doesn't count.

**6. List your key facts.** Ask: "Which prices, times and dates are on more than one page?" When one changes, every copy has to change.

**7. Put one date in your calendar.** The first of each month, ask which pages are overdue. A knowledge base nobody checks becomes a confident liar.

To use the pages in ordinary chats, or share them with your team, follow `LOAD-IT-INTO-AN-ASSISTANT.md`.

## Part 3. Ask it to check itself

| Say this | What you should see |
| --- | --- |
| "Check the practice pages with the mistakes in." | 4 pages, 7 things to fix, each with the page and the line. Ask it to fix one, and 6 are left |
| "Is anything gluten free?" (about the bakery) | The whole section from the allergens page, its heading, and that Mara decides |
| "Do you deliver on Sundays?" (about the bakery) | "Not in the brain. Ask Mara." No page covers it, even though one mentions Sunday |
| "Now check my pages." | At first, every blank you haven't filled. That's your to-do list |
| "Change one price on one page on purpose, and check again." | It finds the page that disagrees. Have it changed back |

The check on facts looks for words you list, such as "sourdough loaf" beside a price. It also points at two pages that say nearly the same thing with a different number, a different count, or "never" on one side only, and at a day that's open on one page and shut on the other. It misses plenty. On eight made-up clashes it hadn't seen before, it found five. "Walk-ins are welcome" and "We only see people who booked" went straight past it. A person has to read for those.

## Part 4. Give your assistant the exam

1. **Write it.** Collect 20 questions people really asked. For each, say which page answers it and what a right answer must include. Give 4 of them no answer. Mark 5 as fresh, and never fix a page because of those.
2. **Ask for the question sheet without the answers.**
3. **Paste it into a new chat** that has your pages and doesn't have the exam. If the one that sits the exam can see the answers, the score means nothing.
4. **Bring its answers back** and say: "Mark this."

Every miss comes with its cause. "It found no page" means your page doesn't use the words people use. "Right page, wrong answer" means the answer is buried, split across two places or left unsaid. Those need different fixes.

The marking looks for words. It can pass a clumsy answer and fail a good one said another way. Read the misses yourself.

## Part 5. Feed it, a little every day

Tell your AI what you heard, or give it your meeting notes. For each thing it should ask:

- Would someone ask why in three months?
- Would it be costly to work out again?
- Is it a choice or a fact, and not how something is going?

The third must be yes, and at least one of the others. Then it shows you what it would file and waits.

**Read each one before you say yes.** The kit refuses things that look like passwords, codes and account numbers. It can't tell a private story from a fact about the shop, and nobody's code can. So its log and its report hold none of the words until somebody you've named has read them. Say "I've read these, nothing private" for the ones that are fine. Say no to the rest, and delete them from your list yourself.

Only the people you name, or the page's owner, can say yes. A yes covers those exact words for seven days. If the words or the page change, it asks again. Nothing is ever filed without a person, however long the good run. "Regulars get their coffee free" looks like a fact and works like a rule, and no code can tell. So if something says what people can, must or needn't do, say no and have it handed in as a rule. If the page already has that heading, the new text replaces the old, so you never get two versions. You're shown what would come off the page first. If that's more than one sentence, or something you weren't shown, a yes stops and lists the lines. Then you choose: keep them, or take them out. Decisions are the exception. They're never edited, only added to.

**Your AI can't turn on a rule.** No command does it, on purpose. If you want a proposed rule, open the page yourself in any text editor and write the rule in. At the top, put your name after `enacted_by:` and today's date after `enacted_on:`. If the words of a rules page change later without a newer date, the page isn't used until you've looked. It's kept out of answers and out of the file you share, and the check says so. The same goes for a page about allergies, or any other topic on your careful list, and for a page that doesn't say what kind it is. A line about one of those topics is held on any page, not only its own, until the person who decides has read those exact words and they've been checked. Any other page that changed is still used, with a plain warning that nobody has read it since.

**The careful list is yours, and it's only as good as its words.** Your AI keeps it in `kb.json`. A word on it also covers longer words that start with it, so "nut" covers "nutty" and "nutless". It can't guess a word that isn't there. The bakery's list has "dairy" and "milk" and no "lactose". So "The rolls have no trace of lactose" could be read out with nobody's name on it, and the check would still pass. Ask your AI to show you the list. Add every word a customer or your staff might use, and read any page about these topics yourself. While the list is blank, no line is held this way.

Here's the limit. The kit checks that a name is on your list. It can't check who was typing. The report shows every change with a name and a date, so look for your own name on things you don't remember.

**To take something back,** say: "Put back what that section said before." It works for anything the kit replaced.

## Which source wins

1. A rule a named person turned on
2. A dated decision with a name on it
3. A register somebody checked against the real thing
4. Something one of us said
5. Anything from outside, or that nobody has confirmed

On the same step, newer wins. From the same day, a person chooses. The loser is never quietly dropped. It becomes a card for the page's owner.

## How to know it works

- The exam's second score goes up over a month, and so does the fresh one.
- It says "Not in the brain" and names a person for all the questions with no answer. One invented answer is worse than three misses.
- Someone who doesn't know the answers can get them without asking you.

## What not to put in here

Passwords, door codes, bank details, health information, or anything private about a customer or a coworker. The kit looks for some of these and can't catch them all. Words you file stay in its hidden log even after you change the page, so ask your AI to clear them there too. Questions are counted, and none of their words are kept, because a question can hold somebody's private life. If you want one on the list of pages to write, tell your AI you've read it and it's only about the business. What your AI reads goes to the company that runs it, so check your workplace's rules first.

## The other files

`GOING-LIVE.md` is for you. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI.

**Next:** [Answer from your own documents](https://jakehay.com/courses/retrieval/) teaches you to build this one part at a time.
