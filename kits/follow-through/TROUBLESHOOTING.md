# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Every message from the kit starts with "Stopped:" and says what to fix.

| What you see | What to do |
| --- | --- |
| `command not found: node` | Node, a free program the kit runs on, isn't installed or was only just installed. Install the LTS version from https://nodejs.org, then open a new session |
| `Cannot find module '.../run.mjs'` | The command ran in the wrong folder. Run it in the folder that has START-HERE.md |
| `needs a time like 2027-02-02T10:00` | Write the date, a capital T and the time, with no spaces |
| `A run can't go back in time` | You've already run a later time. Use a later one, or `node run.mjs reset` |
| `there should be an empty line between the details and the words` | Put one blank line after the `Recording:` line |
| `line 3 of the conversation has no speaker` | Each line starts with a name and a colon |
| `is not valid JSON` | A missing comma or quote mark near the place it names. Undo your last edit |
| `Your own accounts aren't connected` | You used `--source connect-here` before filling it in |
| `No yes to recording` | The card says why: the line says something other than `everyone said yes`, somebody's answer wasn't a clear yes, or a voice joined after the question. Ask the people, or type your own notes. Only write the line if it's true |
| `Not read yet` | Your AI hasn't written its reading of that call. The form is in `desk/to-read`. AGENTS.md says how to fill it in |
| `a reading needs`, or `promise 2 needs` | A reading has a gap in it. Compare it with the ones in `sample/readings` |
| `It came by email from` | The transcript came only by email, from an address that isn't in `recorder_mail` in `settings.json`. Add it only if it's really your recorder |
| `nobody on your side in people.json has that name` | `voice.json` signs off with a different name. Put your own there |
| `a yes needs "who"` | Letting a line out, or a recording in, needs the full name of the person on your side who said yes |

## It got something wrong

| What happened | Why, and what to do |
| --- | --- |
| A promise is missing | Look under "Heard, and not sure" on the page. If it's there, say yes with a date. If it isn't, ask your AI to read the call again from the end |
| A line is missing from a draft | The draft says something is left out, and a card says what and why. Answer with `share:` below |
| `Who gets the follow-up?` | Two guests were invited. Name one. The other gets nothing unless you write to them |
| `Who is "Thomas" on this call?` | More than one person on the invitation could be Thomas. Or they're new, or the call wasn't on your calendar. Answer in `decisions.json` with the card's id and the right address |
| `Who did they mean by "Kieran"?` | Two people sound the same. Answer the same way |
| The date is wrong | Look at the quote. "Next Tuesday" can mean two dates and is marked. If the transcript is wrong, fix the transcript |
| A promise closed too early | Read its evidence line. It matched on the whole name of the thing. If you owe one person two things with the same name, give them different names |
| `Which day?` | You've said two days for the same thing. Pick one. Until then it watches the sooner day, and the draft leaves the line out |
| `One thing or two?` | Two promises have names that may mean the same thing, such as "the drawing" and "the drawing of the bench". Both stay listed until you say |
| I sent it, and it's still open | The message says "attached" and the sent copy has no file. Or the proof isn't plain, and there's a question called "Is this one done?". Open your sent mail and look, then answer it |
| No draft | The row says why: another owner, a draft you'd started, nothing open, or waiting for a name |
| `Draft refused` | The card lists each reason. It's usually a word on your "never" list, or a rule that makes the message longer than `max_words` in `voice.json`. The list of promises doesn't count |
| `Too late for this draft` | You didn't send it, and a day in it has gone. Call them, or write a new one |
| A line in a draft's card says `Its day had gone` | The call was read after the day passed. The rest of the draft is fine. Look for that line under Late |
| The page has only a few rows, and I have more clients | Five rows at most show first. The rest are named under them. Click to open |
| A question about something somebody said to a machine | It was said as an order on a call. Nothing was done about it. Answer no, unless it's a real job for you |

## The ids for decisions.json

Each card's id is in `desk/state.json`. An answer looks like this:

```text
{ "at": "2027-02-03T08:30", "card": "name:C-2027-02-02-1130-P2", "answer": "ciaran@oakhurst.example" }
```

| The card's id starts with | Answers it takes |
| --- | --- |
| `name:` or `speaker:` | The person's email. Add them to `people.json` first if they're new |
| `to:` | The email of the guest who gets the follow-up. It also asks this when the guest never speaks, or when somebody seems to have stood in |
| `differ:` | Any word, once you've looked at the other set of notes |
| `left:` | Answer each line by its own id, `share:` and the promise's id. `"yes"` with `"who"` (a full name from your side) and `"line"` (the exact words they may read), or `"no"` |
| `lines:` | Answer each line by its own id, `ask:` and the promise's id |
| `consent:` | `"yes"` with `"who"`, only when everyone really agreed. It counts for those words and no others |
| `reply:` | `"done"`, `"open"`, `"drop"`, or `"move"` with a `"by"` date |
| `ask:` | `"yes"` with a `"by"` date, `"done"` or `"no"`. Add `"what"` to put it in better words |
| `rule:` | `"yes"` or `"no"`. A later `"no"` undoes a rule |
| `two:` | `"one"` or `"two"` |
| `due:`, `nofile:` or `days:` | `"done"`, `"drop"`, or `"move"` with a `"by"` date |
| `send:`, `missing:`, `read:` or `problem:` | Any word. It closes the card and changes nothing else |

Use `"done"` for work that never goes through your mail, such as checking a ramp.

## Check the kit yourself

1. In `sample/recorder/oakhurst-1130.txt`, change `everyone said yes` to `not asked`. Run the demo. That call is held and nobody's words are read. Put it back.
2. In `sample/sent.json`, give message `s5` an attachment called `floor-plan.pdf`. Run the demo. The floor plan is now kept. Put it back.
3. Run `node run.mjs run --now 2027-02-05T12:00` twice after the demo. The second run says "Nothing new".
