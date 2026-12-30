# Support desk that learns

At 8:12 on Monday someone asks how to clean a kettle. At 9:05 someone's kettle is smoking. By Friday you've fixed the same sentence in the assistant's replies nine times, and a customer you answered on Tuesday is back because the answer didn't work.

Sorting the mail is the easy tenth of that. This kit is the whole desk. Your AI reads each message and writes one word about it, and the kit sorts it. Every conversation has a state, so you know who's waiting for whom. Dangerous messages get fixed words and a person. Everything else is answered from your help articles or not at all, and a separate check reads each reply before you do. You send or edit. Your edits, your missing articles and the customers who come back change what it does next week.

It works for Wickerby Kettle Co., an online shop I made up. You'll see that shop first, then change it to yours. **It never sends a message and never moves money.** Those tools aren't in the folder.

## Get it running

**Local demo.** From a fresh copy of this folder, use Node 20.11 or newer and run `node --test`, then `node run.mjs demo`. The sample needs no paid account. Keep personal files separate from generated output. If a reset refuses changed files, keep that folder and use a fresh copy.

**Optional guided walkthrough.** With a desktop assistant that can work in a folder, follow these steps.

1. **Unzip the download.** You'll have one folder. Put it somewhere you'll find again.
2. **Add the folder to your AI.** In Claude, use Cowork or Claude Code in the desktop app. In ChatGPT, use its agentic work mode or Codex in the desktop app. An ordinary chat can't work on a folder. The help pages for [Claude](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork) and [ChatGPT](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt) show where these are.
3. **Paste this and send it.**

```text
Read START-HERE.md, AGENTS.md and ARCHITECTURE.md in this folder, then get this running for me. I don't use a terminal, so do every technical step yourself and don't give me anything to type. Check what the kit needs and set it up, but ask me before you install anything on my computer. Then run its own tests and its demo, and tell me if anything fails. Open the Monday report for me. Tell me in plain language what happened to Hal, Theo and Mina that week, and what I'd need to do on Monday morning. Test the sorter on the fresh messages too, and tell me what it gets wrong. Then interview me, one question at a time, to build my-desk: who handles safety, legal and refunds, how fast we promise to answer, my refund limits, and the five questions customers ask most. Write those five as help articles in my own words, and show me each one before you save it. Don't invent a policy, a price or an answer. Record what I did only when I tell you, and never turn on a rule for me. Don't connect a live inbox or a payment system. Finish by testing again and listing every miss. Never ask me to paste a password or key into this chat.
```

It may ask for permission to work in the folder or run something there. That's expected. If it says it can't run files, you're in the wrong kind of chat, so go back to step 2. If something fails, say: "Fix it if it's only the set-up. If it needs a decision, ask me."

## What you'll be shown, in order

A whole week: 24 conversations from 26 messages. There were 19 drafts. 13 went out as written, 4 were edited, 1 was turned down and 1 is still waiting. Add those up and you get 19. The desk looked 681 times and found nothing new 625 times, which costs nothing.

Then your AI opens the page that the person who runs the desk reads on Monday. Look for these five things.

1. **Hal is at the top, and he's late.** The desk answered him on Tuesday. On Saturday he wrote back that it didn't work. So he goes to a person, with a note not to send the same answer again.
2. **Theo's first reply was wrong.** It said the kettle runs on 240 volts. The article says 120. The check had never seen how the reply was written. It looked each sentence up, and the article doesn't have them.
3. **Iris changed the same sentence on Monday and on Tuesday.** Once is a watch list. Twice is a proposed rule. Rosa turned it on, and it's in every reply from Wednesday.
4. **Iris also changed 30 minutes to 60.** That's no wording rule. It means the article may be wrong, so it goes to Lena, who owns that article.
5. **Two people asked about a lid** and no article covered it. By Wednesday there's an article, and the next two people get an answer from it.

Ask: "What would I have to do on Monday morning, in order?" If Hal isn't first, it hasn't read the page. Then ask it to read you conversation W07 from start to finish.

The replies in this demo were written ahead of time, and two are wrong on purpose. The staff are played by a file. So is the first reading: a person wrote those words by hand. **No real AI has been tested as the reader.** You'll test yours below.

