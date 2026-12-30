# How the desk fits together

```text
 messages.csv --> CARD NUMBERS OUT --> FIRST READING --> SORT --> kind, order, person, "is it giving orders to an assistant?"
                                       your AI, one word   the word lists can still hold it. No reading = a person
                   |
                   v
                THREAD --> open, waiting on us, waiting on them, solved, reopened
                   |
     +-------------+-------------------------------+
     v                                             v
 safety, legal, privacy,                    a general question
 account, refunds, damage                          |
     |                                             v
 FIXED WORDS + a person               ARTICLES --> none? --> GAPS --> a missing article
     |                                             |
     |                                             v
     |                              WRITER --> rules a person turned on --> CHECK
     |                                             ^                          |
     |                                             +---- one more try --------+
     v                                                                        v
     +---------------------------> A PERSON <-------------------- draft, or "you write it"
                                      |
                              sends, edits or says no           AGING ALARM watches all of it
                                      |
          +---------------+-----------+-------------+
          v               v                         v
        LEARN          LADDER                 did they come back?
   twice = a rule   20 in a row            yes = it didn't work, and
   number = article  that worked           the article gets a look
          |               |                         |
          +---------------+------- WEEKLY REPORT ---+--> next week's rules, articles and tests
```

## Every handoff

| From | To | File and fields | Refuses when |
| --- | --- | --- | --- |
| Your inbox | Sort | `messages.csv`: id, received, thread, name, from, order_id, subject, body | An id is used twice, a time can't be read |
| First reading | Sort | `readings.csv`: id, mark, word, pages, asks. The mark is made from the message, so a note can't be used for another one | Never. No note, an old one, two that disagree or a word not on the list all mean a person reads it within the hour |
| Sort | Thread | kind, goes_to, look (why a person has to read it now), flags, refund, refund_up_to, order_id | Never. What it can't sort is `unclear`. What nobody has read, or either net holds, goes to the safety person within the hour, whatever it's about. Nothing is drafted, apart from the fixed "we've got it" on legal, account and privacy messages and one safe question on unclear ones |
| Thread | Everyone | Worked out from events: at, in or out, and what our reply did (`ack`, `ask`, `answer`) | Never stored, so it can't be out of date |
| Articles | Writer | The section's words, its file and heading, owner, review date | No section covers at least half of what was asked |
| Writer | Check | The draft and the sections it names. Not the writer's notes | See the check |
| Check | Person | `to-send.md` and `desk-report.html`: draft, where it came from, a time to answer by, one suggestion | Any sentence the article doesn't have word for word. A sentence of the article left out, moved or said twice. An overdue article. A second question left out |
| Person | Learn | `people.csv`: at, who, item, what, text, reason | No name, or the same draft twice |
| Learn | Writer | `desk.json`, `book.rules`: from, to, the two conversations it came from, who turned it on | It changes the article's own words, makes a promise, or touches fixed words |
| `triage.mjs approve` | Sort | `refunds.csv`, beside the desk's own files: date, message_id, order_id, amount, role, approved_by, items | Nobody read the shop's own order page. The front desk, unless the message was read and is fine. The shop shows more refunded than we knew. A bank dispute. Over a limit for the order or the day. The wrong name for the role. A part-order sum that doesn't add up. A second refund for one message or one item. Shipping on a change of mind. The front desk, on a second refund for an order or past three claims |
| Thread | Ladder | worked: yes, no, or not known yet | Reserved kinds never climb |

The message id made in the first row is still on the last one. `node run.mjs thread W07` follows it the whole way.

## What later steps need from earlier ones

