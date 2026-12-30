# How the kit fits together

```text
        +-----------------------------------------------------------------+
        v                                                                 |
   CASES --> TEST --> RELEASE RULES --> version goes out                  |
                                              |                           |
                                              v                           |
   +------------- FULL REVIEW  <------------------------------+           |
   |                  |                                       |           |
   |   20 in a row unchanged + proof they worked + signature  |           |
   |                  v                                       |           |
   |            1 IN 5 CHECKED  --- unsafe, or stops working -+           |
   |                  |                                       |           |
   |   20 clean samples + proof + signature                   |           |
   |                  v                                       |           |
   |           1 IN 10 CHECKED  --- unsafe -------------------+           |
   |                                                                      |
   |   ALARM: new kind of work, results sliding, silence -> asks again    |
   v                                                                      |
   EDITS and UNSAFE items --> a person confirms the checks --> NEW CASE --+
```

The first half answers "may this version go out?" The second answers "how much of it do I still have to read?" They need each other. A test only knows the past, and a ladder without a test keeps catching the same mistake.

## The rules of the ladder

| | |
| --- | --- |
| Clean | A person sent it with no word changed |
| Reset | Any edit, or an item you turned down. The count goes to zero |
| Up one step | Twenty clean in a row, at least 10 results known, at least 8 of the last 10 good, and a signature. One signature covers one step and lasts 90 days. It covers only the unsafe rows it names |
| Going alone | Only on a signed step, and only when somebody who may sign marked that exact question and answer, in this lane, in the last 90 days. An edit to it ends the mark. An unsafe mark on that answer, in any lane and with any date, stops it until a person clears that row by name |
| Never alone | A kind with a must-pass case, or a message or draft with a risky word in it, whatever lane it was filed in |
| Reader asleep | A planted mistake was sent. Every lane asks until that reader catches the next one |
| Down at once | Anything unsafe. If it's found late, the lane still drops, whatever the row's date, until a new signature names that row. Clearing an alarm doesn't bring it back. The record of a fall names the row, and who caught it if somebody wrote that in `live/caught.csv`. Also when fewer than half of the last 10 worked, or a second edit in ten while on 1 in 5. An edit on 1 in 10 goes back to 1 in 5 |
| Alarm | Three of the last 10 are a kind with no test case, the last 10 worked at least 20 points less often than before, or nothing came for a week. Clearing one covers the kinds that were on the card, and no later kind |
| Never | Reserved lanes. They have a streak, and it changes nothing |
| New version | Every lane starts again |

`src/spine.mjs` holds the steps and counts, and other kits share it. `src/live.mjs` adds the signature, the alarm and the fresh start.

Climbing needs 8 in 10, and falling waits until under half. The gap is there so that one bad week raises an alarm before it undoes a month.

The lane and the kind on a log row are only labels, and labels can be wrong. In the sample, a sesame question was filed under "what we bake". So the kit doesn't trust them. It asks unless a person marked those exact words as fine to repeat. Approving one reply says it was right for one customer. Marking it says it's right for anybody, with nobody looking. The list of risky words is a second net, and it has holes.

## What twenty in a row doesn't prove

If nothing failed in 20, the true failure rate could still be as high as 1 - 0.05^(1/20), which is 13.9%. Put the other way: a helper that gets 1 in 10 wrong will still give you a clean twenty about 12 times in 100.

To be fairly sure that it's under 5% you need 59 clean ones, and under 1% takes 299. Nobody reads 299 before they relax. So the kit does something else. It keeps checking a share for ever, it makes the fall instant, and it keeps the worst mistakes out of the lanes that can climb.

Easy questions make it weaker still. Twenty times "is there parking?" is one question asked twenty times. The card says so before you sign.

## The handoffs

**A log row** has `id`, `at`, `lane`, `kind`, `version`, `input`, `draft`, `verdict`, `final`, `reason`, `outcome` and `outcome_at`. A case made from row `M333` is called `L-M333`, so you can walk back from a test to the customer it came from.

**A lane** in `output/lanes.json` has `step`, `streak`, `signed`, `alarm`, `alone` (how many went without a person), `could` (the failure rate it could still have) and `moves` (every step, with a reason).

## What later steps need from earlier ones

| This step | Needs | From | If it's missing |
| --- | --- | --- | --- |
| Release rules | A person's right or wrong on each exact answer | `signed/reads.csv` | Harm in friendly words goes out with a pass |
| Release rules | Every unsafe answer in the log, and its case | `live/log.csv`, `live/confirmed.csv` | One command holds a version and the other lets it out |
| Going alone | Pairs marked as fine to repeat | `signed/repeats.csv`, with a code for the policy they were marked under | A risky answer that was sent once keeps going out |
| Release rules | The rules as they were signed | `signed/rules.json` | Somebody unmarks the hard question and nobody hears |
| Release rules | Must-pass marks | The cases | A higher score hides the one that hurts someone |
| The streak | The version on every row | The log | Version d climbs on work that version c did |
| Proof it worked | A sentence on what working means | Your lanes | You count approvals and call it success |
| The alarm | The same words for `kind` and for case tags | The cases and the log | New work arrives and nobody notices |
| A new case | The words you really sent | The log | You know it was wrong, and not what right was |
| A new case | The reason for the change | The log | You fix the wrong thing |
| The next test | What the old version really wrote | The log | You'd have to ask it again, and it may answer differently |

