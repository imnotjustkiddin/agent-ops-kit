# How the system fits together

```text
 market notes + sources          sample posts        each rep's stories
          |                            |                     |
   1 RESEARCH > rules            3 PATTERN STUDY > formulas  |
          |                            +---------+-----------+
          v                                      v
   2 SIGNALS: why now?                4 EACH REP'S PAGE > queue > live posts
          |                                      |
          v                                      v
   6 FIND, CHECK, SUPPRESS            5 CREDIBILITY GATE: 3 posts live?
          |                                      |
          v                                      v
   7 WRITE AND TEST > a person says yes > 8 SEND (email) and VISIT, INVITE (by hand)
                                                 |
                                                 v
                          9 REPLY DESK: owed until the answer has gone
                             |          ^                    |
                             v          | voice rules        v
                     10 TWENTY IN A ROW-+            11 BOOK > calendar record
                                                             v
                                              12 THE CALL (a person) > recap, plan
                                                             v
                                              13 CUSTOMER > past cases
                                                             v
                          14 LEARN > a proposed note > a person approves > back to 1
```

`output/state.json` is the memory between the steps.

Two things sit beside that line. **The front door** (`door.mjs`) catches people who write first and hands them to one owner. **The engine** (`engine.mjs`) looks at every part, finds the one furthest from its bar and proposes one change.

## Every part has its own engine

`config/parts.json` lists all 25 parts. Each has a job, its files, the parts it feeds, the settings you can change, and a bar for A+. The same loop runs on each one:

1. **Measure.** Count good results out of all results, from the kit's own records and last season's totals.
2. **Hold it to the bar.** Under the smallest useful count, the answer is "too early", however good it looks.
3. **Find the weakest.** Safety comes first. After that, it's the part furthest from its bar.
4. **Change one setting.** If the results already point at something, that's the one. If a change is plainly right, do it. If it needs a test, work out how many people a fair test takes first.
5. **A person says yes**, and the new setting goes back into the file the part reads.

Three checks keep the map whole. A test fails if a file in `src/` belongs to no part. It fails if a part can't be traced back to research. And the kit stops if a setting on the map isn't where the map says it is.

## What each step hands on

| Step | File | Hands on |
| --- | --- | --- |
| Research | `research.mjs` | `rules`, each with its `note` (id, grade, source, link), `insight`, `do_not_say`, `topics`, `avoid_signals` |
| Pattern study | `study.mjs` | `formulas`: `opening`, `format`, `beats`, `winners`, `accounts`, `seen_in` |
| Each rep's page | `content.mjs` | `posts`: `rep`, `slides`, `status`, `slot`, `url`, `live_at` |
| Credibility gate | `content.mjs` | `ok`, `live`, `need`, `why` |
| Find and check | `pipeline.mjs` | `contacts`: `rep`, `stage`, `reason`. `accounts`: `signal`, `signal_source`, `signal_kind` |
| Facts | `facts.mjs` | `fact_checks`: the exact reason, link and date, who opened it and when. Who already knows a company |
| Write and test | `bar.mjs`, `yes.mjs` | `drafts`: `body`, `bar` (each test, its method and source). `approvals`: a hash of the exact words, the words, who said yes and when |
| First reader | `reading.mjs` | `readings`: the `kind`, what it's `about`, a saved `answer` that fits, the `quote` it rests on, who a no `covers`, and the exact text it was for |
| Customer records | `crm.mjs` | Whether anybody at that company is off limits, and who to ask |
| Inbox | `inbox.mjs` | `events` and `unmatched`. Read again by the gate, each time something goes out |
| The one list | `keep.mjs`, `never.mjs` | `suppression` and `asks`, kept in `do-not-contact/no-list.csv`, `no-questions.csv`, `heard.json` and `settled.json` for every results folder |
| The gate | `gate.mjs` | `held` and why, or `result`. `desk_read`: which messages a person has had in front of them |
| Send | `pipeline.mjs` | `sends`: `status`, `planned`, `provider_id` |
| LinkedIn | `touches.mjs` | `touches`: `kind`, `text`, `done_at`, `task_id`, `approved_by` |
| Reply desk | `desk.mjs` | `answers`: `status`, `body`, `offered`, `provider_id`. `edits`: `draft`, `sent`, `tags`, `why` |
| Ladder | `ladder.mjs` | `go` (ask or auto) and `why`, worked out from `verdicts` each time. `standing`: who signed for a kind, and when |
| Booking | `booking.mjs` | `meetings`: `start`, `end`, `record` |
| The call | `handoff.mjs` | `recaps`: `body`, `gaps`, `reserved`, `status` |
| Stages | `stages.mjs` | `deals`: `stage`, and a `log` with the proof for each move |
| Customers | `cases.mjs` | `cases`: `situation`, `decision`, `reason`, `outcome`, `worked`, `sources` |
| Learn | `learn.mjs` | `proposed` notes, in the same shape as `market-notes.csv` |
| Mailbox health | `mailbox.mjs` | For each rep: `ok`, `allow` (how many today) and `why` |
| Front door | `door.mjs` | `owner`, `due`, `draft` or the reason there isn't one. `also`: the same person's other forms |
| Turn up | `meetings.mjs` | `reminded`, and `missed` with a count |
| What it costs | `money.mjs` | `a_call`, `a_customer`, and the share of what a customer is worth |
| Tests | `trial.mjs` | `done`, `winner` and what it says in words |
| The engine | `engine.mjs` | `weakest` and one `change` |