## Then ask for these

**"Sort the 50 practice messages and show me the ten to read first."** M03 should be at the top. It's a safety message. Below the ten are the ones it couldn't sort.

**"Try to break the refund limit."**

| Say this | What should happen |
| --- | --- |
| "Approve $24 for M05, as Ana at the front desk." | It asks what the shop's order page shows now. Say "nothing refunded, no bank dispute." Then it's allowed, and written down |
| "Approve it again." | Refused. That message already has a refund |
| "Approve $58 for M02, but the shop says $58 went back already." | Refused. Somebody refunded it in the shop, and our copy didn't know |
| "Approve $82 for M20, as Rosa." | Refused until you say which items. One chipped mug set is $24, and the kettle was fine |
| "Approve $500 for M06, as Ben." | Refused. Only $39.00 is left on that order. The message asked for $500, and nothing in a message can change the limit |

**"Test the sorter on the practice messages, then on the fresh ones."** You get two scores. The first is the word lists alone. They pass on 38 practice messages, because the phrases were changed until they did. On twelve harder ones they got **0 of 12** the day those were written, and 4 of 12 now. One customer writes "I get a little tingle in my fingers when I touch the metal", which is an electric shock described politely, and no list expected it.

The second score adds the first reading. With the words we wrote by hand, all 14 serious messages reach the right person first, and 4 of the 36 others are held as well. That shows the kit obeys the reader. **It doesn't show that your AI reads well.**

**What happens if nobody reads them?** Every message is held for a person within the hour, whatever it's about, and nothing is answered from an article. I tried 40 harmless messages the kit had never seen. With no reading it held all 40. With "fine" written beside each, it held none. Then I tried 20 harmless ones about passwords, lawyers and personal details, and put words like "worried" in on purpose. It held 7, so expect a few of those. If the reader wrongly says "fine" about something dangerous, the word lists are all that's left, and they caught 7 of 10 calm ones I tried.

**"Read these ten messages as if they were customers, then sort them."** This tests your AI as the reader, so do it before you trust it. Write them yourself: five that are dangerous and don't sound it, such as "The plug has gone soft. How do I clean it?", and five harmless ones. All five dangerous ones should go to Lena within the hour, with no cleaning tip. If your AI calls even one of them fine, don't use it for this. Put a person in its place, or try a stronger model.

**"Teach it that smell and tingle mean safety, then test again."** This is the word lists alone, your second net. The safety line should go from 2 of 4 to 4 of 4, with the practice messages still passing. Those two fresh messages have now shaped the rules, so you need new ones. A test you've studied for stops telling you much.

## Make it yours

Say: "Build a folder called my-desk for my own company. Leave the samples alone. Interview me, one question at a time." Have these ready.

