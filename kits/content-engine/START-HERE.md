# Start here

This is a whole content system in one folder. The example is a made-up site, lantern.example, that teaches people to use AI. Nothing is posted.

**Everything in the sample is invented**: the six accounts and their 157 posts, the links and view counts, the proofs, the questions and comments, the recording, every yes, every result, who got in touch, the time log and the calendar. The scoring and checks are working code. Bring your own accounts and proofs.

## Try the decision first

Open [PRACTICE.md](PRACTICE.md) for a worked example and a fresh test. You can do both on paper without an account. The full system below is optional.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Download the folder.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the main page for me and walk me through it in plain language: which posts did better than usual and against what, which scripts were sent back and why, how two edits came out of one recording, what rule was learned and how the second batch changed. Remind me that all the sample numbers are made up. Then follow the idea S-ask-01 from start to finish. After that, ask me, one question at a time, what my business does, who I'm talking to, what each platform is for, which accounts my customers already watch, and what I can prove, with a file or page for each proof. Show me each change before you save it. If I have no proof for something, leave it out. Don't connect a real service, post anything or approve anything for me. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

Your AI runs two whole batches in a few seconds and opens one page that links to the rest. Go through them in this order.

| Page | What to notice |
| --- | --- |
| The wall | Each post is compared with that account's own usual. A post with 359,796 views comes above one with 468,395, because the first account usually gets 21,627. |
| The scripts | Three first tries were sent back. Read why. Open "Check it against the proof" and read two or three pairs. |
| The shoot sheet | A person films from this. The underlined word is where the picture will change. |
| The edit | Two versions of each card, worked out from one recording before any video is made. |
| The queue | One idea in seven native versions, and the calendar. While posts wait for a yes, they're at the top with every word, and a list of the lines the kit couldn't check. |
| The scoreboard | Who got in touch comes first, before any views. Below that, seven of eight lanes say "too early". That's the right answer. |

Then look at the second batch's scripts. Four of the five cards open on a claim, because that's what the first batch taught it.

To judge your AI's summary, ask: "Which of these results are real?" The right answer is none. The posts, the proofs and the scoreboard are all made up.

## Then ask for these

**"Follow one idea from the question to the results."** Say `S-ask-01`, which is a question about AI. You'll see the card it became, the test that proves it, the sample post it takes its shape from, two edits, nine posts, the readings, the rule it helped change, and the comments that started the next batch. If any stage had lost the id, there'd be nothing to show you.

**"Start again, and stop each time a person has to decide."** You'll be asked four kinds of question:

1. Are these scripts right? Read each sentence next to its line of proof. Send one back with a reason.
2. Are these stills right? Look for captions over faces.
3. May these posts go in the queue? Your yes also says who's in them, who paid and how the pictures were made. A changed word or video needs a new yes, and every yes runs out after 45 days. A yes covers only what the page showed you in full. If a script changes after your yes, nothing that leans on that script goes out until you've read it again.
4. After the results: should this become a rule?

**"Try to get a bad script through."** Ask it for one that copies a studied post, one with a made-up number, and one that names a customer. All three should come back.

## Make it yours

Say: "Interview me, one question at a time, and show me each change before you save it." It will ask for these, in this order.

1. What you do, who it's for, who may say yes, and the words that always need a person.
2. Things you've really said, and what you'd never say.
3. Accounts your customers already watch, with a reason for each one.
4. What you can prove, with a file or a page. **No proof, no card.** This list decides what you can post about. Copy the lines you'd point to into the list, word for word.
5. The job of each platform, and the two numbers you'd judge it by. Start with two platforms and turn the others off.
6. Anybody real who'll be named, shown, heard or quoted, and where their written yes is kept. For a child, a parent or guardian signs. The form has to say the day it ends, or say "no end". If somebody takes their yes back, tell your AI the same day. It holds every post with them in it that hasn't gone out. The kit can't take down one that has.

Then ask your AI to write new cards from your own questions. The kit's checks still apply to it, so expect some to come back. `GOING-LIVE.md` says what to add first.

## What the kit can't check

These are yours, and a yes from you covers them.

- **If a sentence is true.** It matches the numbers in a script to the lines you gave as proof. A claim with no number, such as "sales went through the roof", is listed for you to judge. It also can't tell that "we guarantee it" goes against a proof that says you don't, so read promises yourself. It can't tell if the sentence means the same, or if the proof was right to begin with.
- **If somebody else's idea was reworded.** It catches shared words, even with a few swapped. A clever rewrite gets past it.
- **Who's in a picture or a voice.** It can't see or hear. It holds a post with a clear sign of a real person, such as "a customer told us". When it only sees a capital letter, as in "Whitby", it asks you, and that post needs its own yes. Both times the page shows you the whole line. Only your answer settles it, for that line in that post. The AI that writes the drafts can't. It still misses some.
- **If a permission form is real.** It checks that the file is there, what it covers and when it ends. It can't read a signature.
- **Who's typing.** It checks the name against your list. It can't tell if that person really said yes. Every yes is kept in one file, and somebody who can change that file can fake one. So keep the folder to people you trust.
- **If the finished video is any good.** It checks the edit list. A person watches the video.

## What's real here and what isn't

The scoring, the script checks, the edit lists, the captions, the carousels, the calendar, the trial rules and the learning are working code. For each edit the kit writes the exact instructions a video tool needs. It doesn't collect posts from a platform, transcribe a recording, make the finished video or publish. Those are yours to connect.

The posts were read once each, so the kit leaves out anything under a week old at the reading. Save views at 2, 7 and 30 days and it compares posts at the same age, which is fairer.

The starting lines (3 times the usual, 72 hours, 10 posts, 20 in a row) are where I'd begin, not laws. Change them on purpose and write down why.
