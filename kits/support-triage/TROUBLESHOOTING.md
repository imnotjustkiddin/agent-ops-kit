# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Find the words you see on the left.

| What you see | What to do |
| --- | --- |
| `command not found: node` | Node, a free program the kit runs on, isn't installed or was only just installed. Install the LTS version from https://nodejs.org, then open a new session |
| `needs a column called...` | The first row of your CSV must have the names used in `week/messages.csv`, spelled the same |
| `has a quote mark that never closes` | Open the file in a spreadsheet and save it as CSV again |
| `isn't a time I can read` | Your spreadsheet may have changed `2026-12-07 08:12` to `12/7/26 8:12`. Format the column as plain text and type it again |
| `is used twice in messages.csv` | Give every message its own id. Two messages in one conversation share a `thread`, not an `id` |
| `there's no such message or rule yet` | A line in `people.csv` names something that hadn't arrived at that time. Check the id and the time |
| `no article by that name is on the list` | `done` is for an article the report asks you to look at. Copy its name from the report, such as `scale.md` |
| `was already sent as written` | The same draft is in `people.csv` twice. Keep the first line |
| `still has [DATE] in it` | You wrote `sent` with no text, and the draft had a blank. Paste in what really went out |
| `Look at least twice as often as your shortest promise` | `check_every_minutes` in `policy.json` is too long for what you promise. Use a smaller number |
| `help/... needs a block between two --- lines` | Copy the top of another article: title, owner, review_by |
| `can't be read: ... A missing comma` | Undo your last change to that file and make it again slowly |
| `Open the order in your shop first` | The approver has to read the order page now and say what it shows as refunded, and whether a bank dispute is none, open or closed. Never guess either one |
| `Nobody has read this message` | The front desk can't approve a refund on a message with no `fine` beside it. Do the first reading, or a manager approves |
| `has been refunded already` or `has had a refund already` | Look at `refunds.csv` with the owner. It's a double, or it's for something else and the manager approves it |
| `Shipping isn't paid back` | They changed their mind. Leave shipping out, or the owner decides |
| `The shop shows ... already refunded` | Somebody paid it back in the shop. Update `refunded` in `orders.csv` from a new export |
| `Only ... can approve as ...` | The role and the name in `policy.json` don't match. If the right person changed, the owner changes `policy.json` |
| `Say which ones this refund is for` | The order has more than one line in `order-lines.csv`. Name the items, with a semicolon between |
| `private numbers taken out of` | Good. A card number or a password was in a message, and it's gone from the folder. Delete it in the first export too |
| `isn't connected` | You called something in `lib/connect-here.mjs` that nobody has written yet. See `GOING-LIVE.md` |
| Everything is outside the refund window | Your delivery dates are old, or you left `pretend_today` in your own `policy.json` |
| `The model didn't help` | The words in brackets say why. `fetch failed` means Ollama isn't running. `error 404` means the name after `--model` is wrong. `timeout` means the model took more than 3 minutes, so close other programs or use a smaller one. The rules carried on without it |

## It runs, and it does something odd

| What you see | Why, and what to do |
| --- | --- |
| "No help article answers this", and there is one | The search matches words. Add the customer's words to the `also:` line of that article |
| It quotes the wrong article | Two articles share words. Make the headings more different, in the words customers use |
| The check sends back a good reply | It only passes the article's own sentences. If the sentence is true, put it in the article |
| Everything says "nobody has read it yet" | Do the first reading: run `unread`, and write `readings.csv` as `AGENTS.md` says. If it was done, the message changed since, so read it again |
| Harmless messages are held because "it says" some word | That's `hold_anyway` in your own `rules.json`. Show the owner the message. If the phrase could never be about harm in their trade, they can say to take it out |
| "There's no reply of your own for this yet" | Write that file in `reply-drafts/` inside your own folder. The sample shop's words are never used for another company |
| An edit you've made five times isn't a rule | It changes the article's own words, makes a promise, or is in fixed words like the safety reply. Those are changed by hand. Or it was all in one conversation, which counts once |
| "Replied. Is this one done?", "isn't an answer yet" or "A reply doesn't close" | Somebody wrote to them, and the desk can't tell if that finished it. Ask the owner. If they say it's dealt with, add a row to `people.csv` with the message id and `done` |
| "That was for an earlier message, and this one came in since" | The customer wrote while the reply was being typed. Read the new one and answer it |
| "It's been quiet since our last reply" | A money question we asked a week ago got no answer. The owner says it's done, or writes again |
| One customer has two cards | They raised something new in an old conversation, such as a burn after a refund. Each has its own time. Answer both |
| "The first reader counted 3 things" | The desk found fewer. Read the customer's words and answer what's missing |
| Nothing ever says solved | It takes a "thanks, that worked" or seven quiet days. Give it a week |
| Someone who said thanks shows as reopened | Their message also had a question, or a word like "but" or "still". Read it. The desk would rather ask you than miss it |
| "It may only be a thank-you" | It sounds like thanks, and it has a word the desk doesn't know. Read it. If it is thanks, say it's done. It doesn't count against the answer |
| `Taken out with a secret` in a message | Words went out with a password. The note names the topic, or says they were ordinary words. Either way a person reads it within the hour. Read the original in the inbox it came to |