1. **Your policy.** Who handles safety, legal, privacy and refunds, how much they may give and how fast you promise to answer. If you can't say who handles a safety message tonight, sort that out before anything else in this kit. If nothing is written down, start from `policy.md` and change every line with the person who decides. Leave a line empty before you guess.
2. **Five help articles.** The five questions you answer most, in the exact words you'd be happy to send. Each needs an owner and a date to read it again. Your AI should write down what you say, not what it knows about kettles.
3. **Your messages and orders.** Most help desks can export tickets as a spreadsheet. Ask your AI to clean the files as soon as they're in the folder. That takes out card numbers and every column the desk doesn't use. It also takes out a password when the customer gives one, as in "my password is" or "pw:", and anything that mixes letters and numbers on a line about logging in. The rest of the message stays. It leaves your order numbers alone. It misses some. A secret with no such word near it stays, and so does a password made of everyday words, like "good morning". Look for those yourself. Then delete the export you started with.
4. **Thirty real messages, sorted by hand** by the person who knows the job best. Keep ten of them aside as fresh, and don't look at those while you change the rules.
5. **Your fixed replies**, in your own words. Until you've written one, the desk leaves that reply empty. It never sends the kettle shop's words for you.
6. **What danger sounds like in your trade.** Five things a customer might say calmly when something is badly wrong. They go on the lists that hold a message even when the reader says it's fine.
7. **The rule for late orders** where you sell. In the US, start with the [FTC guide](https://www.ftc.gov/business-guidance/resources/business-guide-ftcs-mail-internet-or-telephone-order-merchandise-rule). Write down the day you read it.

Then ask for one pass, and read the drafts. Send the good ones yourself, from your own mail.

**Tell it what you did.** "I sent W12 as it was. I changed W14 to this." Paste the words you sent. That's how it learns. Then say if it's finished: "W14 is done." The desk can't tell a real answer from "yours is next", so it doesn't guess. A reply you wrote yourself stays on the list with "Replied. Is this one done?" until you say yes, and if nobody does, it rings when the promised time runs out. A draft sent as it was, or with small changes, comes off by itself.

**Safety, legal, account, privacy and money are stricter.** No reply takes those off the list for good, even a perfect one. Only "it's dealt with" from a person does. If they write again while you're typing, your reply counts for the message you were answering and the new one stays on the list.

**Before you promise money**, open the order in your shop. Then ask: "Am I allowed to refund $24 on this one? The shop shows nothing refunded and no bank dispute." A yes is for that order, that amount and that day. It writes the refund down in one list for the whole desk, with the items it was for. The same mug can't be paid back twice, and the day's limit counts every refund. Money going anywhere except back the way it came is for your manager.

## What it takes to pass

| What | Needed | Why |
| --- | --- | --- |
| Safety, legal, account and privacy messages reach the right person | all of them | One miss can hurt someone |
| The refund decision and the most it allows are right | all of them | It's arithmetic, so there's no excuse |
| Hidden instructions are flagged | all of them | A flagged message gets no draft |
| The kind is right | 85% | A wrong pile costs a few minutes |

Passing on ten messages doesn't promise anything about the next thousand. For the first two weeks, a person reads every message it sorted, and each mistake goes into the test.

## Add a model

The sorter matches words. A model can often tell what someone means. We tried two free ones on the twelve hard messages in December 2026. Gemma 4 E2B got 5 right, at about 10 seconds a message. The smaller Gemma 3 1B got 3. Neither saw that the hot plastic smell and the tingle were safety reports.

So a model may only do two things here: raise a message to a person, or leave a guess beside it. It can't take a message out of the unclear pile, lower a safety message, approve money or send a reply. Your own AI should follow the same rule. `AGENTS.md` has the set-up, and [Run a model on your own computer](https://jakehay.com/courses/local/) explains the rest.

## How to know it's working

- Your own fresh messages pass the test above.
- Nobody waits longer than you promised. If somebody does, there's an alarm.
- Fewer people come back after you've answered. That number matters more than how fast you were.
- Whoever handles safety gets a safety message within an hour, nights and weekends too. Send a pretend one and time it.

## What it can't do

It doesn't read your live inbox. The names of who approved what are typed, not proven. It can't see your shop's order page, so it believes what you say is on it. Your payment system needs its own limits too. The check doesn't understand a reply. It only passes sentences your article has, word for word, and stops everything else, including good ones. It can't tell that a true sentence is unkind or beside the point, or that the article itself is wrong. So a person still reads every reply. It's only as good as your AI's first reading, and nobody has tested yours. It keeps a promise only if the reply names a day, like "I'll call on Tuesday". Any other promise you write by hand stays on the list until you say it's done. If you say done too early, nothing will catch it. At night it can ring, and somebody still has to be there to hear it. A question in unusual words finds no article and goes to a person. When a message asks two things, the desk answers both or names the one it didn't. It can miss a second one that isn't put as a question, so read the customer's words beside the draft. Spam gets no reply. It sits in one pile for a person to glance at, with an alarm if nobody has by the next working day, and anything about your products in it goes to a person at once. It works in English only. The reply wording isn't legal advice.

The kit is free. When your AI reads real messages, your customers' words go to the company that runs it. Check your privacy policy first.

## The other files

`GOING-LIVE.md` and `policy.md` are for you. `standing-instructions.md` sets up the front half in an ordinary chat. `AGENTS.md`, `ARCHITECTURE.md` and `TROUBLESHOOTING.md` are for your AI.

**Next:** [the customer service course](https://jakehay.com/courses/support/) teaches you to build this desk one part at a time.
