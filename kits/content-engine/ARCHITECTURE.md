# How the system fits together

```text
 goals, voice, lanes        watch list             proof you own
        |                       |                        |
        |                1 FIND: score against           |
        |                  the account's own median      |
        |                       |                        |
        |                2 TAKE APART: code measures,    |
        |                  comments become questions     |
        |                       |                        |
        +----------> 3 WRITE: question + proof + shape <-+
                                |
                     4 SCRIPT GATE <------------------------------+
                                |                                 |
                     a person says yes to the scripts             |
                                |                                 |
                     5 SHOOT: one long recording                  |
                                |                                 |
                     6 EDIT: two different videos a card          |
                                |                                 |
                     a person says yes to the stills              |
                                |                                 |
                     7 TRIAL: shown to strangers, read at 72h     |
                                |                                 |
                     8 NATIVE VERSIONS > QUEUE > a person > OUT   |
                                |                                 |
                     9 READ at 24h, 7 days, 30 days               |
                                |                                 |
                    10 SCOREBOARD: a verdict, or too early        |
                                |                                 |
                    11 ONE RULE CHANGES, when a person agrees ----+
                                |
                     questions under our own posts go back to 3
```

## One id, all the way

A `source_id` is made the moment something comes in: `S-EXJ7MsvUA89` for a post, `S-EXJ7MsvUA89-c2` for the second comment under it, `S-ask-01` for a question somebody sent us, `S-own-oc1` for a comment on one of our own posts. Every later record carries it. `src/store.mjs` refuses to save a script, edit, post or reading without one, and `test/journey.test.mjs` follows one from start to finish.

## What each stage hands on

Every file is in `output/`. One stage writes each file.

| File | Written by | Holds |
| --- | --- | --- |
| `signals.json` | find | `source_id`, `kind`, `text`, `on` (the post it was under), `question`, `order` |
| `scored.json` | find | `views`, `median`, `times`, `band`, `point_hours` (the age it was compared at, or 0 if each post was read once), `read_at` |
| `yeses.json` | approve, about | `what`, `id`, `by`, `at`, and `sig`, the fingerprint of the exact version. For a line that's about nobody real, `line` and `word` instead. A spot check has `script`, the card it leans on |
| `teardowns.json` | find | `url`, `seconds`, `words_per_second`, `cuts_per_10s`, `spoken_hook`, `caption_hook`, `pattern`, `read_from`, `notes`. Empty means nobody measured it. `saved` marks a post noted before the pull |
| `patterns.json` | find | `status` (lead or watching), `winners`, `accounts` |
| `tests.json` | write | `variable`, `arms`, how many cards test and how many keep |
| `cards.json` | write | `source_id`, `asked_by`, `proof_id`, `pattern_id`, `rule_ids`, `hooks` with a `hook_id`, `keep`, `body` with `cue`, `frame` and `removable`, `ask`, `mode`, `asked` (who asked, where and when), `asides` (numbers that aren't claims), `about` (who's in it, who paid, any lifelike AI picture), `signed` and `approved_at` |
| `edits.json` | edit | `hook_id`, `pieces` (from, to, zoom), `cutaways`, `captions`, `left_out`, `opens_on`, `checks`, `stills_signed` and `stills_at` |
| `posts.json` | plan | everything above that identifies it, plus `lane`, `text`, `slides`, `about`, `due`, `signed`, `by`, `approved_at`, `problems`, `platform_id`, `published_at` |
| `snapshots.json` | the daily run | `hours`, `taken_at`, `late`, `numbers` |
| `trials.json` | the daily run | `skip`, `reach`, `winner`, `counts`, `why` |
| `scoreboard.json` | learn | two numbers a lane, `posts`, `ready`, `verdict`, `source_ids` |
| `learned.json` | learn | the proposed change, the numbers behind it, `status`, `source_ids` |
| `rules.json` | learn | the rules the script gate reads |
| `proof_wanted.json` | write | questions people asked that you have no proof for yet |
| `ladder.json` | approve | clean approvals in a row, for each lane |
| `runs.json` | every stage | what it did, skipped, needs from you, and what failed |

## What later steps need from earlier ones

This table is why the parts are the shape they are. Read it from the left when something seems like extra work.

