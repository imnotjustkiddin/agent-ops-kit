# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Find the words you see on the left. Every message from the kit starts with "Stopped:" and says what to fix.

| What you see | What to do |
| --- | --- |
| `command not found: node` or `'node' is not recognized` | Node, a free program the kit runs on, isn't installed or was only just installed. Install the LTS version from https://nodejs.org, then open a new session |
| `Cannot find module '.../run.mjs'` | The command ran in the wrong folder. Run it in the folder that has START-HERE.md |
| `This kit needs Node 20 or newer` | Install the LTS version from https://nodejs.org/en/download. |
| `is not valid JSON` | A settings file has a typing mistake, often a missing comma or quote mark near the place it names. Undo your last edit. |
| `is missing the column` | Your CSV needs the same column names as the sample. Copy the first line from the file in `data/`. |
| `cells, found` | A cell has a comma in it. Put quote marks around that cell, or save the file from a spreadsheet as CSV. |
| `appears twice` | Two rows share an id. Give each its own. |
| `can't tell who they are` | A message came from somebody the kit can't place, and it might be a no. Read it. If your AI is sure that it isn't a no, `read` it. If it is, close it with `answer X1 --no --who C05` or `door D09 --no --who C05`, once the owner says who it is |
| `Nobody has approved this line` | The address, the stop line or the sales line changed. Read it to the owner, then `approve-line legal-address`, `legal-stop` or `legal-sales` |
| `doesn't say "` and a company name | The checked reason has to have the company's name in it. Reword it, open the link and `check-fact` again |
| `at the same company is in the CRM as` | Somebody there is a customer, or asked to be left alone. Ask the person named. Add a state to `crm_states_we_may_write_to` only if it's always fine to write |
| `signs again` | A setting or some wording changed after the owner signed. Show them the new words, then `let-go` again |
| `Another run is in progress` | Wait for the other run to finish. If the computer crashed, run the command again and the kit clears the old lock itself. |
| `output/ belongs to the campaign` | You changed the campaign id. Copy the `output` folder somewhere safe if you want its records, then `reset`. The do-not-contact list stays and counts for the new campaign. |
| `Who does it cover?` | Somebody said no for a colleague or the whole company, or we can't tell. Show the owner the words, then use `covers` with the message id, `--who` and the owner's name. |
| `This could be somebody who said no` | Same name, and we can't be sure it's the same person. Ask the owner. If it's somebody else, use `not-same` with a reason. |
| `Do we write to somebody with this job title` | Nobody has decided about that title. Ask, then add it to `roles_wanted` or `roles_not_wanted` in `config/campaign.json`. |
| `output/ holds a practice run` | The demo ran, and the people in `data/` have changed since. `reset`, then start. |
| `There's a run of yours in output/` | The demo would clear it. Finish with it first, then `reset`. |
| `Not approved`, after you approved it | The words changed since your yes. Read `output/review.md` again and approve again. |
| `0 written to the outbox` | Read the reasons underneath. The usual ones are the weekend, the daily limit, the time of day or a missing approval. |
| A mailbox says `STOPPED` | Read the reason beside it. Fix that, then update `data/mailboxes.json`. Don't move its messages to another mailbox. |
| `config/parts.json points at ... which isn't there` | Somebody moved or renamed a setting. Point the map at its new place. |
| Every part says "too early" | That's right for a first month. Put real totals in `data/season-parts.csv` as you get them. Never make them up. |
| `two open tests` | Finish or stop one. Two changes to one part at the same time can't be told apart. |
| `0 new, 0 seen before` from replies | The sample replies arrive from 13 January. Add `--date 2027-01-15`. |
| `Campaign is paused` | A spam complaint or too many bounces. Find out why, then run `node run.mjs restart --by Sam`, with the name of someone on the team list. |
| `A file called STOP is in the kit folder` | Someone stopped the campaign. Find out who and why before you delete that file. |
| `problem(s)` from reconcile | Two records disagree. Fix the cause before you send again. If the line says `Check by hand`, look in the sender's own list. |
| `can't be a rule without a source` | A row in `market-notes.csv` is approved with a blank in it. Add the source, link and date, or set it back to `proposed`. |
| `HELD` beside an invite | That rep needs three relevant posts live. Run `posts` and `approve-posts`, and wait for the dates to pass. |
| `is already in Wren's post` | Two reps have told the same story. Ask the second one for their own. |
| `Needs a yes` beside a LinkedIn message | Read it on the review page, then run `approve --all` with a name and the code, then `linkedin` again. |
| `Nobody has answered this before` | Answer it once with `teach`. The next person who asks gets the same words. |
| `has no draft` | Price, contract, legal and medical questions never get one. Neither does a message with a word the kit doesn't know. Write your own and pass it with `--text`. |
| `isn't on the team list` | Only the owner and the reps in `config/reps.json` can say yes. Add a name to `also_may_approve` if the owner agrees. |
| `belongs to an older page` | A message changed after you read it. Read the review page again and use the new code. |
| `Nobody has approved this` | A cold note has a sentence that isn't in `config/copy-bar.json` under `lines`. Take it out, or have a person add it with proof and run `approve-line`. |
| `Nobody has opened the link` | Open the link. If it says what the note says, run `check-fact` with the company's id and your name. |
| `is missing a postal address` or similar | A line the law asks for is blank in `config/campaign.json`. Fill it in. |
| `There's no finished copy at` | Your notes offer something that doesn't exist yet. Make it, and point `config/offer.json` at it. |
| `The inbox didn't answer` | Nothing goes out until the inbox can be read, because a no could be in it. |
| `we can't tell who they are` | Somebody said no from an address nobody knows. Find out who, then run `answer` with the reply's id, `--no`, `--who` and the contact's id. |
| `This might be a no` | Read it. If it is, run `answer` with `--no`. |
| `Read that one first` | A newer message from them might be a no, so the older answer waits. Deal with the newer one, then come back. If it came from an older campaign, run `answer` with its id and `--skip` or `--no`. |
| `nobody has read it on the desk` | They, or somebody at their company, wrote after the desk last ran. Run `desk`, read it, then answer. |
| `It didn't go` | The sender failed. The reply is still owed. Run the same command again. |
| `The calendar has no matching record` | The booking didn't stick. Nothing was marked. Look in the calendar, then try again. |
| `can't jump to` | A lead moves one stage at a time. Do the stage it names first. |
| `Live sending is locked` | Good. See GOING-LIVE.md. |

## Start clean

`node run.mjs reset` clears the results. It only deletes files that the kit made. Your data and settings stay as they are. So does the `do-not-contact` folder, because people who said no have to stay on the list. It counts for every results folder.

## How to check the kit yourself

1. Run `node --test`. Expect 165 passes on the original files.
2. Run the demo twice. The results should match exactly.
3. Pick any message in the outbox. Find the person in `data/contacts.csv`, the company in `data/accounts.csv` and the reason for writing in the `signal` column. Every fact in the message should be there, and `data/fact-checks.csv` says who opened the link. The other sentences are in `config/copy-bar.json` under `lines`, each with its proof.
4. Add `email,colin.marsh@northgate.example,Phoned to opt out,2027-01-12` as a new last line in `data/suppression.csv`. Run `node run.mjs reset`, then `node run.mjs prepare`. Colin should say `stop`. Nora Pike, the next person at his company, takes his place. The demo needs Colin, so it will stop halfway until you remove the line. To leave a whole company alone, use `domain,northgate.example` in place of the `email` part. Remove the line afterwards.
5. Turn off your internet connection and run the demo. Nothing changes, because nothing uses it.
