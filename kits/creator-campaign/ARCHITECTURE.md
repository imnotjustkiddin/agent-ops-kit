# How the whole thing fits together

```text
  00 people: who may say yes. 00 numbers, 01 audit, 02 strategy
        |
        v
  04 sourcing: each person gets an id (C1) <------------------+
        v                                                     |
  04 creators: scores, weights set first                      |
        v                                                     |
  A PERSON hires --> 05 outreach log --> 06 deals <-- 03 budget
                                            |                 |
        +-----------------------------------+                 |
        v                                   v                 |
  09 approvals: a PERSON on the list   10 codes, tested       |
     says yes to one file                   |                 |
        v                                   |                 |
  11 posts: up, with the label checked      |                 |
        |                                   v                 |
        |                       11 weekly results, by code    |
        v                                   v                 |
  12 payouts: a PERSON pays            day 7 and day 30       |
        |                                   v                 |
        |                       13 compare: with what?        |
        +-----------------> cost for each <-+                 |
                                 v                            |
                     13 decisions: a PERSON decides ----------+

  Every morning: node run.mjs today. What to do, and what's late.
```

## The handoffs

| Sheet | Who writes it | Fields | Who needs it |
| --- | --- | --- | --- |
| `00-people.csv` | The owner, and nobody else | name, who_they_are, approve, sign, pay, decide, check, added_on | Every sheet with a person's name on it |
| `04-sourcing.csv` | You | creator_id, creator, found_on, how_found, where_viewers_are, go_to_scoring, why, last_time, viewers_proof, usual_views, past_posts, looked_by, looked_on | Every sheet below |
| `04-creators.csv` | You | Four scores, weights, score, decision, reason, creator_id | Outreach, deals |
| `05-outreach-log.csv` | You | id, creator_id, first_message, follow_up, answered_on, answer, next | Deals |
| `06-deals.csv` | Whoever signs | deal_id, creator_id, budget_id, videos_owed, frames_each, fee, signed_on, signed_by, ad_days, pay_plan | Posts, payouts, ad dates |
| `07-facts.csv` | Whoever checks the proof | id, fact, proof, checked_by, checked_on, good_until. The row with the id NAME holds the business name | Reading a cut |
| `09-approval-log.csv` | The reviewer | id, piece, creator, version, dates, reviewer, facts_right, disclosure_right, decision, reason, creator_id, post_id, file, fingerprint, decided_on, part (video, frames or text), as_it_is, words_fingerprint (the captions beside a video) | Posts |
| `10-codes.csv` | Whoever sets up links | creator_id, code, link, tested_on, tested_by, results_column | Weekly results |
| `11-posts.csv` | Whoever checks the live post | post_id, creator_id, deal_id, approval_id, due, posted, five label checks, checked_by, ads_until, version, file, fingerprint, label_second, label_words, draft_due, frames_approval, text_approval | Payouts, readings |
| `11-weekly-results.csv` | Whoever counts at the door | week, date, target, check_ins, one column for each source | Readings, cost for each |
| `11-day-readings.csv` | You | id, about, day, date, counted_to, check_ins, goal, read_by | The report |
| `12-payouts.csv` | Whoever pays | pay_id, creator_id, deal_id, for, amount, due, paid_on, paid_by | Cost for each |
| `13-first-heard.csv` | Whoever reads the booking forms | source, results_column, first_heard | The report |
| `13-decisions.csv` | Whoever decides | id, about, decision, cost_each, next_amount, because, decide_by, decided_on, decided_by | The next campaign's sourcing list |

## What later steps need from earlier ones

| Later step | What it needs | So the earlier step has to |
| --- | --- | --- |
| Pay the second half | To know the work was done | Count what's owed in the deal, not "some videos" |
| Post | The approval for this exact file | Give every version its own row with its fingerprint, and never reuse one |
| Trust any yes | To know who may give one | Write the list of people before there's anything to approve |
| Stop in time | A number agreed before launch | Put the halfway line in the numbers sheet, not only in a paragraph |
| Run ads | A date to stop | Write the number of ad days into the deal, before anyone films |
| Cost for each | To know whose customer it was | Give each creator a different code, and test it before launch |
| Day 7 and day 30 | A count from each week, by source | Count every Saturday. A missed one can't be found again |
| "Was it the campaign?" | Something to compare with | Look up last year's same weeks before launch |
| Cast the next one | What each person cost and brought in | Keep one id for one person, from the first list to the last decision |

