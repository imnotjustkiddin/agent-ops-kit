# How the brain fits together

```text
 meetings, chats, notes, email
          |
          v
   CAPTURE TEST --> not kept: news, maybes, passwords, orders from outside
          |
          v
   WHAT SHAPE? ----------+--------------------+
          |              |                    |
      decision        register               rule
    dated, added    overwritten        proposed, not live
          |              |                    |
          |        SAME HEADING               |
          |        ALREADY THERE?             |
          |              |                    |
          |        WHICH SOURCE WINS          |
          |          loser = a card           |
          v              v                    v
        A PERSON SAYS YES, EDITS OR SAYS NO, WITH A NAME
                         |
                         v
          WRITE TO ONE ADDRESS: file > heading  ----> its own exam question
                         |
                         v
                     THE PAGES  <------------------ fixes, by the owner
                         |                                   ^
          +--------------+--------------+                    |
          v                             v                    |
     FIND, then ANSWER              CHECK and ALARM          |
     with the source, or            overdue, disagreeing,    |
     "Not in the brain, ask Mara"   changed after a yes      |
          |                             |                    |
          v                             v                    |
        EXAM: found the page? gave the right answer? --> misses, each with its cause
```

## Every handoff

| From | To | Fields | Refuses when |
| --- | --- | --- | --- |
| Whoever listened | Capture test | id, date, who, source, shape, page, heading, text, because, checked, outside, and the three answers | Any of the first five is missing |
| Capture test | A person | The item, why it was kept, and the conflict if there is one | It's news, a maybe, a secret, a rule from outside, or an order in plain sight. The log gets the id and a fingerprint, never the words |
| A person who read it | The log and report | `seen`, with ids and a name | The name isn't on the list, or it holds a code or account number |
| A person | The page | yes, edit or no, with a name | The name isn't in `can_enact` or `can_file` and doesn't own the page. More than 7 days have passed. The words or the page changed since. It's a rule |
| A person's own hand | A rules page | The words, `enacted_by`, `enacted_on` | The name isn't in `can_enact`, the date is over 7 days old with no record, or the words changed with no newer date. Then `check` stops, and answers, search and the upload leave the page out |
| A person who read a page | The upload | `seen`, with the page and a name, kept in `approvals.json` with a fingerprint | The words changed since, or the page holds a code. Then it stays out of the upload |
| Someone asking | The log | That a question was asked, and which address answered it. Never its words | A person hasn't cleared it with `wanted`. Then the report shows a count |
| The page | The answerer | file, heading, text, owner, checked, review_by | Draft, retired or managers' pages |
| The answerer | The reader | The answer, `file > heading`, and a warning if the page is overdue or unchecked | No one line and its heading hold every word that matters and the sort of thing asked for, so "Not in the brain" and a person's name. On a careful topic: the page is late, unchecked or changed |
| The answerer | The exam | The same three | Nothing. A wrong answer is the point |
| The exam | The owner | question, what it said, found or not, right or not, what to fix | The question is marked fresh |

## What later steps need from earlier ones

| This step | Needs | So the earlier step has to |
| --- | --- | --- |
| Which source wins | Shape, date, who, and how it was checked | Record all four when it's heard. You can't work them out later |
| Write-back | One address for each thing | Refuse a page with the same heading twice |
| A rule | A person's yes | Keep a proposal apart from the page, so no agent obeys it early |
| The citation check | The exact file and heading | Answer from one named section, and copy its words |
| The exam | A right answer, written before anyone looks at the score | Bring an exam question with each new fact |
| The fix | The cause of the miss | Mark finding and answering apart |
| The alarm | An owner and a review date | Refuse to call a page current without them |
| Undo | The words that were there before | Keep them with each write |
| Writing over a section | The lines that would go | Show them first, and stop when a yes would take off more than it showed |
| A yes that means something | The exact words the person saw | Fingerprint them when they're heard, and fingerprint each page when it's read |

## Topics where a wrong answer hurts someone

`careful` in `kb.json` is the owner's list. Each entry has a topic, the words people use, the page and heading to read out, and who decides. A question with one of those words gets the whole section and that name. The words can't cover everything, and they don't have to. A question that matches nothing is refused and sent to a person. A page on this list is held until a named person has read its exact words, whatever its shape, and the check stops while it's held.

The words about to be read out are tested too, on every page and on every way out: an answer, a search and the upload. "What are the rolls made with?" sounds harmless, and the line under it might say they're fine for anybody avoiding dairy. A line like that is held, with the name of who decides, until that person has read those exact words and the page is checked and in date. The test looks for your listed words, also at the start of a longer word, and for lines that say what something is made of or who it's safe for. A line that names something you didn't list, such as "we thicken it with cashew cream", can still get past, so list the words that matter to you. While the list is blank, this test is off.

## What this can't check

- Whether a page is true, or whether a story in it is private.
- Who typed a name. It checks the name is on the list. Anyone who can edit the folder could edit a page, its date and the log.
- Whether a person wrote the date at the top. A newer date with a listed name counts as a yes, whoever typed it.
- Whether a code or a private fact is on a page in plain words, like "ask for Sam and say bluebird". It looks for numbers and mixed-up words. A person has to read for the rest, so an unread page stays out of the upload.
- Whether something handed in as a fact is really a rule. It catches the obvious words. The card asks the person, and nothing files itself.
- Meaning. The reader matches words. It turns away many fair questions, and it can still copy a true line that misses the point, so the exam matters. On 20 test questions about the bakery, 15 of them on a page, it answered 5 rightly, sent 9 to a person and used the wrong page once. It made up nothing.
- Many clashes between pages. It looks for nearly the same words with a different number, count or day, or a "never" on one side. On eight new clashes it found five, with no false alarms on eight harmless pairs. A person has to read for the rest.

## The three shapes

| Shape | Question it answers | When it changes |
| --- | --- | --- |
| Decision | Why do we do it this way? | Never. You add a newer one |
| Register | How are things now? | The old text is replaced |
| Rule | What must I do? | A person on the list turns it on |

Mix them and each one breaks. A decision inside a register is wiped by the next update. A register inside a decision log goes stale and stays forever. A rule inside either is obeyed by some and missed by others.

## The ten parts

| | Here |
| --- | --- |
| Trigger | Something was heard, somebody asked, or a week went by |
| One owner | Each page names one. Only `lib/brain.mjs` writes sections and the log |
| Handoff | The table above |
| Gate | The capture test, the shape check, the source order |
| Human stop | Reading each item, every filing, every rule, and every changed page before it's shared. Nothing goes alone |
| Evidence | `approvals.json`, `.brain/log.json` and the report: what was written, where, what was there before, who said yes and when |
| Outcome | Did a question about it get the right answer? |
| Learning | Misses become fixes. New facts bring new questions |
| Alarm | `node kb.mjs alarm`. It exits 1, so a scheduler can shout |
| Ladder | Kept as a record of how often a person agreed. It never lets anything file itself |
