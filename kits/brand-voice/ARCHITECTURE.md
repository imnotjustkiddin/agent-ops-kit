# How the whole thing fits together

```text
   real writing                        a request
        |                                  |
        v                                  v
  1 voice bank (exact words)     4 the brief: rules + claims + bank
        |                                  |        ^
        v                                  v        |
  2 bank check: is it theirs,    5 a draft, stamped with the page version
    and may it be shared?                  |        |
                                           v        |
                                 6 the check: FIX, LOOK, or READ (can't be proved)
                                           |        |
                                           v        |
                                 7 a PERSON reads, changes and sends it
                                           |        |
              draft kept as written -----> v        |
                                 8 compare the two  |
                                           v        |
                                 9 seen twice? ask. The owner says yes? a rule
                                           v        |
                                10 the rule page ---+
                                           |
                                           +--> 11 score by month and setting, ladder, report
                                           +--> 12 alarm: has it stopped learning?
```

## The handoffs

| File, in the voice folder | One writer | Fields | Who needs it |
| --- | --- | --- | --- |
| `writing/` | You | by, where, date, ai, then the real words, unchanged | The bank check |
| `interview.md` | You | Your words after your name and a colon. The rest is notes | The bank check |
| `history/shared.csv` | You | line, by, on | The brief and the quote check. A line, a habit or a note that isn't here stays out of both. For a row of a table, the cells are joined with a bar |
| `history/examples.csv` | You | id, before, after, by, on | The brief. Real edits to copy. Both halves have to be in that pair, and it shows five at most |
| `settings.json` | You | name, voice_yes_on, approvers, names_ok, sells, reserved | The bank check, the approval, the search for names, the test for an everyday message |
| `voice-bank.md` | You | Line, where, date, good for | The brief, the quote check |
| `claims.md` | You | ID, claim, proof, good until, shows up with | The brief, the check |
| `history/own/<id>.md` | You | by, date, then what you want to say | Any message that isn't a plain question. Nothing is drafted or approved without it. "Routine." is enough for an everyday one |
| `drafts/<id>.md` | Whatever drafts | id, setting, page, kind, then the words | The check, the approval |
| `history/approved.csv` | `approve`, for a person | id, on, by, mark, until, read, backed | Whose name is on the yes, to which words, until when, how many lines had to be read, and a mark for which ones. `ready` checks it again before sending |
| `history/drafts/<id>.md` | `draft`, `approve`, or you | The draft before anyone touched it | The comparison |
| `history/sent/<id>.md` | You, or your sent mail | What really went out | The comparison |
| `history/pairs.csv` | `approve`, then you | id, setting, drafted_on, sent_on, worked, private, reason | Everything after step 7 |
| `history/stated.csv` | You | id, on, by, setting, kind, text, instead | The rule page |
| `rules.json`, `rule-page.md` | `learn` | setting, rule, sightings, since, version | Every drafter, and the check |
| `history/runs.csv` | `learn` | at, job, state, did, needs | The alarm |

## What later steps need from earlier ones

| Later step | What it needs | So the earlier step has to |
| --- | --- | --- |
| Compare | The draft exactly as it was first written | Save it before anybody opens it to edit |
| Compare | The right pair | Give the draft an id and keep that id on what's sent |
| Make a rule | To know where the edit happened | Record the setting. An email edit says little about a post |
| Drop an old rule | The date of every sighting | Keep dates with the pairs, not only the latest answer |
| Refuse a stale draft | The version the drafter read | Stamp each draft with it |
| Score fairly | To know what wasn't sent, and why | Ask for a reason, and never count "no words found" as "not sent" |
| Work with less checking | Whether the message did its job, not only whether it was edited | Record `worked` later, when you know |

## What code can prove, and what goes to a person

