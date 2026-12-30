# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Every message the kit stops with is one plain sentence after the word `Stopped:`. Here are the usual ones.

| It says | Do this |
| --- | --- |
| `node: command not found` | Install Node 20.11 or newer from [nodejs.org](https://nodejs.org), then open a new session |
| `"timestamp" is missing` | Your source calls it something else. Rename the field in your adapter, not in `score.mjs` |
| `views should be a number, and this says "12K"` | You copied it from the page. Use the raw number from the export |
| `This pull would cost about ...` | You're at `month_limit` in `config/engine.json`. Pull fewer posts, or raise it on purpose |
| `Batch 1 isn't finished` | Run `learn` first. The next batch needs what this one taught |
| `No topic has a question, a proof and a pattern behind it` | Usually the proof is missing. Add it to `config/proof.json` and run `write` again, or pull again on a later day |
| `The whole batch is held` | Two scripts clash, such as two that open with the same words. Change a draft, then run `write` again |
| `Rule S-14 says ..., but nothing checks it` | Add the check to `src/gate.mjs`, or take the rule out |
| `I never heard "card 3" in the recording` | Say it again on a new recording, with a pause before it. Or add the two words to the transcript at the right time |
| `was never said cleanly. Record it again` | Something else was said in the middle of every take. Film that line once more, put the new recording in place, and run `edit` again. It cuts only the cards that are missing |
| `Were the cards filmed in another order?` | The number you said out loud doesn't match the card. Use the order on the shoot sheet |
| `changed after it was approved` | Somebody edited the words, the pictures or the edit. Look at it and approve again |
| `a yes lasts 45 days` | Read it again and give a new yes. To change the limit, use `approval` in `config/engine.json` |
| `isn't on the list of people who may say yes` | Add the person's real name to `approvers` in `config/goals.json`. Never an AI's name |
| `The number ... isn't in proof ...` | Fix the script, or add the line it came from to the proof, word for word. If it isn't a claim, such as "count ten by hand", put the phrase in the script's `asides` |
| `It may be about a real person` | If it is, put their form in `config/consents.json` and name them. If it's a place or a product, add it to `known_names` in `config/voice.json`. If it's nobody, show the owner the line in `queue.html`. When they say so, record it with `about`. It covers that line in that post, which then needs its own yes |
| `The form for ... says ... for "until"` | Ask the owner what the signed form says. Write a real day, like 2027-12-31, or the words `no end`. Don't guess the day or the month |
| `I don't know what that means for the yes` | The form has a field the kit doesn't use. If they took the yes back, delete the row. If it's only a note, move it into the signed file |
| `the form for ... changed after it was approved` | The page has the new form on it. Show the owner the post and ask again |
| `The numbers were blank` | Somebody saved an empty entry. Ask for the real numbers. Never type a zero to fill the gap |
| `need a yes of their own, by id` | There's a price, a person or a payment in it. Show that one post to the owner and approve it by its id |
| `nothing has fingerprinted the finished file` | Your renderer needs `print(post)`. The comment in `adapters/renderer/connect-here.mjs` says how |
| `No page has shown ... the way it is now` | Something changed after the page was made. The page has been drawn again. Show it to the owner, then ask again |
| `Is “...” a real person?` | Ask the owner. If it's a place or a product you'll use again, add it to `known_names` in `config/voice.json` |
| `There's a file called STOP in ...` | That's the off switch. Only the owner deletes it |
| `There's no spending limit` | Ask the owner for one, and put it in `month_limit` as a plain number |
| `I didn't hear “not”` | Listen to that take. If the word is there, the transcript is wrong, so fix the transcript. If it isn't, film the line again |
| `Copy whole sentences` | The proof's `says` has part of a sentence. Copy all of it |
| `the script behind this post changed` | Somebody changed the script after the yes. Show the owner the post in `queue.html` and ask again |
| `may be a price or a promise` | The lane has earned spot checks, but this post hasn't. Show it to the owner |
| `No numbers were entered` | The daily job ran and found nothing to read. Ask who types the numbers in, or check the connection. Leave the gap empty |
| `The daily job has never run` | Run `days` up to today, then set it up to run each day |
| `needs the label` | Your scheduler can't set the paid or AI label. Post that one by hand and set it yourself |
| `Too close to the words on ...` | Two platforms have nearly the same caption. Write one again with `change` |
| `missed its day. It moved to ...` | The daily run was off, or a `STOP` file was there. Late posts go to the next free days, never all at once |
| `there's nothing to compare` | A platform gave no 72-hour number. Choose a version yourself with `pick` |
| `Nothing called all is waiting` | It's already approved, or the step before hasn't run |

## The page looks empty

- **No posts at 3x.** Normal for a quiet week. If every account says "no baseline", you have fewer than eight other posts to compare with, at the same age, or a week old if you read each one once. In the sample, setupnotes.example is left unscored for this reason.
- **No pattern has reached "lead".** You need three winners on three different accounts. Add accounts, not exceptions.
- **Every lane says too early.** Ten posts, each at least a week old, over four weeks. There's no way round it.

## The render went wrong

- **`No such filter: subtitles`.** Your ffmpeg was built without libass. Get a full build from [ffmpeg.org](https://ffmpeg.org/download.html).
- **`No such file or directory`.** The take and each cutaway have to be in the same folder as the command, with the names it uses, such as `ten-tries.mp4`.
- **Captions run ahead or behind.** The transcript came from a different file, or the phone recorded at a changing frame rate. Convert the take to a steady 30 frames a second first, then transcribe that copy.
- **The picture is soft on the punch-ins.** You filmed at 1080. Film at 4K, or set `punch` and `tight` to 1 in `config/engine.json`.

## Start again

`node run.mjs reset` clears `output/`. It won't clear a folder that has files it didn't make.
