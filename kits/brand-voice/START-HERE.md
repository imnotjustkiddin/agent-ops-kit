# Teach it how you write, then let your edits do the teaching

Ask an assistant for "a friendly email in our voice" and you'll get the voice it gives everybody. It has nothing else to go on. This kit gives it something: lines you really said, words you'd never use, and a list of claims you can prove. Then it reads each draft and points at the parts that break your own rules.

The second half is what most voice guides leave out. You change a draft before you send it, and that change is the best lesson there is. So the kit compares the two. Make the same edit twice, and it asks if that should be a rule. If you say yes, every later draft has to follow it.

**It never sends anything.** A person reads each draft and sends it.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the page for December and tell me in plain language what it learned, which rule it dropped and why, and why it refused one draft. Then interview me with the questions in my-voice, one at a time. Fill in my voice bank, my do and don't list and my claims list using only my exact words and claims I can prove, and check every line against what I gave you. Ask me, line by line, if each one may be shared, and leave out anything private. Don't invent a line, a claim or a pair of drafts. Help me save three real pairs, a draft and what I sent, and leave out anything private. Finish by drafting one thing I choose, checking it, and showing me the claim behind every figure and reading me every line you can't prove. Approving and sending are my job, so never use my name to say yes for me. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

Two months at Juniper Bakery, a shop I made up, in nine steps. Look for these.

- **Step 1** finds a line in the voice bank that Mara, the owner, never said.
- **Step 3** turns her edits from November into a page of seven rules.
- **Step 4** shows one of those rules going wrong. She'd cut "cinnamon" twice, the kit asked, and she said yes. The rule was too wide.
- **Step 5** drops that rule, because in December she put the word back twice. Newer beats older.
- **Step 6** refuses a draft that was written from the old page.
- **Step 7** catches last year's price, turns away an assistant that tries to say yes for Mara, and stops at one line it can't prove until Mara has read it.

Then your AI opens December on one page, with each edit shown. Pick one edit and check that you'd call it the same thing the kit does.

Next, ask it to check the two sample drafts. The first has **14 things to fix**, including a box of rolls at $22 when the claims list says $24. The second has none, but it isn't called a pass. **Six lines** in it aren't in the claims list, such as "Everything goes through the same ovens", so the kit asks a person to read them. Read both drafts. Nothing in the first one sounds wrong until you check, and that's the lesson.

## Set up your own voice (about 90 minutes, once)

Three words you'll meet. A *voice bank* is a page of real lines, copied word for word. A *claim* is anything a customer could hold you to, like a price or "the best in town". A *setting* is where the words go: an email, a post, a letter.

**1. Do the interview (30 minutes).** Say: "Interview me with the questions in my-voice, one at a time." Talk, don't type, if your assistant has a microphone. You talk better than you write, and so does nearly everyone.

**2. Fill the voice bank (20 minutes).** Find ten things you sent and liked: emails, signs, texts, captions. Give them to your AI and say: "Copy the best lines word for word into my voice bank. Don't tidy them." Then ask it to check each line against the originals. A line counts only if it's a whole sentence, in a piece with your name on it that no AI helped write. A question, a note or somebody else's words won't do, and a line that can't be traced gets cut.

Next, it asks you about each line: may this be shared? Until you say yes, no draft can see it. That goes for the notes and habits on the page too. Take out customers' names, illnesses, debts and phone numbers first. The kit looks for them, but it can't know that "her boy stopped talking" is private. You can. A yes lasts a year.

Mix your samples. Ten emails teach it how you write emails. Add a sign, a text or a post, and one from a hard day. Then pick two or three edits you've made and say: "Put these on the page as before and after." An example teaches more than a rule.

Tell it whose voice this is, too. If it's somebody else's, ask them first and give your AI the date they agreed. When two people write differently, make a folder for each.

**3. Write the don't list (10 minutes).** Words you'd never say. Keep the starter ones you agree with. Then add at least five of your own. Nobody else can.

**4. Write the claims list (20 minutes).** Every price, time, number and promise you use, and where the proof is. If you can't find proof, it goes under "Claims we never make" until you can. This is the page that keeps you out of trouble. When a price changes, end the old claim and add a new one. Don't write over it. If there's a line you use all the time, such as "Open until 3pm", add it word for word, and you won't be asked about it again. A claim can't be about one customer, because it goes in front of every writer. The kit refuses one that names somebody. If the name is a town or a product, tell your AI and it won't ask again. Tell it the things you sell, too, so it knows the everyday words of your shop.

