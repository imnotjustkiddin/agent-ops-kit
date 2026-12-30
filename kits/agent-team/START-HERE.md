# Start here: the ticket-to-done crew

This kit is a small crew of AI workers and the system that runs them. Tickets come in. A planner turns each one into a brief. A builder does the work. A reviewer who didn't build it checks the result. Work goes out without you only when it's a whole page you already said yes to, word for word, under the same name. Every other change comes to you with before and after, for one answer. It's undone if it breaks something, and if the undo doesn't work, you're told that too. You only see what needs you. And what goes wrong this week changes what happens next week.

The example is Juniper Bakery, a made-up shop. The crew looks after its website, which here is only a folder.

**The three workers are played by a stand-in**, which reads prepared replies from a file. Many of those replies are wrong on purpose, so you can watch the crew catch them. It costs nothing.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the two reports for me. Tell me in plain language what happened to T-242, T-245, T-248 and T-253. Then start that Monday again, show me the cards one at a time with the full draft, and wait for my decision on each. Never answer a card for me. After that, ask me, one question at a time, where my tickets come from, where finished work goes, which facts the crew may use, which kinds of work a person must always decide, and who that person is. Show me a plan before you change any file. Don't connect a paid model or raise a spending limit without my yes. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

First, two weeks of tickets: 14 arrive, 12 end up done and 2 are closed. Your AI opens two reports, the first Monday morning and a week later. Look for these on Monday.

| Ticket | What happens |
| --- | --- |
| T-241 | A customer says the hours are wrong, and he's right. He doesn't work here, so Mara gets a quick check |
| T-242 | The first try has the wrong price, and it's sent back. The second promises delivery, and the reviewer sends it back. The third is a front page Mara had already approved, so it goes live alone |
| T-243 | The planner calls a price change low risk. The kit raises it, and Mara, the owner, decides |
| T-245 | It passes review and then breaks the opening-hours sign. The crew undoes it |
| T-246, T-247, T-248 | Two hit the same expired login. The third isn't even tried |
| T-250 | It waits for an answer from outside. A week later the answer arrives and it carries on |
| T-252 | A stranger's email tries to give the crew orders. It's closed, and it's on Mara's list of what was closed |

Then compare T-244 with T-253. Both ask for a new page. The first is saved, but customers never see it, because nobody added it to the list of pages to publish. That was the fifth time, so the lesson became a rule. A week later the planner makes the same mistake and it's stopped before any work is done.

Judge your AI's explanation by one word. If it says T-244 was "done" on Monday, it's wrong. It was saved and not live.

## Now you're Mara

Next it runs that Monday again and brings you five cards, one at a time. Each has the full draft and a suggested answer. Two more are held back, because the crew may not ask for more in a week than you closed last week, plus five.

Then come two **quick checks**. One is a small change with before and after. The other lists the messages the crew closed without doing anything. If more are closed later, they come on a new list. They take one look each, so they don't use up the week's limit.

- Say yes to the gift card page. You should hear that it was **saved, but not live**.
- Say no to the price, and give a reason: "Not before the holidays."

Your AI should wait for your answer on each card. If it answers one for you, stop it. That decision is the point of the card.

## Then ask for these

| Say this | What you should see |
| --- | --- |
| "Tell me everything that happened to T-242." | Three tries, each with its reason |
| "Run it again with nothing new to do." | No worker is called and it costs nothing. That free check comes first every time |
| "Pull the plug in the middle of a build, then carry on." | It picks up where it stopped. Finished steps aren't done or paid for again |
| "Start two workers at the same moment." | The work is shared and no step is done twice |
| "Pretend nobody has looked for two weeks. Would we know?" | An alarm line for everything late. A crew that stops without a sound is the worst kind of broken |

## Make it yours

Say: "Interview me, one question at a time, and write a plan before you change any file." It will ask who may answer cards, which kinds of work a person must always decide, which facts the crew may use, where tickets come from and where finished work goes.

**Write your facts file yourself, or read every line of it.** The crew may use nothing else.

**What a trusted kind of work is for.** Some pages come back: the holiday notice, the closed-Monday post, the normal front page after a sale. When you say yes to one, you can add "and you may use this exact page again until 18 December". Up to that day, and once that kind of work has earned your trust, the crew can put it up without asking.

**Your yes is to the page you saw.** The card shows the whole page as it will be. If somebody changes that page before your yes is carried out, even a heading, you get a new card that says what moved. So two changes to one page on the same day can mean two answers.

**Everything else is a quick check, on purpose.** A new line, a moved line and a full stop all come to you with before and after. "Cinnamon rolls" is a true line. Under "No nuts" it could hurt somebody, and code can't read a page the way you do. We wrote 20 ordinary small jobs to try this. 16 needed a yes, and the 4 that went alone were pages already approved.

The bakery's history is made up, so ask it to clear that. Your crew has earned nothing yet, and clearing the history also takes back any trust that grew out of it.

**The stand-in only knows these fourteen tickets.** Your own tickets need a real model, and that isn't part of a Claude or ChatGPT subscription. `GOING-LIVE.md` explains the choices.

## What it can't check

- **Whether your facts are right.** It doesn't know if the price in your file is last year's.
- **Whether an approved page is still worth saying.** Until its last day, the crew may put it up again, even after somebody took it down. Give it a short date.
- **Every serious message.** Code looks for words such as ill, hurt, refund, gas, glass and bank, and those come to you before any helper reads them. "My lad's been poorly" has none of the words. If the planner closes it, it's on the day's list of closed messages. If it builds something instead, you see the message on that card. Read both.
- **Every condition.** The planner writes down what a job has to wait for, such as a date or a person's word. Code also looks for words such as "until" and "not before", and puts those sentences at the top of your card. An odd wording can slip past both. Your own yes is the last check, so read what was asked.
- **Who pressed yes.** A card records a name from your list and the date. It can't tell who was typing.
- **Whether you read the card.** Nothing counts how long you looked. If you've said yes twenty times without reading, slow down.

## What is real and what is pretend

| Part | In this kit |
| --- | --- |
| The queue, claims, checks, evidence, undo, live check, cards, ask limit, lessons, ladder and spending limits | Real code, and the same code that runs with a real model |
| The planner's, builder's and reviewer's replies | Pretend. They were written in advance |
| The website and the noticeboard | Folders. Nothing is published |
| Signing in to the noticeboard | Pretend. For real, you sign in yourself |
| Costs with the stand-in | Pretend. Worked out from the length of the text, at a real price |
| Mara's history from before December | Made up |
| Connections to real models | Real code, tested against a fake service. `GOING-LIVE.md` says what has been run with a real model and what hasn't |

## The other files

`GOING-LIVE.md` is for you. The rest is for your AI: `AGENTS.md` has its instructions, `ARCHITECTURE.md` is the map, and `TROUBLESHOOTING.md` explains every message.
