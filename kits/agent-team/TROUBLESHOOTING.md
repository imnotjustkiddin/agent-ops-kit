# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Find the words you see on the left. A message that starts with "Stopped:" says what to fix. For one ticket, `node run.mjs show T-242` has the whole story.

| What you see | What to do |
| --- | --- |
| `command not found: node` or `'node' is not recognized` | Node, a free program the kit runs on, isn't installed or was only just installed. Install the LTS version from https://nodejs.org, then open a new session |
| `Cannot find module '.../run.mjs'` | The command ran in the wrong folder. Run it in the folder that has START-HERE.md |
| `This kit needs Node 20 or newer` | Install the LTS version from https://nodejs.org/en/download. |
| `is not valid JSON` | A settings or ticket file has a typing mistake, often a missing comma or quote mark near the place it names. Undo your last edit. |
| `isn't on the list of people who may answer` | Use a name from `people` in `team.json`, or add yours there. |
| `can't be answered now. It is waiting its turn` | The card is held back by this week's limit. Answer the ones you have, and it comes next week. |
| `The stand-in has no planner reply for` | The stand-in only knows the sample tickets. Connect a real model. |
| `another worker has it` | Nothing is wrong. The next run will pick it up if it still needs work. |
| `Another program is using` | Another run is busy with the same small file. If the computer crashed, run it again and the old lock is cleared. |
| `FAILED: The next call could cost up to` | You've reached a ceiling. For a run, use `--ceiling` with a higher number. For one ticket, read its trail first, then `retry` it. |
| `did not give a usable answer in 3 attempts` | The trail says which rule was broken. With a small local model, try a larger one, then `retry`. |
| `the quote is not in` | The planner changed the wording or made it up. This is the check doing its job. |
| `no fact in the brief supports it` | A number, time or day isn't in the facts. Add it to your facts file if it's true. |
| `A quick check, because nobody has said yes to` | Nothing is wrong. Only a whole page that was approved before, word for word, goes out alone. Read before and after, and answer. If this exact page may go out again, say until which day. |
| `Is it time yet?` | The message has a sentence that sounds like a condition. Say yes only if it's met. |
| `is waiting for something. Has it happened?` | The job waits for a person's word or an event. Nothing is done until you say yes. |
| `Read this now` | The message has a word such as ill, refund, gas or bank. No helper has touched it. Deal with it yourself. If it's ordinary work, answer change and say so. |
| `Closed without work` | Messages the crew did nothing about. Read them. To open one again, answer change and give its number. |
| `Give the last day this page may be used again` | Use a date like 2026-12-18, at most 90 days away. |
| `The page changed after` ... `said yes` | Somebody, or another ticket, changed the page before the yes was carried out. The card says what it said and what it says now. Read the whole page and answer again. |
| `This card changed after` ... `answered it` | The words on the card aren't the ones that were answered. Read it again. If nobody edited the crew's files, ask your AI what did. |
| `the yes is out of date` or `said yes too late` | The yes was more than five days old, or the card had run out. A new card comes. |
| `the rest isn't what was saved` | The page customers see is blank, or changed in a way nobody asked for. The crew put it back. Look at how the site publishes, or at what `live()` gives back. |
| `NOT undone` or `couldn't undo it` | The release broke something, and customers may still see it. The card says why the old version isn't back. Fix the page by hand now, look at it, then answer the card. The alarm goes on until you do. |
| `isn't part of this ticket, and customers see something else there now` | Publishing changed a page the ticket never touched. Look at how the site publishes. |
| `An unfinished edit is in the way` | Somebody saved a change that isn't live yet, and a release would have published it. Finish that edit or take it out, then answer the card with yes. |
| `Can't reach the` | The connection dropped. Finished work is kept. If the card says it stopped in the middle of a release, the change may be live already. The next try looks first. When the place opens for you, answer the card with yes. |
| `The ticket says` and `the brief doesn't` | A date, day or amount in the message didn't make it into the plan. Check that it isn't a condition, such as "not before Thursday". |
| `is on the reserved list` | A person always decides this one. Take it off the list only if you'd be happy never to see it. |
| `An outsider can ask, but can't set that` | Somebody outside asked for a price or something else reserved. The crew won't act on it. |
| `the starting facts changed` | You edited a facts file after the plan was made. The ticket goes back to the planner by itself. |
| `the file changed underneath it` | Another ticket, or a person, edited the same words. It's built and reviewed again. |
| `was broken before this release` | The place failed its health check before the crew touched it. Fix that by hand, then `retry` the ticket. |
| `saved, but not live` | The saved copy is right and customers see the old one. In the sample, look at `publish-list.json`. |
| `the breaker is open` | Two tickets, or one ticket three times, failed for the same reason. Fix the reason and answer the card. Without an answer, one ticket is tried after six hours. |
| `The crew has stopped trying and waits for a person` | Two of those later tries failed as well. Nothing more is tried until you fix the reason and answer the card. |
| `Old mistakes would get through again` | Somebody changed a check, and a mistake it used to catch now passes. Undo that change. Nothing runs until you do. |
| `Check your API key` | The key is wrong, or it has a space in it. Set it again, outside the chat. |
| `Check the model name` | Copy the exact name from the provider's list of models. |
| `Can't reach localhost:11434` | The program that runs your local model isn't open. Start it, then `retry`. |
| `The reply was cut short` | Raise `max_output_tokens` for that role in `team.json`. This also raises the amount set aside for each call. |
| `A file called STOP is in the kit folder` | Delete that file, then `retry` the ticket. |

## Start clean

Delete the `crew` folder. Nothing else depends on it.

## How to check the kit yourself

1. Run `node --test`. Expect 116 passes.
2. Run `node run.mjs demo` twice. The two runs print the same thing, because the sample has its own calendar.
3. Turn off your internet connection and run the demo. It still works, because the stand-in never uses it.
4. Open `data/start/lessons.json` and delete three of the four sightings under `new_page_not_on_publish_list`. Run the demo. It ends with 10 done instead of 12. T-253 is saved but not live, as T-244 was the week before, and T-254 is undone because it links to a page that isn't there. Nothing had taught the crew better. Put the sightings back afterwards.