| Later on, this has to happen | So this earlier step has to |
| --- | --- |
| The rules for the next batch change | The card records its kind of hook and its rules before filming |
| A verdict is fair | The batch is planned as a test of one thing before anybody writes |
| Two trial versions count as different videos | The script has a beat that can come out, and the shoot records both openings |
| A trial is read at 72 hours | The daily run happens every day, and a late reading is marked late |
| A cutaway lands on a word | The script marks the word and names the footage |
| One long recording splits itself | The person says "card three" out loud |
| The cutter picks the right take | The person says the whole line again after a mistake |
| The picture can punch in without going soft | It's filmed in 4K for a 1080 video |
| One video fits a shorter platform | The script has a beat that can come out |
| Every platform gets its own words | The card carries a proof and a promise, and the caption comes later |
| "Comment LIST" gets an answer | The reply is set up before the script passes |
| Something can be shown on screen | Every card names a proof with a file |
| Posts are compared fairly | Views are saved at 2, 7 and 30 days, starting on day one. With one reading each, posts under a week old wait |
| Winners can be taken apart | The pull is no bigger than one day's teardowns, because the video links expire |
| An account that went quiet isn't mistaken for a bad week | An empty pull is reported as empty |
| An approval means something | The yes is tied to the exact words, slides, pictures and edit, has a name from the owner's list and a date, and runs out after 45 days |
| Somebody can check a claim | The proof lists the exact lines it rests on, and the kit finds them in the file |
| A customer can be in a post | Their written permission is on file, with what it covers, where and until when |
| You can tell if any of this brings customers | Somebody asks each person how they heard, and writes it down |
| A crash doesn't post twice | The sender looks for the post before it sends |
| The next batch has topics | Comments on our own posts come back with the id of the post they were under |

## What stops, and why

| It stops when | Because |
| --- | --- |
| A pull would pass the month's limit | A paid service bills for what it returns |
| A rule has no check | A rule that nothing enforces is a wish |
| A line shares six words in a row with any post we read, or nearly does | Shapes are fair to learn from. Words belong to somebody. This covers every line, caption and slide, on their own and joined together |
| A number isn't in the lines the proof gives, or one of those lines isn't a whole sentence in the file | A proof that nobody can open proves nothing |
| A real person may be in it and there's no form that covers this use today | They get to choose, and a form can run out |
| A paid post doesn't say so first | The reader should know before they read it |
| A needed line was never said cleanly | A gap in the middle can't be edited away |
| The two versions differ only in the hook | It can count as the same video twice |
| Words, pictures or the edit changed after approval | The person said yes to something else. It's checked before filming, cutting and planning, and last of all right before a post goes out |
| A post on a spot check leans on a script that changed, lost its yes or ran out of time | Nobody read the post itself, only the script. So the script's yes is checked again on the day |
| Somebody's form ended, changed or went away, or has a date or a word the kit can't read | People can change their minds. Every unsent post with them in it is held, even one you've approved. The forms are read again right before each post |
| A yes is over 45 days old | Prices, facts and people's minds change |
| The yes comes from a name that isn't on the list | Somebody has to answer for it |
| There's a file called `STOP` anywhere in the kit or its output, checked right before each post | You need a switch that works when nothing else does |
| A page hasn't shown you this exact version in full | A yes to something you haven't seen isn't a yes. `shown.json` holds what each page showed |
| The yes isn't in `yeses.json` | That file is the only record of a yes that counts. A status, a name or a date written on a card or a post is only for show |
| A draft says its own customer is nobody real | Only a person can say so. Their answer is kept with the exact line, for one post |
| There's no spending limit, or no price to work with | Any pull would be allowed |
| The best take lost a word that matters, such as "not" | It would say the opposite. Only the, a, an, and, that and so may go missing |
| Fewer than ten posts are a week old, or they cover under four weeks | You'd be reading noise |

## What goes to a person

Most of what can go wrong is in the meaning, and code can't read that. So the kit doesn't try to list every risky word. A lane that has earned a spot check can post by itself only words that a person already read in the script, about nobody, with nobody paying, and with nothing like a price or a promise in it. **Any new sentence waits for a person.** Prices, people, paid posts and a capital letter that might be a name also need a yes of their own, and `approve posts all` leaves them out.

The list of price and promise words can miss one. Then the only cover is that a person read that exact sentence in the script. And `yeses.json` is an ordinary file. It stops mistakes and drafts, and it can't stop somebody who edits it on purpose.

Holding good work is a fault as well. `test/good-posts.json` has twenty ordinary, honest posts, and a test fails if more than four are held.

The gate says pass only for what it checked. The scripts page puts each sentence beside the closest line of proof, and lists the ones with no number under "nothing was checked".

## Adapters

| Job | Sample | What you connect |
| --- | --- | --- |
| `posts` | Made-up posts | An official API, or your own export |
| `transcript` | A practice recording, word by word | Speech to text with a time for each word |
| `writer` | Drafts already written | You, or a model |
| `renderer` | Draws slides as SVG | ffmpeg or Remotion |
| `scheduler` | `dry-run` writes text files | A scheduler that sets the paid and AI labels |
| `metrics` | Practice results, who got in touch, and a time log | Each platform's own numbers, and your own two lists |

Change one word in `config/adapters.json` to switch. Every `connect-here.mjs` refuses to run until somebody writes it.
