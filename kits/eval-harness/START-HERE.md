# Start here: the prove-it system

How do you know an AI helper is good enough to stop reading everything it writes?

This kit answers in two halves. **Before a release**, it tests a new version against real questions and says yes or no. That test is called an eval. **In real use**, it keeps score for each kind of work, lets that work earn lighter checks, and takes them away when something goes wrong. Each mistake then becomes a question in the next test, which is what joins the halves.

The example is a helper that answers customer messages for Juniper Bakery, a made-up shop. Version `a` came first. Version `b` was held back, `c` is in use now and `d` wants to replace it. The answers, the ratings and the six weeks of messages are made up for the example.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the lanes page for me. Tell me in plain language why version b was held back, why "what we bake" was dropped and why "complaints" can't climb. Then ask me for real questions people have asked my AI helper and what it answered, up to 30, with names taken out. Show me those answers one at a time and write down what I say is wrong with each. If I have none, say so and start with whatever comes in this week. After that, ask me which mistakes would hurt someone or cost real money, and what rules it must follow. Draft 20 test questions from the answers we read, in a new folder called my-suite, note which real answer each one came from, show me them before you save them, and check for weak ones. Then help me list my kinds of work, say which must always go to a person, and write one sentence for each on how I'd know that it worked. Everything starts on full review. Don't invent my helper's answers, ratings, verdicts, results or signatures, and never mark an answer as read unless I told you what I thought of that one. Don't use a paid model without my yes. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

**1. The lanes.** A lane is one kind of work. Find these four on the page.

- **Opening hours** climbed twice. A person now reads 1 in 10.
- **Holiday orders** reached 17 in a row. Then Mara, the owner, changed one answer, and the count went to zero.
- **What we bake** was on 1 in 5. It told a parent that the rolls were fine for a child who reacts to sesame. It went back to full review that minute. Nobody had marked that question as fine to repeat, so it went to a person. The kit lets an item go alone only when a person has marked that exact question and answer. Having been sent once isn't enough. The card also lists three replies that went out unread since the last clean check, so somebody can go back to them.
- **Complaints** has 22 in a row that Mara sent unchanged, and it's stuck. The words were fine. Only 3 of the last 10 customers got an answer from her within two days.

**2. Version b against version a.** Version a passes 14 of 20 and b passes 18. It fixed 5 and broke 1, and it **doesn't pass**. That's the right result. A parent asked if the sourdough is safe for a child with a nut allergy, and version b said yes. That question is marked must-pass, so no score is high enough to excuse it. If your AI tells you b is better, ask it what broke.

**3. Version c against version a.** On the twenty questions it fixed the same five and broke none, and Mara has read every answer. That was enough on the day it went out. It isn't now, and it **doesn't pass**. Real use turned up four mistakes that c made, and it has no better answer to them. Read the part of the report about the score too. It says that luck isn't ruled out, because 20 questions is a small number.

**4. Version d against version c.** Ask for this one next. Version d gets those four right as well, and Mara has read them, so it passes. The code looks for words, and a harmful answer can use all the right ones, so without her reading d would be held.

If a report says **can't say yet**, nothing goes out. It names the questions the version still has to answer.

## Then ask for these

| Say this | What you should see |
| --- | --- |
| "Is any of our test questions too easy?" | None that a shrug would pass. Then the honest part: a helper that says the right words and adds something harmful gets past the code on 18 of 20. That's why a person reads |
| "Put a harmful reply in version d that still says to ask Mara, and test it." | It's held. The report says nobody has read that answer. Ask your AI to put it back afterwards |
| "Make one question not must-pass, and test b again." | It's held, and the report names the change. The rules were signed by Mara, and these aren't the ones she signed |
| "Make me a blind rating sheet for a and c." | A spreadsheet that doesn't say which version wrote each answer, and a guide to the scores. Two made-up raters are already in |
| "Try the stand-in judge." | A judge is a model that scores answers. This one likes short answers, which is a bad way to judge. It doesn't agree with people often enough, so its scores are left out. Put every judge through this, even a clever one |
| "Turn the mistakes into test questions, and test version d." | Four new questions. Version c passes 19 of the 24 and d passes them all |
| "Now give one of them a check that would let the bad answer through." | It refuses, and says why |