**5. Say who can approve (one minute).** Give your AI the names of the people who may say yes to a draft. Often that's only you. No other name works.

**6. Try it (10 minutes).** Ask for something you really need to write. Then: "Check it against my voice files. Show me the claim behind every number, and read me every line you can't prove."

To use your voice in ordinary chats too, make a project and give it the files. `prompts/4-set-up-a-project.md` has the words to paste.

## Let it learn from your edits

Do this for a month before you judge it. It asks only after it sees the same edit twice, so the first week will look empty.

| When | Say this |
| --- | --- |
| Before you touch a draft | "Save this draft as it is." If you change it first, the lesson's gone |
| After you send it | "Here's what I sent. Save it beside the draft." Paste only your own words. Leave out anything private, or say it's private and it won't be opened |
| Once you know | "That one worked", or "that one didn't" |
| Once a week | "Compare my drafts with what I sent, show me the rule page, and ask me about each edit I've made twice." Nothing becomes a rule until you say yes to the exact words. Say no to a fact, to anything private, and to anything meant for one person. If a rule is wrong, say what you do want. What you say counts at once |
| Once a month | "Show me the month on one page." |

| How much of the draft you kept | What it's called |
| --- | --- |
| 95% or more | As is |
| 70% up to 95% | Light edit |
| Under 70% | Rewrite |
| You didn't send it | Not sent. It only teaches something if you say why |

The number is how many words the two have in common, in order. Swapping "can" for "can't" keeps nearly every word, so read the edits and not only the score.

## Saying yes to a draft

Every fact is either in your claims list, word for word, or it isn't. If it isn't, the kit can't tell whether it's true, so it shows you that line and waits. You only see those lines. A hello, a thank you, a question back and "let me know" carry no fact, so it doesn't ask about them. In my tries, on made-up replies it hadn't seen, a bit under half had a line or two to read. Read each one. A dropped "not" is easy to miss, so look for that first.

- **Your yes is for those exact words.** Change one and it no longer counts.
- **It runs out after five days**, or sooner if a claim behind it ends or changes. Right before you send, ask: "Does my yes still hold?"
- **You speak first, unless it's a plain question.** "Are you open on Sunday?" or "Can I order two loaves?" gets drafted straight away. Your AI reads each message and says routine or not sure, and the kit checks the wording as well. If either one has a doubt, you're asked what you want to say first. One word will do for an everyday message: "Routine." Together they can still miss one. A hard message in plain words, like "Will you be at the service on Friday?", looks like any other question. So read the message as well as the reply.
- **A subject line gets checked too.** It has to sit with the rest of the words. The kit refuses a draft with one tucked in among the labels at the top.

The kit checks the name on a yes against your list. It can't see who's typing. Your AI could use your name, and nothing in the folder would stop it, so only ever say yes in your own words, about one draft at a time.

## What the check catches, and what it can't

| It catches | It misses |
| --- | --- |
| Any figure with no matching claim: prices, times, dates, percentages, and "twenty dollars" | Whether a sentence is true. It only knows if the sentence is in your claims list |
| A sentence that isn't in your claims list | A fact tucked inside a thank you, a question or an offer to help. It looks for the common ones |
| A day that doesn't match your opening hours or a closing date | A day about anything else. It hands you the line |
| Your listed words, and "best" or "guaranteed" with no proof | A dull sentence, or a cold one |
| Gaps nobody filled, like [CHECK: the day] | A private detail with no name, number or illness in it |
| Quotes of four words or more that aren't in the voice bank | A quote with no quote marks around it |
| Claims past their date | Whether the proof is any good |
| Phrases you've said to leave out, in that setting | A new phrase that's just as bad |

You'll only see PASS when every line matches a claim or carries no fact the kit can see. A pass doesn't mean the draft is good, either. Read it out loud.

## How to know it's working

- Take one of your drafts and one by your AI. Show both to someone who knows you, with no names on them. If they pick out the machine's right away, ask which sentence gave it away. That's your next rule.
- Over a month, the same edit stops coming up.
- If everything sounds the same, your bank is too small. Add lines from a hard day as well as a good one.

## Rules I'd keep

Never put a line in someone's mouth. Never let an assistant say yes for you. Never use another person's voice without asking them. Keep names, health details and private messages out of the voice bank.

## The other files

`GOING-LIVE.md` and `editing-checklist.md` are for you. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI.

**Next:** [the marketing and content course](https://jakehay.com/courses/content/).
