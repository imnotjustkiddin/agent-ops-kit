# Going live

Connect one thing at a time, in this order. Each step has something to prove before the next one starts. Your AI does the connecting, and the technical steps for it are in `AGENTS.md`. You decide, and you check the last column.

| Step | Connect | Costs to check | Prove first |
| --- | --- | --- | --- |
| 1 | A model, with the sample tickets | Free on your own computer, or a few cents | It keeps to the rules. Read ten tickets from start to finish |
| 2 | Your facts, in place of the bakery's | Nothing | Read every line out loud. Is each one true today? |
| 3 | Your tickets, read-only | Nothing | Run it twice. The second run takes in nothing new |
| 4 | A test copy of your website or system | Usually nothing | Break it on purpose, and watch the crew put it back |
| 5 | The real one, with every kind of work on hold | Your time: a card for each ticket, and later a quick check for each new change | Twenty right in a row in one kind of work, and a week later still right |
| 6 | A schedule | Nothing | Turn it off for a day. Does the alarm tell you? |

**Before step 2**, say: "Clear the made-up history so every kind of work starts on hold."

## Step 1 is the hard one

The crew needs a model of its own. Your Claude or ChatGPT subscription runs the assistant you talk to. It doesn't cover a system like this one calling a model by itself. You have two choices.

**A model on your own computer.** Free, private and slower. A program called [Ollama](https://ollama.com) runs them. Ask your AI if your computer has enough memory, and let it do the set-up after you say yes. [Run a model on your own computer](https://jakehay.com/courses/local/) explains it.

**A pay-as-you-go account**, such as the [Claude Platform](https://platform.claude.com). It's separate from a subscription. As of December 2026 there is no free tier, and the smallest credit purchase is $5. The account gives you a key, which works like a bank card number. Never paste it into a chat. Have someone technical put it in place, and set a monthly limit in the account first.

The kit has its own limits as well: $1 for a run and $0.50 for a ticket. One reply that ignores its length limit can go past them, so the account's own limit matters. A ticket that goes well takes 3 calls to the model, and one that's sent back twice takes 7 or more. I can't tell you the exact cost in advance, because these models think before they answer and you pay for the thinking. If a schedule starts the crew every two hours, that's twelve limits a day.

**What has been run, and what hasn't.** In December 2026 we ran an earlier version of this kit, a team of four that wrote one notice, with a small free model called Gemma 4 E2B. It finished both times, in 5 minutes and in 9. Both drafts passed every check, and both had a mistake that a person should stop. One told customers "Please do not promise delivery", which was a note to staff. The other said to order "in-store or via email", and nothing it had been given says that. This larger crew hasn't been run with a real model yet, so start with one ticket and expect some refused replies.

## Two questions to ask before you use the real place

- "How do you know it's live?" The right answer is that it looks from outside, as a customer would. If it reads its own saved copy, every release will look fine.
- "What can this account do?" It should reach this one place and nothing else. The account that reads tickets should only read, because strangers write to it.

Messages from staff and messages from strangers have to arrive by different doors. Anyone can type "I'm the owner" in an email.

## A schedule, and something that watches it

Every two hours is plenty to begin with. A run with nothing to do costs nothing. Have the alarm run from somewhere else, on another computer if you can. If the crew's computer is off, an alarm on the same computer is off too. **Until you set this up, nothing watches the crew.** The alarm speaks only when something asks it.

## Before other people rely on it

- Decide who may answer cards. The kit checks a name against a list. It doesn't prove who typed it.
- Add your own words to the list that always goes to a person. It's an extra lock. The main one is that anything but a page you've already approved, word for word, goes to a person.
- A yes lasts five days, and it covers one exact page. If the page changes or the five days pass, the crew asks again. If you say a page may be used again, you give the last day, at most 90 days away.
- Read the list of closed messages every day it comes. The crew's word lists for serious messages and for conditions are short and in English. Something will slip past them one day.
- Read your provider's terms on how it stores what you send. Your tickets and facts go to it in full.
- The kit keeps the text of every ticket, including what customers wrote. Decide how long.
- Learn the stop: put an empty file called `STOP` in the kit folder, or tell your AI to. The crew stops before the next step that costs money or goes out.
