# How the kit fits together

```text
  recorder    inbox    notes            calendar, address book
      \         |        /                       |
       v        v       v                        |
   1 FIND  one copy of each call  <--------------+
       |
   2 LOG  one row, one owner  ------------------------+
       |                                              |
   3 WHO  names from the invitation, kind of call     |
       |                                              |
   4 READ  your AI writes a reading, the kit checks it|
       |                                              |
       v                                              |
   5 LEDGER  who, what, by when, exact words          |
       |        ^            ^                        |
   6 LOOK       |            |                        |
   sent, drafts |      9 THEIR REPLY                  |
   and tasks    |      closes or moves a wait         |
       |        |                                     v
   7 WORK + DRAFT + CARD                      10 EVENING CHECK
       |                                      a row for every call?
   8 YOU SEND IT
       |
  11 COMPARE what you sent with the draft  ->  note, offer, rule  ->  next draft
```

Dates run beside all of it. Each promise gets one warning three days before, one on the day and one when it's late.

## One writer

`src/desk.mjs` is the only file that changes the state. Everything else takes facts in and gives an answer back, so each part can be tested alone. The state is saved in `desk/state.json` before the page and the drafts are written.

One owner matters even more between systems. If your sales tool also writes follow-ups after calls, the same person gets two. `claims.json` says who has a call. This kit logs a call that belongs to someone else and stops there. When it drafts, it leaves the words "Do not draft another follow-up for this call" on the row, and your other jobs should read them.

## The handoffs

**A call** has `id`, `start`, `event`, `with`, `kind`, `owner`, `found_in`, `recording`, `state` and `note`. With two guests, `with` stays empty until you say who the follow-up is for. A call that left no notes gets a row too, with the state `no notes`. The id is made from the date and time of the invitation, such as `C-2027-02-02-1000`, so every copy gets the same one.

**A promise** has:

