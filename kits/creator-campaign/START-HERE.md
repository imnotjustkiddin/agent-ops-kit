# Run a creator campaign, from first look to final report

A creator is someone with an audience who trusts them. A creator campaign pays a few of those people to tell that audience about something. It goes wrong in ordinary ways: the wrong person, no written deal, an ad nobody labeled, and a report that says "great engagement" and leaves out the money.

Here's a page for each step, in order. Every page comes twice: once filled in, once blank. They're ordinary spreadsheets and documents.

It goes wrong between the pages, too. Somebody pays for a video that never went up, or posts the version that was sent back. So each creator gets one id, like C1, and it goes on every sheet. The kit follows the ids and tells you where two sheets disagree.

**Nothing here sends a message, posts a video or pays anyone.** People do those.

## The example

Loop is a bike shop I made up, in a college town I made up. It runs a Saturday class, "Fix Your First Flat". A seat costs $45 and leaves $30 after parts. There are 40 seats, and about 12 people come. Sam, who owns it, has $6,000 and six weeks to get that to 32. The campaign is called Campus Ride. The creators and results are invented too. The sums are real, and you can check them.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the campaign page for me. Tell me in plain language why the campaign can't pay for itself in six weeks, why Priya couldn't be paid on 17 February, and what the sheets you broke on purpose showed. Follow creator C1 through every sheet with me. Then make a blank copy called my-campaign and interview me, one question at a time. Start with the names of the real people who may approve, sign, pay and decide, then fill in the numbers and the audit. Tell me my break-even before we plan anything else. Don't invent facts, creators, rates or results. Leave a gap where I don't know. Approvals, label checks, payments and decisions are things a person did, so never fill those in unless I tell you they happened. Finish with a list of the gaps. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

1. **Will it pay?** The first line says no. Loop needs 200 extra seats to pay back $6,000, at $30 a seat. It has 28 empty seats a week for six weeks, which is 168. Do that on a calculator. It can't earn its money back in six weeks, however good the videos are. If your AI's summary doesn't say so plainly, ask it to.
2. **The campaign, step by step.** On 17 February it says Nia can be paid and Priya can't yet, because one of her videos isn't up.
3. **Four things broken on purpose:** the wrong approval, the wrong payment, one word changed in a video after the yes, and a yes with an AI's name on it. All four get caught.
4. **One rough cut, read line by line.** It says which lines are proved and which ones Sam has to settle.
5. **The campaign on one page.** Then the next campaign starts from what this one learned.

Pick any payment on that page. You should be able to get from it to the video, the approval and the deal in under a minute. Ask your AI to follow creator C1 through every sheet with you.

## The pages

| Page | What it decides |
| --- | --- |
| 00 people | The real people who may approve, sign, pay, decide or check. **Fill this in first** |
| 00 numbers | The numbers everything else depends on, and the line that makes you stop and look |
| 01 audit | What's true today, and the opening nobody has taken |
| 02 strategy | One objective, one kind of person, one message |
| 03 budget | Where the money goes, and what's held back |
| 04 sourcing, creators, comparison | Everyone you thought about, scores, and who to hire, with reasons. **Each one gets their id here** |
| 05 outreach and log | The first message, one follow-up, and who answered |
| 06 term sheet and deals | What both sides agreed. For learning, not legal advice |
| 07 brief and facts | What the creator must do, must not do and gets to decide. Every fact they may say, with the proof |
| 08 disclosure checklist | Whether people can tell it's an ad |
| 09 approval log | Which exact file was approved, by whom, on what day, and why |
| 10 launch checklist and codes | Who does what before the day, and one code and link for each creator |
| 11 posts, measurement plan, weekly results, day readings | What went up, what you count, and where things stood at 7 and 30 days |
| 12 payouts and crisis sheet | Who's owed what, and the first hour if something goes wrong |
| 13 compare, first heard, final report, decisions, thank you | What happened, what it cost, what a person decided, and the last message to each creator |

The finished set is in `loop-example`. Yours is in `blank`. The sheets open in Excel, Google Sheets or Numbers, and do their own sums.

## Run your own

