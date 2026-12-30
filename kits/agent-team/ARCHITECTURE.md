# How the crew fits together

```text
  email   staff form   calendar
      \       |        /
       v      v       v
  GATE       anything new, answered or due? If not, stop. No model, no cost
       |
  TAKE IN    one shape, one id (T-241) that stays to the end. Repeats are dropped
       |
  URGENT?    hurt, ill, money back, gas, glass, bank ---> a person at once. No model reads it first
       |
  PLAN       planner ........ brief: scope, risk, facts with quotes, checks     <-- reads the lessons
       |                      code: are the quotes real? is it reserved? does a rule forbid it?
       |        \---- needs an outside answer ----> WAITING (who, about, since) --> the reply restarts it
       |        \---- login, signature, choice ---> CARD
       |        \---- nothing to do ---> closed, and on the day's list for a person
  WAIT FOR   a date, or a person's word? Not built until then
       |
  QUEUE      one claim for each ticket
       |
  BUILD      builder ........ changes                          <-----------------------+
       |                      code: before, after, evidence, numbers, scope --- fix -->+
  REVIEW     reviewer ....... pass, numbered fixes, escalate ------------------- fix -->+
       |                      two rounds of fixes, then a CARD
  DECIDE     risk and lane, then: is the whole page one a person approved?   go alone, or a CARD with before and after
       |
  RELEASE    unfinished edit in the way? > still approved? > save > publish > health check > compare every live page
       |        \---- broken, blank or changed ---> take back this ticket's words only, look again, PROBLEM card
       |        \---- undo failed -> a card that says NOT undone, and the alarm
       |        \---- not there ---> "saved, but not live"
       |        \---- page changed since the yes ---> REVIEW again, and a new CARD
       |        \---- same failure, two tickets or three tries ---> BREAKER opens, no more tries
  LOOK AGAIN a week later: still true out there?
       |
  LEARN      note > guideline > rule with a check.  Every failure also becomes a test case
       \_________________ back to PLAN
```

The order of work is ordinary code in `src/orchestrator.mjs`. Models think inside a step. They don't choose the next one, and they have no tools. The builder hands over changes as text, and code decides whether to apply them. That makes the crew easier to follow, test and pay for.

## The parts

| File | Job |
| --- | --- |
| `src/orchestrator.mjs` | The steps, the queue, carrying out answers, the alarm |
| `src/ask.mjs` | One question to one role: contract in, money aside, call, contract out |
| `src/contracts.mjs` | What each role must be given and must give back |
| `src/checks.mjs` | Checks that need no model |
| `src/proof.mjs` | Decides if a change may go out without a person: only a whole page already approved, word for word. Also the word lists for urgent messages and conditions |
| `src/budget.mjs` | The two cost ceilings, one for a ticket and one for a run |
| `src/breaker.mjs` | When to stop trying |
| `src/lessons.mjs`, `src/cases.mjs` | What the crew learned, and the old mistakes it replays |
| `src/spine.mjs` | Cards, run results, the ladder and the ask limit. The same file is in every kit |
| `src/sources/`, `src/places/` | Where tickets come from and where work goes. `connect-here.mjs` in each is yours to fill in |
| `src/models/` | The stand-in and two real adapters |
| `src/report.mjs` | The board and the trails |

## What is kept, and who writes it

Everything is in `crew/`. Delete that folder to start again.

| File | Holds | One writer |
| --- | --- | --- |
| `tickets/T-241.json` | The whole life of one ticket: brief, before, after, evidence, history, waiting, trail, cost | Whoever holds its claim |
| `claims/T-241.json` | Who is working on it right now | The worker who made it. A dead worker's claim is taken over |
| `cards.json` | Every question for a person, with the answer | The crew adds and closes. `yes`, `no` and `change` only write the answer |
| `lanes.json` | The ladder for each kind of work | Carrying out an answer, or a result |
| `approved.json` | Pages a person said may be used again: name, whole text, who, and the last day | Carrying out a yes |
| `started.json` | A fingerprint of the starter files. If they change, lanes, lessons and approved pages start over | The crew |
| `lessons.json` | Every cause and each time it was seen | A send-back, an undo or a failed live check |
| `cases/` | One old mistake in each file | The same |
| `breakers.json` | Place and cause, such as `noticeboard:login` | A failed release |
| `results/` | How each run ended: ok, partial, not run or failed | The run |

## The handoffs