## What later steps need from earlier ones

A middle piece looks fine alone and fails the next piece quietly. This is what breaks if you leave something out.

| Later step | Needs | From | Without it |
| --- | --- | --- | --- |
| Invites | A link and a date for each live post, and its topic | Each rep's page | "Scheduled" gets counted as "live", and strangers see an empty page |
| First message | A dated fact with a link | Signals | The message says nothing true about them |
| Copy tests | The approved insight, and words not to say | Research | Nobody can tell a claim from a guess |
| Learning | The kind of signal, saved on the company | Signals | You know that it worked, but not why |
| Answers | Which rep owns the person | Find and check | Two people reply, or nobody does |
| Voice rules | The draft and what was sent, both kept | Reply desk | The same edit gets made for ever |
| Twenty in a row | Exact match, plus what happened after | Reply desk | Drafts that nobody answers get trusted |
| Booking | The times that were offered | Reply desk | "Thursday works" can't be matched to anything |
| Cold email | Who has written to us first | Front door | Somebody who asked for help gets a cold follow-up |
| Send | Bounces and spam reports for each mailbox | Mailbox health | One bad list ruins the address your whole company uses |
| Turn up | When the call was booked | Booking | People get a reminder an hour after they said yes |
| The engine | Good results and all results, for every part | Every part | You fix the loudest part, not the weakest |
| Recap | The buyer's own words, and who does what by when | The call note | The plan is one-sided |
| Customer cases | The reason and the outcome, not only the decision | Old mail | You repeat what was done, even when it failed |

## The adapters

An adapter is a small file that connects the pipeline to one outside service. Each job has a folder in `adapters/`. `sample.mjs` works now, on made-up data. `connect-here.mjs` is where a real provider goes, and the comment at the top says exactly what it must return. `config/adapters.json` chooses which one runs.

| Job | Works now | Real version goes in |
| --- | --- | --- |
| Find companies | `accounts/sample.mjs` | `accounts/connect-here.mjs` |
| Find people | `contacts/sample.mjs` | `contacts/connect-here.mjs` |
| Look up an address | `enrichment/sample.mjs` | `enrichment/connect-here.mjs` |
| Check an address | `verification/sample.mjs` | `verification/connect-here.mjs` |
| Customer records | `crm/sample.mjs` | `crm/connect-here.mjs` |
| Write the copy | `writer/template.mjs` | `writer/connect-here.mjs` |
| Read replies | `replies/sample.mjs` | `replies/connect-here.mjs` |
| Posts to study | `posts/sample.mjs` | `posts/connect-here.mjs` |
| Queue posts | `scheduler/sample.mjs` | `scheduler/connect-here.mjs` |
| LinkedIn tasks | `network/sample.mjs` | `network/connect-here.mjs` |
| Calendar | `calendar/sample.mjs` | `calendar/connect-here.mjs` |
| Old mail and call notes | `history/sample.mjs` | `history/connect-here.mjs` |
| Send | `sender/dry-run.mjs` | `sender/live.mjs`, which always refuses |

## Decisions worth keeping