1. **Read Loop's folder in number order (40 minutes).** Watch how one page feeds the next. The audit finds that students think they need their own tools. The message answers that. The brief says it. The report tells you whether it worked.
2. **Say: "Make me a copy called my-campaign and interview me, one question at a time."** If you don't have a brand, use a shop you know, or run Loop again and make different choices. If you don't know something, say so. It should leave a gap and tell you who to ask.
3. **Put your own name on the people list.** Only the names on it can approve, sign, pay, check or decide. If your AI ever adds one, take it out. Say what each person does in plain words. The kit refuses a row that sounds like software. "Shop assistant" is fine. "Assistant" alone isn't.
4. **Give it your business name, spelled the way creators will say it.** It goes in one place, the NAME row of the facts sheet. "This is an ad for" only counts as a label with that name after it.
5. **Do the sum that hurts first.** Ask: "What's my break-even, and can I reach it while the campaign runs?" Check it yourself: budget divided by what's left from one sale.
6. **Write three pages before launch, whatever happens:** the measurement plan, the disclosure checklist and the crisis sheet. They're nearly useless if you write them afterward.
7. **Before you watch a cut, ask: "Read the captions and list every line that isn't on my facts sheet."** Then watch the video yourself. Look at the story frames and read the words under the post too, because each needs its own yes. Your AI will ask, "Yes as it is, or yes after a change?" Only the first one counts.
8. **Every morning while it runs, ask: "What's due, what's late and who can be paid?"** A missing Saturday count is late, and so is an answer you promised a creator.
9. **Finish with the report.** Put the answer in the first line and the bad news in the first half.
10. **Get the decision.** Keep, Reserve, Stop or Unsure for each creator, with a person's name and a date. The next campaign's list starts there.

A real small campaign takes six to ten weeks. A practice one, on paper, takes about a day.

## What a yes means here

A yes is for one file. The kit works out a short **fingerprint** for each video, which is twelve letters and numbers that change if one second of it changes. The kit opens the approved file and works that out again each time, so keep every approved video in the campaign's `cuts` folder. If the file is missing or changed, or a line in the log is half empty, there's no yes. The captions beside a video have a fingerprint of their own. If they change, the video needs a new yes. If a newer cut comes in, the old yes is over. If two weeks pass, somebody looks again. And the name on it has to be on your people list.

One post needs three yeses: the video, the story frames, and the words under the post. A new frame doesn't undo the video's yes. If you say yes and add a note, the kit shows you the note again, because "fine once she takes that out" isn't a yes. A price also has to be right on the day the post goes up.

## What it doesn't check

It checks arithmetic, ids, dates and whether the sheets agree. It says so each time it passes, and lists what it couldn't see:

- **Who really said yes.** It compares a name with your list. It can't tell who typed it, so read the names back now and then.
- **The video and the pictures.** It can't watch, hear or look. It reads captions and typed copies of the words, so compare those with what's really there.
- **Whether a caption is true.** A line passes if it says one of your checked facts in the same words or a very plain rewording, or if it's an ad label or a greeting. Lines with a claim, a number or your business in them come to you one at a time. Other lines come as one list called STORY, and a false one can sit in it. "Riding melts the winter off you" does. Read the whole list.
- **A half yes in clever words.** It knows "once she fixes it" and "haven't watched it". It doesn't know "good, minus the last line". That's why it shows you every note.
- **Whether a creator's viewers are enough.** It wants a number and something somebody saw. It'll accept 1%, and ask you about it.
- **The live post.** A platform changes a file when it goes up, so nobody can match the fingerprint afterward. A person has to look at the post on a phone.
- **The links and the audience.** Somebody opens each link, and somebody sees the creator's own screenshot.
- **The report's words.** It matches the headline to the sheets. Then it gives you every other line to read, because a boast can be worded a hundred ways.
- **Every hint about pay.** It stops a creator's name or exact fee on another creator's page. It reads every note, web page and sheet in the folder that isn't one of your own, and lists every other file it can't open, such as a PDF. It won't notice "she got twice what you did".
- **Every private detail.** It spots things shaped like a bank number, an address, a phone number or an email. It'll miss others.

Your AI should never fill in for a person who hasn't looked.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| Your AI fills a gap with a likely number | "Where did that come from? Leave it empty and list it." |
| A cell shows `=D2*E2` and not a number | Your program opened the sheet as text. Ask your AI to fix the sheet, or import the file again and let it convert numbers |
| My creator asks for something that isn't on the term sheet | Good. Write it down, talk about it, and ask what it's worth to them |
| Nobody answered my first message | Check that it says "paid" and gives a number. Follow up once. Then move to your reserve |

## What it costs

The kit is free. A real campaign costs whatever you put in the budget, plus your own hours, which people forget to count. Pay creators for their work. A free product isn't a wage.

## What this isn't

It isn't legal advice. Contracts, tax, music rights, children in videos and health claims all need someone qualified where you live. The rules on ad labels were checked in December 2026 and they change. The links in the disclosure checklist go to the regulators' own pages.

## The other files

`GOING-LIVE.md` is for you, before a real campaign. `prompts.md` has a request for each step, for any chat. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI.

**Next:** the creator courses teach each step, starting with [auditing a brand](https://jakehay.com/courses/audit/).