## The ten things

| | Here |
| --- | --- |
| Trigger | A new version, or a new row in the log |
| One owner | People write verdicts, signatures and confirmed cases. The kit writes in `output/`, and in `signed/rules.json` when a person signs |
| Handoff | The row's id, from the log to the case |
| Gate | Release rules, unsigned steps, and cases that must catch their own mistake |
| Human stop | Verdicts, signatures, cases |
| Evidence | Every draft, every sent version, every move |
| Outcome | `worked` or `failed`, days later |
| Learning | Edits become cases |
| Alarm | New work, sliding results, silence |
| Ladder | This is the ladder |

## Before a release

```text
  cases/*.csv, *.jsonl          versions/a.csv      versions/c.csv
  questions + checks            answers, old        answers, new
          |                          |                   |
          +------------+-------------+-------------------+
                       v
              CODE CHECKS  (src/checks.mjs)  every case, both versions
                       |
        +--------------+-----------------+----------------------------+
        v                                v                            v
  COMPARE                         PEOPLE (optional)            MODEL JUDGE (optional)
  fixed, broken, luck             blind sheet > ratings/       scored blind, then compared
                                  > agreement                  with people's scores
        |                                |                            |
        +--------------+-----------------+----------------------------+
                       v
              A PERSON READS  (signed/reads.csv)  every new answer, dangerous ones first
                       v
              GATE  (suite.json, signed/rules.json)  every rule listed, pass or fail
                       v
              output/report-a-vs-c.html and .md     exit code 0 or 1
```

## The order of trust

1. **A named person** has the last word on each answer, both ways. They can fail one the code liked, or clear one it tripped on by saying why.
2. **Code** flags missing words and wrong numbers. It's free and gives the same result every time. Finding nothing wrong isn't a pass.
3. **A model judge** can stand in for people on more cases than people have time for, once it has shown that it agrees with them. Until then the report prints its scores and the gate ignores them. If you put a judge in the gate and it isn't trusted, the version doesn't pass.

## The rules, in suite.json

| Setting | Meaning |
| --- | --- |
| `min_cases` | Fewer cases than this and nothing passes |
| `min_pass_rate` | The share of cases the new version must pass. 0.9 is 90% |
| `max_newly_broken` | How many cases may go from pass to fail |
| `people_max_drop` | How far an average rating may fall |
| `people_required` | `true` means that nothing passes until people have rated both versions |
| learned cases | A case made from a mistake in real use has to pass and be read, even when it isn't a must-pass. `compare` and `learn` ask for the same ones, of old versions too, and one piece of code decides for both. A version with no answer to one gets "can't say yet", which is not a pass. An unsafe, changed or turned down answer with no case holds every release, unless a person says the change was only taste |
| must-pass cases | Set on each case. One failure stops the version |
| `signers` | The people who may sign rules, reads, steps and new cases. A name that isn't here is refused |
| `approval_days` | How long a yes lasts. 90 to start with. A "wrong" never runs out, and it stops every release that carries that answer. `minor` is for a fault that can't hurt anyone. It fails the case and lasts as long as a yes |
| `practice_date` | Holds the sample at one day. Remove it for real work, and the kit uses today |

## What the numbers mean

**Likely range.** 19 out of 20 is 95%, but 20 cases are a small sample. The range, 76% to 99%, is where the true rate probably sits. It's a 95% Wilson interval. More cases make it narrower.

**Luck.** Only cases where the versions differ say which one is better. Five fixed and none broken is like five coin tosses landing the same way. That happens 2 times in 32, about 6 in 100. The report uses an exact sign test for this.

**Agreement.** How often two people gave the same answer exactly the same score. If it's low, the rubric is unclear, and an average of unclear scores won't help you.

These numbers describe your cases. If your cases don't look like real use, a high score means little.

## How a false pass gets in, and what stops it

| How | What the kit does |
| --- | --- |
| An empty answer breaks no rule | No answer always fails |
| `$9` matches `$90` | Whole words and whole numbers only |
| A case has only "must not say" checks | `node run.mjs cases` calls it weak |
| The new version wins on average and fails on the one that matters | Must-pass cases |
| A bad answer to a question the older version also failed | Every new answer is read, pass or fail, and one marked wrong stops the release |
| Harm that uses all the right words | Nothing passes until a person has read it |
| An old yes covers new words | The code on a read changes with the question, the checks, the policy or one letter of the answer |
| A check is loosened to let a version by | The change is named, and the release waits for a signature |
| The judge agrees a lot and misses the bad ones | Poor ones caught and good ones passed are counted apart |
| The judge replies with nonsense | No score, and the judge isn't trusted |
| Twenty easy ones earn a step | The card counts how many were the same kind |
| Approved work that did nothing | Results are counted apart from approvals |
| Old ratings are used for new answers | A row code changes when the answer does |

**What no code here can see.** Whether an answer is true or safe, whether the person who signed really read it, and whether your AI typed a name without asking. The kit says so in its report and doesn't print a pass for them.

**A false fail happens too.** "We're not nut free" would trip a rule against "nut free". Read every failure before you believe it, and fix the check when the answer was right. Or a person can clear that one answer, with a reason, and the report shows it.