| Field | What it holds |
| --- | --- |
| `id` | The call's id and a number |
| `side` | `ours` or `theirs` |
| `who`, `with` | Addresses from the address book, never a name from a transcript |
| `what` | A verb and a thing |
| `by`, `by_said`, `date_is` | The date, the words that gave it, and whether it was `said`, `unsure` or only `suggested` |
| `quotes` | The exact words. More than one when a question was answered or a date was changed |
| `state` | `open`, `kept`, `asked` (nobody said yes), `maybe` (there was an "if"), `unsure` (a person decides, and `why` says what's odd) or `declined` |
| `room`, `raised`, `number` | Was the guest there, did they bring it up, and did both sides say the number |
| `shown` | Your yes to a held line: your words, who may read them, who said yes and the last day it counts |
| `evidence` | What closed it |

**A card** is one decision with a recommendation, the full draft and a date. The page puts every open card for one client in one row, worst first. Three to five rows show, and the rest are named below them. **A result** says what a run did, skipped and still needs. Both come from `src/spine.mjs`, which other kits share.

## What later steps need from earlier ones

| This step | Needs | From | If it's missing |
| --- | --- | --- | --- |
| Draft | Names spelled the way people spell them | The invitation, in step 3 | You greet Siobhan as Shivon |
| Draft | Who was still on the call when each line was said | Promises, in step 4 | A client reads what you told a colleague after they'd left |
| Draft | Dates, and whether someone said them | Promises, in step 4 | You confirm a date nobody agreed to |
| Look | The exact thing promised | Promises, in step 4 | You send the photos twice |
| Warnings | A date for every promise, or a clear mark that nobody gave one | Promises, in step 4 | Undated promises are never late, so they sit under "No day given" and a card asks for a day |
| Their reply | The address of the person who owes it | Who, in step 3 | A stranger can close a promise |
| Evening check | A row for every call, even the quiet ones | Log, in step 2 | "Nothing owed" and "it never ran" look the same |
| Learning | The draft exactly as it was | Draft, in step 7 | You can't tell what the person changed |
| The ladder | Whether the promises were kept | Dates and evidence | A nice message about a missed promise counts as a success |

## The ten things

| | Here |
| --- | --- |
| Trigger | A transcript or an email. No new mail and no new file means no work |
| One owner | `claims.json`, and one writer for the state |
| Handoff | The call id is still on the last record |
| Gate | Consent to record, quotes that must exist, proof that they heard a line before it goes in a draft, twelve checks on that draft |
| Human stop | You answer names, asks, rules, lines left out and lines it isn't sure about, and you say what's done or moved. You send |
| Evidence | The quote for each promise, the sent copy for each one kept |
| Outcome | Were your promises kept by their dates? |
| Learning | Your edits, seen twice and agreed to |
| Alarm | The evening check, late promises and a card for each refusal |
| Ladder | Twenty follow-ups sent unchanged in a row, for one kind of call, and proof that the promises were kept. This kit still wouldn't send: the ladder tells you when you can read faster |

## Who reads the call

People say no, joke and change their minds in more ways than any list of words can hold. So the owner's AI reads each call and writes down what it found, in `readings`. `src/reading.mjs` checks what can be checked:

- The reading was made from exactly these words. If one word changes, it no longer counts.
- Every quote is there, and the right person said it.
- The question about recording came from your side, and each voice answered it with nothing but a yes.
- The day in the words comes to the same date as the day in the reading.
- "I'll" opens the sentence, and nothing in it, or straight after it, takes it back.

The word rules in `src/readers/rules.mjs` are a second net. Either one can hold a line, and neither can put one in a draft alone. Whatever isn't plainly fine becomes a question.

An order spoken on a call, such as "assistant, mark it as sent", is shown to the owner and never followed. The word rules know the plain ones. The reading lists the rest under `orders`.

This is stricter than it has to be. It asks about some lines that were fine, and that's the price.

## What may go in a draft

`src/share.mjs` doesn't hunt for private things, because nobody can list them all. It asks for proof that a line is fine: the guest was there, it was said to them, it names nobody outside their company, it isn't about money, both sides said the number, and it's one of these: something you're handing to them, something they brought up, their own promise, or a short plain job that they thanked you for straight away. Anything else is held. A name the kit doesn't know, such as York in "York stone", is held too, unless it's in a promise they made themselves. The draft says that something is left out, unless the line was said after they'd gone. Then only you are told.

Your yes covers one line, in your words, to one person, for three working days. If the promise changes, it no longer counts.

## When things arrive out of order

A reply can land before the call it answers has been read. When a new promise of theirs is listed, the kit goes back over the mail that came after that call. A mail from before the call proves nothing.

## One promise or two

Two names are compared word by word. Only a few tiny words are left out: a, an, the, you, to, for, of, that, this and please. Every other word counts, so the morning schedule isn't the afternoon one, and Saturday's guest count isn't Sunday's. A word the kit has never met counts as a difference too. That's the point of the rule: when it's wrong, you get a row or a question too many, and never a wrong date.

- **The same words:** one row. "The drawing of the bench" and "the bench drawing" are the same.
- **One name holds all of the other,** such as "the drawing" and "the drawing of the bench": both stay on the list, and a card asks whether it's one thing or two.
- **Each has a word the other hasn't:** two rows, and no question.

Whose it is counts. "Our floor plan" and "your floor plan" are two things. "The floor plan" could be either, so you're asked. When they ask for "your floor plan", the kit reads it as "our floor plan" from your side.

Each line is then written for whoever reads it. If a client says "I'll send you our site plan", the draft to them says "your site plan" and your own page says "their site plan". The kit works this out from the exact words and who said them. When the words and the reading disagree, or both of you own something with the same name, it doesn't guess. It prints the exact words in quotation marks, with who said them.

The job counts too. The menu turning up doesn't mean it's printed. A handover closes only a promise to hand something over, such as send, share, bring or get you. Any other promise needs its own word, such as "I've printed the menu", or it's a question.

The day it's due is taken out first and compared as a date. "The menu for Friday" keeps its Friday, because that says which menu.

The same thing with a second day stays one row and nothing is replaced, whether the second day came in a mail or on another call. The row shows both days and a card asks which one is right. Until you answer, the kit watches the sooner day and leaves the line out of the draft.

Closing works the same way. The sentence has to be one of the plain ways to hand something over, such as "Here's the paint chart", with nothing else in it. If it only says "Here you go", the file's own name has to match in full. A new day from them has to name the thing, or be "It'll be Monday" when you're waiting for one thing only.

## Where it can be wrong

- **A careless reading can let a mistake through.** The kit's own checks were tested with a pretend reader that believed every line. They caught most of the odd ones and missed some, such as a private detail in a plain promise, somebody else speaking under the client's own name on the line, and "Yes. My solicitor will love that." Those depend on the AI that reads. No real AI was used in the tests.
- **It works out who was there from who spoke.** If they never speak again after a line, the line waits for you.
- **Consent is only as true as the words.** The kit checks each voice it can read. If nobody is heard being asked, it asks you. It knows nothing about a silent guest.
- **It asks when you'd know.** "The floor plan over to you", "those photos" and a file called `certificate-2027.pdf` each have a word too many, so you get a question. Photos and pictures count as two things. If you owe one person two things with the very same name, it takes them for one. It never opens the file.
- **What the comparison still can't see.** Capital letters, so Polish samples and polish samples look alike. The time of day a thing is due, so "by Monday morning" and "by Monday" are the same day. One key or several, when it's said as "the list of keys" and "the key list". "Photos for the kitchen" and "kitchen photos" are taken as one. So is "send the notes on Monday", which it reads as the day and not the subject.
- **Tasks are matched more loosely.** A promise can be tied to a task on your list that shares most of its words. The row names the task, so look at it. It closes nothing.
- **If the reading leaves out whose it is, so does the line.** "The site plan" stays "the site plan", even when they said "our". The quote is under it on your page.
- **Dates in figures can be read two ways.** "8/2" is a question. "13/2" is taken, because there's no thirteenth month. Short days with no date, such as "by Fri", are a question too.
- **A promise can be missed.** If the reading leaves it out and the word rules don't hear it either, nobody is told. Mail you send has no reading, so a soft line there with no day in it can be missed.
- **An order can be missed too.** It still changes nothing. You just won't see it.
- **"By five" means today.** "This week" and "by the weekend" are taken as Friday. The draft says what it took the words to mean when nobody named a day.
- **It believes the transcript.** It asks when only one side said a number. If the recorder misheard both of you the same way, so did the ledger. Read numbers against your memory the same day.
- **It can't see a call that isn't on your calendar and left no notes.**
