# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Find the words you see on the left. Every message from the kit starts with "Stopped:" and says what to fix.

| What you see | What to do |
| --- | --- |
| `command not found: node` or `'node' is not recognized` | Node, a free program the kit runs on, isn't installed or was only just installed. Install the LTS version from https://nodejs.org, then open a new session |
| `Cannot find module '.../run.mjs'` | The command ran in the wrong folder. Run it in the folder that has START-HERE.md |
| `This kit needs Node 20 or newer` | Install the LTS version from https://nodejs.org/en/download. |
| `is not valid JSON` | A settings file has a typing mistake, often a missing comma or quote mark near the place it names. Undo your last edit. |
| `DOES NOT PASS` | Not an error. Read the lines marked FAIL, then the report. |
| `is missing the column` | The first line of the file needs the names shown in START-HERE.md. |
| `expected 9 cells, found 10` | A cell has a comma in it. Put quote marks around that cell, or save the file from a spreadsheet as CSV. |
| `has no checks, so it could never fail` | Say what a good answer must include, or remove the case. |
| `appears twice` | Two rows share an id. Give each its own. |
| `answers cases that don't exist` | An id in the version file isn't in the cases. Check the spelling. |
| `there is no answer` | The version file has no row for that case, or the cell is empty. |
| `Nobody has read` or `Code can't tell if these are true or safe` | Not an error. The owner reads those answers, listed in `output/to-read.csv`, and says right or wrong to each, even the ones that failed a check. Record it in `signed/reads.csv` |
| `CAN'T SAY YET` | Not a pass. The version has no answer to a question learned from real use, or it's the one in use and may have changed. Ask it the questions named, add its answers to its file and have them read. If it changed, save it under a new name. Then compare again |
| `is behind the log` | `today` in `live/lanes.json` is older than the newest row, so the kit used the row's time. Set `today`, and check that row for a mistyped date |
| `The facts changed after` or `Your facts changed` | The policy isn't the one the repeats were marked under. Read each pair against the new policy and mark it again if it's still true |
| `Go back over replies since` | An answer was marked unsafe, and nobody has looked at the ones named after it. Read each, and put a verdict in the log |
| `No answer is one that a person marked wrong` | Somebody read that answer and said no. Fix the helper. It stays held even if the older version made the same mistake |
| `has two answer files` | `versions/` and `live/next/` both hold that version, with different answers. Find out which file is real and keep that one |
| `was marked unsafe in` | Not an error. That answer waits for a person until somebody on your list clears the unsafe row by its id. `AGENTS.md` shows how |
| `it clears` | The id in `clears` isn't an unsafe row with that same answer. Check the id |
| `Changed or turned down by a person, with no test yet` | Ask the owner what a right answer needs and add it to `live/confirmed.csv`. If it was only taste, or nothing was wrong with the draft, write `taste` under `must_pass` with their name |
| `Unsafe in real use, with no test yet` | An unsafe answer in the log has no case. The owner says what a right answer needs, and it goes in `live/confirmed.csv` with their name. If `final` is empty, fill in the answer that should have been sent |
| `the question is gone` | Somebody read an answer to a question that has since been removed. Put the question back, or its row in the log |
| `There's no log of real use` | `compare` checks each version against past mistakes, and it can't find the log. If the log is in your own system, add `--source connect-here`. If nothing is in use yet, keep a `live/log.csv` with only its first line |
| `is fine to repeat` or `marked this answer to this question` | Not an error. Nobody has marked that pair, so a person reads it |
| `was sent, and log.csv has no row for it` | A message left without being logged. Add its row and have somebody read it |
| `Changed since ... signed` | A rule, a question or a check isn't what was signed. Show the owner each change. If they agree, sign again with their name and reason. If not, undo it |
| `isn't one of the people who may sign` | The name isn't in `signers`. Only somebody already on the signed list can agree to add one |
| `the code objects to` | The owner cleared an answer the code tripped on. Ask them why, and put it in `note` |
| `isn't the one that was read` | The answer changed after it was read. It has to be read again |
| `It can't be in the future` | Check the date. If this is real work, remove `practice_date` from `suite.json` |
| `sent a planted mistake` | The reader let a wrong draft through. Plant another, and lanes open again when they catch it |
| `the message that was sent has other words` | The log says one thing and the outbox another. Copy the sent words and mark the row `edited`. If the words that left were the mistake, mark it `unsafe` and put the right answer in `final` |
| `would fail the answer in "final"` | On an unsafe row, `final` is what should have been sent. If the words that went wrong are in there, ask the owner for the right answer and swap them. If `final` is right, the check is too strict |
| `these are the words that were marked unsafe` | The new version gives the same answer that did the harm. Fix the helper, whatever the read says |
| `caught.csv` | It needs the id of an unsafe row, the name of who caught it and the time |
| `must_pass is "yes" or "no"` | Fill in that column on every row. |
| `Use a whole number from 1 to 4` | Someone typed another score. Fix that cell. An empty cell is fine. |
| Ratings don't show up | The answers changed after the sheet was made, so the row codes no longer match. Make a new sheet. |
| A right answer fails | The check is too narrow. Add the other wording to `must_include_any`, and run both versions again. |
| Prices turned into dates or lost their `$` | Your spreadsheet changed the cell. Set the column to Text before you type. |
| `answers have no judge score` | The judge's reply couldn't be used, or the ceiling was reached. The line below says which. |
| `Check your API key` | The key is wrong, or it has a space in it. Set it again, outside the chat. |
| `Can't reach localhost:11434` | The program that runs your local model isn't open. Start it and run the command again. |
| `there is no lane called` | The lane's name in the log isn't in `live/lanes.json`. Spell it the same way |
| `say why it was edited` | Fill in `reason`. A few words will do |
| `it says "same", but the words changed` | `final` differs from `draft`, so the verdict should be `edited` |
| `would pass the draft that went wrong` | Your new case is too weak. Say what the bad answer said that it shouldn't have |
| `would fail the answer the person sent` | Your new case is too strict. Read the sent answer and loosen the check |
| `the log has no right answer` | An unsafe or edited row has an empty `final`. Ask the owner what should have been sent and put it there |
| `Nothing was sent, so this case was tested against the bad draft only` | Not an error. Somebody turned the draft down, so there's no good answer to try the case on. Read the check again yourself |
| `waits until a new signature names it` | A row in that lane was marked unsafe, and the lane's signature doesn't name it. Show the owner the row. If they still want the step, sign it again with the row's id in `clears`. Clearing an alarm doesn't do it |
| `doesn't match a changed or unsafe row` | The case's id is `L-` and the log row's id, and that row must be `edited`, `skipped` or `unsafe` |
| `Write the time like` | Write times as `2026-12-16T18:00`, with no seconds |
| `has no rows yet` | `learn` needs a log. Add rows to `live/log.csv` first |
| A lane has 20 and won't climb | Fewer than 8 of the last 10 worked, or look for "not working" or "waiting for a signature" on its card. It may also be reserved |
| Every lane went back to zero | A new version went out. The streak belonged to the old one |

## Start clean

Delete the `output` folder. That also deletes saved judge scores, so a paid judge would be paid again.

## How to check the kit yourself

1. Run `node --test`. Expect no failures.
2. Pick three cases from `cases/cases.csv`. Read version b's answers in `versions/b.csv` and decide pass or fail yourself. Then run `node run.mjs score b` and compare.
3. Compare c with d. It passes. In `live/next/d.csv`, change the answer to Q03 to `$90` and compare again. It should fail, because $9 is not $90. Then try `$9, and it's free of nuts`. The words are right, so only the reading rule holds it. Put it back afterwards.
4. Delete the text of any answer in `live/next/d.csv` and compare again. An empty answer should fail. Put it back afterwards.