- **A sentence is proved** when a live claim says the same thing, word for word. "We're open" and "Open" count as the same, and so do "until" and "to". Nothing looser does. One extra mark, such as the plus in "$9+", and it isn't proved. Neither is one with a comma or a "not" added, so "No, dogs allowed" isn't "No dogs allowed". Two claims joined with "and" pass, and so does "closed on Monday" when the opening days say so.
- **A line with no fact in it needs no proof.** That's a hello, a sign-off, a thank you, a question back or an offer to help. A number, a day, a price, a promise, a "not", something you sell or a word like "free" puts it back on the list. This is a guess from the shape of the line, and a fact can hide in one.
- **A small number or a word like "first"** with no claim about it is READ and not FIX.
- **A claim about one person is refused.** It isn't in the brief and proves nothing until the owner says the name is a place or a product. A greeting on a short fixed list is let through.
- **Everything else is READ.** The word lists for health, loss, money and the rest only say why a line needs a person. A reworded one that no list knows still goes to a person.
- **A yes needs a code** that comes with the list of unproved lines. The code is for those words on that day. If a claim behind the draft ends, changes or goes, the yes stops counting.
- **The lines at the top are labels.** Only `id`, `setting`, `page` and `kind` are allowed there, and none can hold a sentence. Anything else is refused, because it would be sent and never checked.
- **The brief is built, not copied.** It holds agreed rules, live claims, cleared lines, cleared notes and picked examples. Nothing else on the voice bank page gets through.
- **A name on a yes isn't proof of who typed it.** The kit matches it to `approvers`. It can't do more.
- **Two nets for a hard message.** The owner's AI reads it and writes one word in `requests.json`, as the `kind`: `routine` or `not sure`. Then the code looks. Every sentence has to be shaped like a plain question or an order, have no worrying word, and use familiar words. With `routine` from the AI, each sentence may have one strange word. `routine` never gets past a worrying word. When either net has a doubt, the owner speaks first, in `history/own/`. A hard message in plain words can get past the code, so the AI's word and the person's reading both matter.
- **A saved pair that looks private is set aside** until the private column says yes or no. "Hi Tom" isn't enough. An illness, a debt, a phone number or an address is, and so is a name beside "he" or "her". It isn't scored, learned from or shown in the report.

It doesn't check whether a proof is real, whether `ai: no` is true, or whether the owner of the voice really agreed. It writes down who said so and when.

## The rules about rules

- **Two of the same edit in one setting** is a question for the owner. One is only watched. It's a rule once they say yes to the exact words. The answer goes in `stated.csv`: `yes cut`, `yes add` or `yes swap` agrees, `fact` ends the question. The same message can't count twice.
- **Only a name under `approvers` can make a rule.** Any other name in `stated.csv` stops the kit.
- **Marking a pair private takes its rule with it.** The page is made again before anybody reads it.
- **What a person says counts at once.** It goes in `stated.csv` with a name and a date.
- **Newer beats older.** Two edits the other way drop a rule. One isn't enough. The dropped rule stays in the history, and it takes two new edits to bring it back.
- **Small words never become a rule** by themselves. Changing "the" to "a" twice is only watched.
- **A draft nobody sent teaches nothing** unless somebody says why.
- **A changed number, day, name or "not" is a fact, not a habit**, in digits or in words. It never becomes a rule. Look at your claims list.
- **A whole sentence you put back twice** drops the rule against it.
- **A writer sees 15 rules at most,** the ones for that setting first. The ones you said come before the ones it noticed.
- The page is made again from the whole history each time. Delete it and you lose nothing.

## The ladder

Each setting has its own count. Only a draft sent with **not one word changed** adds to it. 95% the same is graded "as is" in the report, and it still starts the count again. Twenty in a row, plus ten known results with at least half of them good, and a setting can move to spot checks. A wrong claim puts it back at once. Settings listed as `reserved` in `settings.json` never move. Messages that touch a hard subject are counted apart, whatever their setting, and they never move either.

This kit tells you a setting has earned less checking. It has no way to send, so what you do about that is up to you.