| From, to | Fields |
| --- | --- |
| Source to crew | source, ref, thread, from, trusted, title, text, received |
| Planner to builder | goal, lane, risk, may_change, facts (claim, source, exact quote), acceptance (file, contains or lacks, text), wait_for (date or person), watch_for. 180 words at most |
| Builder to code | changes (file, find, replace), note |
| Code to reviewer | the brief, the files before, the files after. **Not** the builder's note |
| Reviewer to code | verdict, saw (a quote for each check), problems (cause, text) |
| Code to person | id, kind, title, why, full draft, steps (five at most), one suggested answer, expiry, reserved |
| Person to crew | yes, no with a reason, or change with a note |
| Crew to alarm | state, did, skipped, needs, failed, calls, cost |

## Who can touch what

| Who | Why it's separate. One helper can't do this for itself | Can read | Can change |
| --- | --- | --- | --- |
| Planner | It fixes the scope and the checks before any work exists, so the work can't choose its own exam | The ticket, the facts, the pages, the lessons | Nothing. It hands back a brief |
| Builder | It sees only the files it may change, so a stranger's email never reaches the one that writes | The brief and those files | Nothing. It hands back changes as text |
| Reviewer | It has never seen the builder's reasons, so it can't be talked round by them | The brief, before and after | Nothing. It hands back a verdict |
| Ticket account | Strangers write to it | Your messages | Nothing |
| Place account | It never reads messages | One place | That place |

Try one helper first. If the job is one page from one source, or a mistake is cheap to see and put right, you don't need this crew.

The brief does quote the ticket in its goal and facts, so a stranger's words can still reach the builder that way. That's why an outsider's ticket always goes past a person. The kit can't check the two accounts. Try them yourself on a second place and make sure they're refused.

## What later steps need from earlier ones

This table is the reason the kit is one system. Each part on the left is shaped by something on the right that happens much later.

| Earlier | Has to provide | Because later |
| --- | --- | --- |
| Take in | `ref` and `thread` that never change | a reply has to find the ticket it answers, and a repeat has to be spotted |
| Take in | `trusted`, set by how it arrived | an outsider's words may not set a price, and any fact from outside goes past a person |
| Planner | acceptance checks a program can run | the same check runs four times: before, after, live and a week later |
| Planner | facts with exact quotes | code can refuse a number that nobody can source |
| Planner | every file that must change, in `may_change` | the builder can't touch anything else, so a missing file means "saved, but not live" |
| Planner | a lane | the ladder counts each kind of work separately |
| Builder | the words it replaced | the change can be fitted onto a page that somebody else has changed since. Then it's reviewed and asked about again |
| Build | the files as they were before, and the exact words changed | a release can be undone without wiping what somebody else added |
| Planner | `wait_for`, what has to be true first | a job for 24 December isn't built or released on the 7th |
| A yes with a last day | the whole page, word for word, and its name | the same page can go out again without a card |
| Closing | the writer's own words and the reason | a person can spot the complaint that was closed as "not work" |
| Send-backs | a short, fixed cause | you can't count what has a different name each time |
| Card | a fingerprint of the change, the whole page before it and the whole page after it | a new heading above an approved line can turn it into a lie, so the old yes is spent |
| Card | words that never change once they're shown | a yes covers what was read and nothing that came later |
| Waiting | who, about, since | the alarm can say what is stuck and on whom |
| Release | the live copy, read again | "merged" isn't "live" |
| Lessons | a level, not only a list | a rule can be checked by code, and a note can't be mistaken for one |
| Answers | how many you closed last week | the crew can't ask for more than you can answer |

## Three kinds of risk

| Risk | Means | Who lets it out |
| --- | --- | --- |
| `small` | One place, and easy to put back | The lane, if it has earned that and the page was approved before. Otherwise a quick check |
| `wide` | More than one page, or something most customers see | The same, and the reviewer can be a stronger model (`by_role.reviewer_risky`) |
| `yours` | Prices, money, contracts, health, or any fact that came from outside | A person, always |

The planner suggests one. Code can raise it to `yours` and never lowers it.

## What a trusted lane is for

It's for pages that come back: a holiday notice, a closed-Monday post, the normal front page after a sale. A lane that has earned its trust may publish alone only a **whole page a person already said yes to, word for word, under the same name**.

1. The person says yes and gives the last day the page may be used again, at most 90 days away.
2. The page it replaces has to be an approved one too. If somebody edited it since, going back would wipe that out, so a person looks.
3. Every changed file has to pass, the list of pages as well. The name counts, because customers can read it.
4. The ticket has to come from staff, with nothing in it that sounds like a condition.

This is asked when the work is ready and once more just before release.

**Everything else is a quick check, by design.** The card shows every heading it stands under, the lines before and after, the whole page as it will be, and everything the writers sent. It takes one answer. Quick checks are grouped by kind of work and don't use the week's limit, but at most ten are open at once. A lane still on hold gets ordinary cards, which do.

**Why not something smarter?** Three versions of this kit compared words with the facts file. Each one let something false through. In the last, Saturday's hours became the weekday hours, because each time was approved somewhere on the page. Granola went under a peanut-free label. A page isn't a bag of true lines.

