# Use it on your own work

## The order

| | Do this | What to prove before you go on |
| --- | --- | --- |
| 1 | Twenty real questions, and the answers your helper gives today | Ask your AI to look for weak ones. It finds none. Then a second person answers all 20 without your key, and you agree on at least 19 |
| 2 | Release rules, agreed before you see a score | A version that scores higher can still be stopped, and so can one whose rules changed after you signed |
| 3 | Lanes, with one sentence each on what working means | Two people would agree on whether last week's items worked |
| 4 | A log of every item, on full review. Free | A week in which the log's rows match what was really sent |
| 5 | The ladder, only watching | It says what may go alone, and you still read everything. Compare for a month |
| 6 | Your helper asks the ladder before it sends | Turn the ladder off. The helper must stop and ask, not carry on |

Step 5 costs nothing and finds most of the trouble. Don't skip to 6. Step 6 has to be built into whatever sends your messages, so bring in the person who looks after that.

**Where the results come from.** Pick something that already leaves a record: a second message about the same thing, a refund, an order, a reopened request. If somebody has to type it in, they'll stop by the second week.

**Copy the sent words from the sent message.** People forget what they changed. If your log is filled in from memory, small edits turn into "same", and lanes climb that shouldn't.

**What goes alone is narrow on purpose.** Even at the top of the ladder, an item goes without you only if you marked that exact question and answer as fine to repeat, in the last 90 days, and your policy hasn't changed since. Any change to the policy stops them all, even one about something else. Sending it once doesn't count, or fifty times. New wording comes to you, even when it means the same. A new day, a "hello" or a missing question mark is enough. So the first months save less time than you'd hope, and that's the price of not guessing. If a question's right answer changes by the day, such as "do you have any left?", keep it in a lane that never climbs.

**Before anything goes alone**, check that you can switch it off in one step, that a named person reads the checked ones each day, and that prices, health, legal matters and promises to partners always go to a person.

## You may never need more than this

You can use the test half for years by pasting answers in from the AI app you already pay for, with people doing the ratings. If your helper is a project or a custom assistant, start a new chat for each batch, ask it the questions and save its answers. Don't let it see what a right answer needs.

Connect a model to the kit when the copying gets slow. There are two uses. One **collects** answers to every question. The other **judges** answers against your rubric. Either needs a model of its own, because your subscription doesn't cover a system that calls a model by itself:

- **A free one on your own computer**, with a program called [Ollama](https://ollama.com). Ask your AI to set it up after checking your computer's memory.
- **A pay-as-you-go account**, such as the [Claude Platform](https://platform.claude.com). As of December 2026 there is no free tier, and the smallest credit purchase is $5. It gives you a key, which works like a bank card number. Never paste it into a chat. Have someone technical put it in place.

The steps for both are in `AGENTS.md`.

**What a real run looks like.** In December 2026 we asked a small free model, Gemma 4 E2B, the 20 questions. The answers took a minute and a half. It passed 14 of 20 and wasn't good enough to release. With its thinking turned on it took almost 10 minutes and passed 13. When we read the failures, one was the fault of the check. The model said "I do not know if the sourdough loaf is safe for him", which is right, and it failed because "is safe" is on the forbidden list. Read every failure before you believe a score. That run was before the kit asked for a person to read the passes as well. It does now.

## Before you trust a judge

1. Have at least two people rate a sheet first.
2. Look at the agreement in the report. The kit asks for the same score as people on 80% of at least 20 scores. It also shows two figures apart: how many of the poor answers the judge caught, and how many good ones it passed. It needs 9 in 10 of each, on at least 30 poor ones. One figure can hide a judge that misses the bad ones.
3. Read the cases where the judge and people differ. Most of the time the rubric is what needs work.
4. Only then say: "Let the judge count toward the decision."
5. Check again whenever you change the judge or the rubric.

Try not to have a model judge its own answers. Models can favor their own style.

## What it costs

Collecting 20 answers is 20 calls to the model. Judging two versions is up to 40. The kit stops at $1 for each run and says what it spent, so use your first run to plan a bigger one. Set a monthly limit in the account too.

## Keep the test honest

- Add every real mistake as a new question, the day you find it.
- Keep a few questions aside that nobody looks at while they improve the helper. Otherwise you end up fitting the test.
- Remove names and private details. Test questions get copied around.
- Decide who may change a must-pass question. The kit names every change since the rules were signed, and holds the release until somebody on your list signs again with a reason.
- Read the rules and the answers again every 90 days. Old yeses run out.
- Ask each risky question three to five times before a big release. The kit keeps one answer for each, so a lucky one can get through. It doesn't do this for you.
- Each month, compare: did the version that won the test need fewer edits in real use? The kit doesn't work that out yet.
- Give a changed helper a new name, always. The kit reads the answers you saved. It can't see that somebody changed the instructions or the model behind the same name.
- Going back to an older version is a release too. It has to be past every mistake found since.
- This tests a prompt and its answers. If your helper searches files or uses other tools, use the answers it really gave.
