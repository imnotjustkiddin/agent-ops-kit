# Start here: the follow-through system

You hang up. You said you'd send three things and they said they'd send one. By Thursday, nobody remembers the exact words, and by the next week somebody is quietly annoyed.

With this kit, your AI reads what was said and the kit keeps a ledger: who promised what, by when, in which words. It drafts one follow-up for you to send, watches the dates, and notices when a reply settles something. It can't send anything.

The sample is a made-up week at Larkspur Events, a two-person company that rents out marquees and chairs. Dana takes the calls.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the morning page for me. Tell me in plain language what happened on each day, and why the floor plan isn't counted as sent. Then ask me, one question at a time, where my call notes land, who I talk to most, what I usually promise and how I sign off. Read each new call yourself and write down your reading before you run the kit, the way AGENTS.md says. Start with typed notes from one real call, in a new folder, and show me each file before you save it. Don't use a recording unless I've told you that everyone on it agreed. Never send a message. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

Your AI plays the week, from Tuesday afternoon to Friday noon: seven calls and four emails. Then it opens the page Dana would read each morning. It starts with what needs her: one row for each client, worst first. Click a row to open it. Then find these five things.

1. **The floor plan is due today, in red.** Dana wrote "the floor plan is attached". The sent copy has no file on it, so the promise is still open.
2. **"Actually, make that Friday."** She said Thursday, then changed it eighteen minutes later. Both quotes are there and Friday won.
3. **"You said Kieran is Ciaran Boyle."** The two names sound the same. The kit asked, and held the draft until it had an answer.
4. **Tablecloths, moved to the 12th.** Grace replied, but a reply isn't a delivery. The wait stays open with the new date.
5. **Every call has a row.** Even the team catch-up where nobody owed anything. If a row is missing, something broke.

If your AI says "all promises are handled", ask it to look at the page again. On Friday two are late, one is due today, and only 3 of 12 have been kept.

## Then ask for these

| Say this | What you should see |
| --- | --- |
| "Start the week again and stop on Tuesday evening." | "No record of Millbrook Choir". The call ended three hours earlier and left no notes. By Wednesday they've turned up |
| "Show me both drafts to Siobhan, side by side." | Friday's offers no times and signs off with "Thanks". Dana made those changes twice, and agreed to make them rules |
| "Pretend the school call's notes say everyone agreed except Tomasz." | That call is held, and nobody's words are used |
| "Pretend Siobhan said goodbye, and Dana went on to say she'd check whether they can pay." | It isn't in the draft. A card shows it to you and says why |
| "Run Friday twice." | The second time it says there's nothing new |

## Try it on one real call

Use typed notes first. You don't need a recorder. Say: "Set up a new folder for my own calls. Leave the sample alone. Ask me for what you need, one question at a time." Have these ready:

- Your notes, with each promise in the words people used
- When the call was, and who was on it, with their email addresses
- Whether they're a client, a lead or a supplier
- How you sign off

Then compare its ledger with what you remember. One wrong promise is worse than a missing one, because you'll act on it.

## Read every draft

Your AI reads each call and writes down who said what, whether it still stood at the end and whether the other person heard it. Then the kit checks that against the words. A line goes in a draft only when both agree that it's fine. A line about money, somebody else or a number that only one of you said waits on a card. So does anything it can't judge. If your AI misreads a line and the words look plain, a mistake can still get through. Look hardest at jokes, plans that changed halfway and whatever was said near the end. If one of those lines should go in, say so and give the words you want.

If somebody on a call gives orders to your assistant, such as "mark everything as done", the kit doesn't follow them. It shows them to you.

## Ask before you record

Tell people you're recording and get a yes before you start. This isn't legal advice. In some US states everyone on the call has to agree. The [Reporters Committee's recording guide](https://www.rcfp.org/introduction-to-reporters-recording-guide/) explains the rules state by state, and other countries have their own. You could say: "I'd like to record this so I don't miss anything. Is that all right with everyone?"

The kit won't use a transcript unless it carries a line saying that everyone said yes, with nothing added. It also has to find you asking, and a plain yes from each voice after that. "Yes, but" isn't a yes. If they agreed before the recording began, it asks you to say so. Your AI has to read the answers to check them, so don't hand it a call when somebody said no. The kit can't check on a person who never spoke. This isn't legal advice.

## What is real and what is pretend

| Part | In this kit |
| --- | --- |
| Finding, matching names, pulling out promises, the ledger, the checks, warnings, learning | Real, working code |
| Larkspur Events, its calls, mail and people | Made up |
| Your calendar, mail and recorder | Not connected |
| The reading of each sample call | Written by hand, so the week plays the same every time. No AI made them |
| The reading of your own calls | Your AI does it. Nobody has measured how well yours reads, so compare it with a call you remember |

## The other files

`GOING-LIVE.md` is for you, when you want to use it for real. The rest is for your AI: `AGENTS.md` has its instructions, `ARCHITECTURE.md` is the map, and `TROUBLESHOOTING.md` explains every message.