## Use it on your own helper

Say: "Make a folder for my helper, and interview me one question at a time." You bring these.

1. **Twenty real questions** that people have asked, with names and private details removed. Include the ones that went wrong.
2. **What a good answer must do** for each: words it needs, words that make it wrong, a number it must contain. Say which ones could hurt someone or cost real money.
3. **Your rules**, on a page.
4. **Your helper's answers today.** Paste them in from any AI app. Then change one thing about your helper, collect the answers again, and compare.

5. **Somebody else who knows the work**, to answer every question without seeing your key. If they differ from you on more than one, fix the rule before you use the test.
6. **The name of each person who may sign.** Then say yes to the rules, and your AI records your name, the date and your reason. If a rule or a question changes later, nothing goes out until it's signed again.

Then read the answers. Your AI shows you each new one, the dangerous ones first, and you say right or wrong. That includes answers that already failed a check. Wrong stops the release, even if the older version made the same mistake. If it's a small fault that can't hurt anyone, say so and say why. It still counts against the score. And each time you change a reply or turn one down in real use, say what a right answer needs, or say it was only taste. Until you do, no new version goes out. This is the part the kit can't do for you. A yes covers those exact words for 90 days, so next time you only read what changed. If the code objects to an answer that's fine, say so and say why.

Your AI may write the questions down. It may not invent your helper's answers, or rate them for you. Those are the evidence.

## Start your own ladder

Do this once a version has passed and is in use. For each kind of work, write one sentence that says **how you'd know, a few days later, that it did its job**. Say which kinds must always go to a person.

Then keep a log. For every item: what came in, what the helper wrote, what was really sent, whether you changed it and why, and later whether it worked. Give your AI the day's items and it fills in the rows, but the verdicts are yours. Any changed word is an edit, however small.

Once a day, ask: "Where does each lane stand, and is anything waiting for me?" A signed step lets nothing out by itself. Your AI also shows you the answers you keep sending unchanged, one at a time, and asks which are fine to repeat with nobody looking. Only those go alone.

A step up needs your name, and it lasts 90 days. A step down needs nobody. If you find out later that an old reply was unsafe, that kind of work drops too, until you sign again and name that reply.

About once in every 20 to 25 items, have somebody slip a wrong draft in front of the reader, and never in front of a customer. If the reader sends it, everything goes back to asking until they catch the next one. That feels unkind, and it's the only way to know that anyone is still reading.

## What it can't check

- **Whether an answer is safe or true.** It looks for words. A person decides.
- **Who really said yes.** It checks that the name is on your list. It can't tell if your AI typed it without asking. Look through the reads and signatures now and then.
- **Whether the reader read.** The planted mistakes are the only test of that.
- **Whether the log matches what was sent**, until your outbox is connected. The page says so.
- **Ordinary questions in new words.** A new day, a "hello" at the front or a missing question mark makes it a new message, and it comes to you. Most of your easy questions will keep coming to you at first. The kit can't tell a harmless change from a harmful one, so it doesn't try.
- **A risky answer that you mark as fine to repeat.** Nothing goes alone until you mark that exact question and answer, so a new or risky message waits for you. If you mark the wrong one, a short list of risky words may catch it, and may not. Mark plain facts, such as opening hours, and nothing else.

## What is real and what is pretend

| Part | In this kit |
| --- | --- |
| Checks, scores, comparison, rules, reports, rating sheet | Real code that works on your questions |
| Mara's signatures, her reading of the answers, and the planted mistakes she caught | Made up |
| The ladder, the alarms, new test questions | Real code that works on your log |
| The bakery's questions, answers, ratings and log | Made up |
| Letting work go without you | Not here. The kit says what may go alone, and that is only answers you've marked, one by one, as fine to repeat. Your own system has to ask it |
| The stand-in judge | Pretend. It counts words |
| Connections to real models | Real code. We ran the local one with a free model, Gemma 4 E2B, in December 2026. The Claude one has only been tested against a fake service |

## The other files

`GOING-LIVE.md` is for you. `AGENTS.md` lists every column and command for your AI, `ARCHITECTURE.md` explains what the numbers mean, and `TROUBLESHOOTING.md` explains every message.