## The checks that can say no

- **Not hired:** no deal, code, post or payment.
- **Not on the list:** a name that the owner didn't put in `00-people.csv` can't approve, sign, pay, check or decide. It doesn't matter if the name belongs to an AI, a stranger or a typing mistake. A row whose name or description sounds like software is refused too. A creator can't approve their own video.
- **Not signed:** no payment on a deal is ready unless somebody who may sign is named on it.
- **Not approved:** a post needs a yes for the video, one for the story frames and one for the words under it. Each says yes to the facts, yes to the ad label, and "yes" under `as_it_is`. A blank there, "after a change", or a note that reads like a condition isn't a yes.
- **Not true that day:** a fact in the words has to be checked for the day the post goes up, not only the day of the yes.
- **Not this file:** the file name, version and fingerprint have to match on both sheets, and the kit opens the file in `cuts` and works the fingerprint out again. A blank, or a missing file, means no yes. A newer cut, refused or waiting, ends the old yes. So do 14 days, and so does a row that doesn't say which video it's about.
- **Not proved:** a line passes if it says a checked fact word for word, or in one of the few rewordings in `forms` in `lib/cut.mjs`, such as "Borrow the tool kits for free". The same words in another order can mean something else, so they go to a person. Greetings pass too. Every other line goes to a person, including anything written around the ad label: ASK for a claim, a number or your business, and STORY for the rest.
- **Not labeled:** by second 5, in one of a few exact shapes with the name from the NAME row and no other (`LABELS` in `lib/cut.mjs`), out loud, on screen, the platform's label, every story frame, and somebody looked at it live.
- **Not done:** one payment on signing, for no more than `pay_plan` says, or half the fee if it doesn't say. Nothing else is ready until every video owed is up, whatever the row is called.
- **Not for the other creator:** a page a creator reads can't carry another creator's name or pay. Every page in the folder counts as one, except the owner's own (`OWN` and `SHEET` in `lib/pages.mjs`). It reads .md, .txt, .html and .csv, and lists anything else as an ASK.
- **Not these captions:** a video's yes covers the one caption file beside it. A second one, in another language too, stops the yes until one is moved out. Change one word and it needs a new yes.
- **Not for a brief:** any money that isn't a checked price. Pay stays in the agreement.
- **Not dated:** a payment with no due date isn't ready. Nor is one whose date doesn't fit `pay_plan`, such as "within 14 days of the second video". "On signing" gets three days. If the kit can't read the plan, it says so and a person checks the date.
- **Not the same:** the fee, the budget line and the payouts have to be one number. Until they are, nothing on that deal says ready.
- **Not known:** nobody is hired with a gap where their viewers, usual views or old posts should be. Viewers need a number, and proof somebody saw. "She said so" isn't proof.
- **Not decided:** the next campaign can't start. Nor can it while two sheets disagree. Something that went wrong and can't be undone, like a late payment, doesn't block it. It's printed as a thing to plan for.

## What the code can't settle

It can't tell who typed a name, hear a video, open a link or see a live post. `check` prints that beside every pass, with the people on the list, what you knew about each creator's viewers, and every line of the finished report. It can't tell a fair sentence from a boast.

These rules are strict on purpose, and that has a cost. Some good labels are refused, such as "Sponsored by Loop", which the UK's guide advises against. About one fine caption line in five still has to be settled by itself, mostly ones about the business in new words. Approved videos have to be kept.

Some things still slip. A claim with no word the kit knows lands in the STORY list and not in ASK. A half yes in unusual words is only shown, not stopped. The typed words of a frame may not match the picture. A person has to catch those. The list of people is only as good as the owner's care with it.

The practice videos in `practice-cuts/` are short text files that stand in for real ones. Their fingerprints are real, so you can change a word and watch the yes stop counting.

## Why nothing here runs by itself

The other kits in this set let a job earn less checking. This one doesn't, on purpose. Signing, approving, posting and paying each make a promise to a real person, and an ad with no label is a legal problem. The kit counts how many first cuts in a row were right, because it tells you whether your brief is getting clearer. It never uses that count to skip a check.