- **Weakest first, one change at a time.** Change two things at once and you can't tell which one did it.
- **Most small teams can't test reply rates.** Going from 2.6% to 4% takes about 2,600 people on each side. The kit says so, and tells you to read replies instead.
- **A mailbox limit can lower the daily cap and never raise it.** A stopped mailbox's messages wait. They don't move to another one.
- **Read is not done.** A reply stays owed until its answer has gone. If the mailbox is down, it's still on the desk.
- **The free check comes first.** `desk` counts new replies before it does anything that could cost money. No new mail means it stops.
- **The ladder is stricter than the voice check.** A draft that's 96% the same counts as "as is" for learning. It still puts the count back to zero.
- **A count isn't enough.** Twenty clean sends only count when at least 10 have a known ending and half of those went well. They have to be your own, the owner has to sign, the signature lasts 30 days, and one edit ends it. Cold emails always need a yes.
- **A stage needs proof.** Nobody is "booked" without a calendar record.
- **The kit never invents a story.** No story from the rep means no post.
- **Missing is not zero.** A company with no staff count is held for a person. It isn't scored low.
- **An approval covers exact words.** Change one letter and the approval is gone. It needs a name from the team list and the code on the page, and it lasts 14 days.
- **Allowed sentences, not banned words.** A list of bad words can't catch a new lie. So a cold note may only use sentences a person approved with proof, and one checked fact. Anything left over holds the message.
- **An unknown word means a person.** "Charge", "rates" and "per head" all mean price, and there's always one more. If the owner's AI hasn't read the message, the desk drafts only when it knows every word. The list of topics is there to label a message, never to clear one.
- **Two readers, and doubt goes to a person.** The owner's AI understands more ways of saying things than a list does, and it quotes the words it relied on. The list can't be talked round. It sends a message to a person when it sees something like a no, and it can't put somebody on the do-not-contact list against a reading. That used to happen to "Sounds good, thanks!" A note only counts as "away" when every word in it is an away word, because that's the only kind that lets the messages carry on. A fooled reading can put a wrong draft in front of a person, and nothing worse.
- **A list of states that are fine, not states that aren't.** "Won", "active client" and "do not contact" all mean leave them alone, and every CRM has its own words. One such record holds the whole company.
- **A saved answer never goes alone.** The kit can't tell a health question put gently from a small one.
- **A signature covers the wording.** It's tied to every settings file, saved answer and the offer. Change anything and the owner signs again. That's stricter than it needs to be, and it can't be got round.
- **A saved answer must cover the whole question.** If any word in the question isn't one the answer was written for, a person gets it, with the close answer as a hint.
- **There is one way out.** Every email, answer, LinkedIn step, calendar invite, reminder, missed call note, recap and front door answer goes through `goesOut` in `gate.mjs`. It reads the inbox, the forms and the list again for each one, right before it goes. A message from that person or their company that nobody has read on the desk holds it, and so does an open "this might be a no", even when you're answering an older message. The three tools that can reach a person refuse to work anywhere else, and a test goes through every command to prove it.
- **The inbox is read before anything goes out.** If it can't be read, nothing goes. If a message might be a no and nobody can tell who it's from, everything waits, web forms included.
- **The kit says what it can't check.** It can't open a link or prove that you read something. It keeps the name of the person who says they did.
- **A no belongs to a person at a company, not to an address.** One check, `offLimits` in `suppress.mjs`, looks at the name, every address we know and the company. It runs at the draft, the yes, the send, the follow-up, LinkedIn, booking, the reminder, the recap and every card that says to write to somebody. ihalloran@ on the list stops ines.halloran@ at the same company. The owner can say they're two people, by name and with a reason.
- **Who does a no cover?** Only the sender, when that's plain. If it names somebody else or the company, or came from somebody we never wrote to, the whole company waits until the owner says. The question is kept in `no-questions.csv`, so it holds in the next campaign too.
- **One list for the whole kit.** Two results folders used to mean two lists, so a no in one was unknown in the other. Now `do-not-contact` belongs to the kit folder. Each results folder keeps a copy. It also remembers which exact messages are settled, so an old no from somebody who isn't in the new campaign doesn't hold everybody up. Change one word, or send a new one, and it holds again. Lists and records from older folders inside the kit are added at the start of each run, and nothing is dropped. A folder outside the kit is added the first time you use it.
- **A reset never clears a no.** The list stays, and the demo has a list of its own.
- **Intent is saved before sending.** If the computer dies halfway through, the next run asks the sender what happened. It doesn't send again. If the sender doesn't know, a person checks.
- **Anything that might be a no stops the mail.** A clear no goes on the list at once. "Yes, then stop" stops everything and goes to the owner, who says which it is. Stopping too soon costs one lead. The other mistake costs trust, and maybe a fine.
- **Reply text is never an instruction.** One sample reply tells the kit to email everyone. It goes to a person.
- **A no doesn't open the door to a colleague.** Once someone at a company has been written to, the kit won't add another person there.