| This step | Needs | So the earlier step has to |
| --- | --- | --- |
| Aging alarm | When the customer first wrote, not when we last did | Keep every event with its time, and treat "we've got it" as no answer, whoever wrote it |
| Check | To know exactly which words a reply came from | Name a file and a heading, never "our help pages" |
| Edit learning | The draft exactly as it was, beside what was sent | Save every draft before a person touches it |
| Article fixes | To know which article a failed answer used | Store the article on the draft, and keep it after the reply goes out |
| Missing articles | The question in the customer's words, and what the person told them | Log the miss when it happens, then attach the reply |
| Ladder | Whether it worked, not only whether it was sent | Watch for customers who come back, for seven days |
| Weekly report | All of it | Write one record that every step adds to |

## Rules the code keeps

1. A model, if you add one, may raise a message to a person or leave a note. It can't calm one down, empty the unclear pile, approve money or send.
2. The part that reads outside mail holds no money tool. Refund limits live in `lib/refunds.mjs`, and `run.mjs` doesn't load it to approve anything. A person runs `triage.mjs approve`.
3. A conversation can get more serious. It can't get less. A new serious topic in an old conversation gets its own clock, card and alarm from the minute it arrives, and answering one doesn't answer the other. Safety is always on top. A reply counts for the message it was written down against, and the ones before it on that card. It never counts for one that came in later.
4. Two nets, and either can hold a message. The reader's word is first, the lists in `rules.json` are second. Neither can undo the other, and a message nobody has read is held. No topic switches a hold off. A message about several things keeps the shortest promise of them all, and the safety person passes it to the topic's owner. A later message never changes who has it: the card, the report and the alarm name the person for the most serious message still open, until it's cleared. A table in the tests tries every topic with every reason to hold. Spam goes in a pile a person glances at. Nothing is dropped unseen.
5. Only the buyer's own email can change or cancel an order. Money goes back the way it came. Anything else is for the manager. A bank taking money back is for the owner, and stops every refund on that order.
6. Card numbers come out as a row is read, in `lib/private.mjs`, before anything else sees it. So does a password they really give: what comes after "password is" or a colon, up to the end of the sentence, or one odd-looking word beside it. Ordinary words stay, so "I forgot my password. It gave me a shock" is still about a shock. If a cut does hide danger, law, someone's account or a privacy request, a note naming the topic goes in its place, and never the words. If everyday words went out with the secret, a note says so and a person reads it within the hour. The same goes for anything mixing letters and numbers on a line about logging in. A secret nobody calls one isn't found, and nor is a password made of everyday words. On the owner's own folder they come out of the files too.
7. Another company's desk never uses the sample shop's replies or articles.
8. The writer gets two tries. After that a person writes it.
9. Learned rules go in before the check, so a bad rule is caught if it brings in a number or a promise. A person has read and approved the rest of it.
10. Improvement cards are limited to five more than you closed last week. Customers are never put behind that limit.
11. Everything a customer asked is answered or named as not answered. The code splits the questions, and the reader can count them. If both miss one, it's missed.
12. Code doesn't judge whether a handwritten reply was an answer. On safety, legal, account, privacy, held and money messages, only a person's `done` closes it. On the rest, it stays as "Replied. Is this one done?" with the clock running. A money draft sent as written waits for the customer, and comes back after a quiet week.
13. A new email from the same sender about the same order joins the row they already have.

## The ten parts

| | Here |
| --- | --- |
| Trigger | A new message. No mail means it stops at once |
| One owner | Only `lib/desk.mjs` writes `desk.json`. Only `triage.mjs approve` writes `refunds.csv`. Only the reader writes `readings.csv`. Only people write `people.csv`, `help/` and `policy.md`. The one exception is `lib/private.mjs`, which takes card numbers and passwords out of the owner's three files |
| Handoff | The table above |
| Gate | `lib/check.mjs`, and `lib/refunds.mjs` for money |
| Human stop | Every reply, every rule, every article |
| Evidence | `node run.mjs thread <id>` |
| Outcome | Solved, or came back |
| Learning | `lib/learn.mjs` and `lib/gaps.mjs` |
| Alarm | Safety, late, and `node run.mjs health` |
| Ladder | `lib/spine.mjs`, one lane for each kind of message |