**What this costs.** We wrote 20 ordinary jobs. The old rule held 13 of them. This one holds 16, and the 4 that go alone are pages used before. In the demo, four of the fourteen tickets go live with nobody asked.

## What a yes covers

**The whole page.** Ticket A renames a heading to "Made without nuts". Ticket B adds "Walnut bun" under it. Both cards look fine, and both get a yes. Together they make a page that nobody read. So just before release, code compares the page with the one on the card. If anything on it is different, the reviewer reads it again and the person gets a new card. That card says what changed since the last yes.

**Only what the card showed.** A card that was shown never grows. If the crew closes another message an hour later, that goes on a new list with its own answer. The answer keeps a fingerprint of the card's words. If they were altered before it's carried out, the card is asked again. Nothing on a card is cut short.

**What this costs.** If three approved tickets change the same page, the first goes out and the other two come back for a new look. A new page changes the list of pages, so two new pages on one day do this too. In the demo it happens to T-253. A long page makes a long card.

## Three things code watches in the ticket

| Watch | What happens | What slips |
| --- | --- | --- |
| Somebody hurt or ill, money back, gas, glass, the bank | A problem card at once, before any model reads it. The alarm repeats it until it's answered | "My lad's been poorly". There's no listed word, so the planner reads it like any other message |
| Anything closed without work | It goes on the day's list, with the writer's own words. A person can open it again | A person who says yes to the list without reading it |
| A condition | The planner fills in `wait_for`. A date is waited for, and anything else is a card. Code also looks for dates, days and words such as "until", "if" and "sign off" | A condition in odd words that the planner missed too. On an approved page, that goes out |

The first and third lists are wide on purpose, so some plain sentences are marked as conditions. The cost is one card.

The brief has no field for how to undo the work or how to tell it's done. Code keeps the old version and runs the checks, so a sentence about either would only be a second answer that could be wrong.

## Decisions worth keeping

- **Code checks before a model does.** Comparing 26 with 24 is free and always right. The reviewer is for what code can't see.
- **The builder can't say "done".** Its contract has no field for it. Code fills in the evidence table.
- **The reviewer has to quote what it saw.** A pass without a quote from the result is refused.
- **Only two rounds of fixes.** If the second doesn't settle it, the brief or the facts are wrong, and a third won't help.
- **A closed door isn't tried for ever.** After two tickets, or three tries with one, the crew waits six hours before a single test. After two failed tests it stops until a person answers the card. The alarm says so.
- **Problems from the crew's own plumbing aren't lessons.** An expired login opens the breaker. It doesn't teach the builder anything, so it isn't counted as a mistake.
- **A lesson's check sleeps until the lesson is a rule.** Switching on a check after one bad day fills a system with rules nobody can explain.
- **The money is set aside before the call and saved to disk.** If the program dies during a call, nobody knows what it cost, so the full amount counts as spent.
- **Text can't give orders.** Each role is told so. More to the point, no role has a tool to misuse.

## What it doesn't do

- Workers share a folder on one computer. For workers on several computers, put the tickets and claims in a real database.
- The number check reads digits, prices, times, days, dates and numbers written as words up to twelve. It can't see "free", and it doesn't know which price belongs to which bread. The quick check is where a person catches those.
- A yes is to one page. The crew doesn't notice that a change on another page makes this one wrong, or that one ticket should wait for another. If a link goes out before its page, the health check undoes it.
- A new message about a ticket that already has its yes becomes a ticket of its own. It doesn't stop the release.
- An approved page isn't always a true page. Until its last day it may go up again alone, even if somebody took it down in between.
- A reply is matched by thread, or by its title and sender after marks such as "Re:", "Fwd:" and "[EXT]". If staff asked somebody outside, any answer in that thread restarts the ticket, and so does a reply from a sender with the same first name. A person sees whatever comes of it, with the sender's words. With a new title and no thread, a reply becomes a new ticket.
- The alarm speaks only when something runs it. Without a second clock, a page that broke is on a card and nowhere else.
- A model service that ignores the reply limit can take a run past its ceiling by that one reply. The next call is refused. The test that did this ended at $1.22 of $1.
- Undo reads the file and then writes it. If somebody saves in the split second between, their change could be lost. In the same way, an edit saved in the moment between the check and the release would go out with it.
- An unfinished edit in a place stops every release there until it's finished or taken out. That includes a page the crew saved that never went live.
- The reserved word list in `src/checks.mjs` is short and in English. Add your own words before you rely on it.
- Any reply about finished work counts against it, even a thank-you. The crew can't tell them apart without a model.
- `--by` records a name. It doesn't prove who typed it.
