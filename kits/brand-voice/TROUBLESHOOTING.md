# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

START-HERE.md covers the checker's messages. These are from the loop.

| What you see | What to do |
| --- | --- |
| `NOT FOUND` on a voice bank line | The message says why. The words may be missing, half a sentence, in a question or a note, or in a file with no `by:` and `ai: no` at the top. Ask the owner before you fill in those two. If nobody knows where it came from, take it out |
| `HELD BACK` on a voice bank line | It's real, but it looks private or the owner hasn't cleared it. Take the detail out. Then show the owner that line, ask if it may be shared, and add their yes to `history/shared.csv`. For a name that's fine to use, such as your shop's, add it to `names_ok` |
| `NOT A PASS` and lines marked `READ` | Normal. Those lines aren't in the claims list. Show the owner each one. Don't add a claim to make it go away |
| `Not approved yet.` and a short list | The list is only the lines nobody has proved. Read the owner each one. When they've said yes to each, use the code it gave. Never use the code before they answer |
| `There's no untouched first draft` | The yes counts. The kit won't learn from this one, because it can't tell what was changed |
| `Whose yes is this?` | Only names under `approvers` in `settings.json` count. Ask the owner who should be there |
| `Not yet.` and nothing was drafted or approved | Show the owner the message and ask what they want to say first. Save their exact words where it says. Only they can say "Routine." If it keeps stopping on something they sell, add that word to `sells` in `settings.json` |
| `Is claim ... about one person?` | Ask the owner. If it's about a customer, take the claim out. If the name is a place or a product, add it to `names_ok` |
| `Is this the right message for ...?` | What was sent shares almost no words with the draft. Show the owner both. Swap a wrong one. For a right one, fill in `worked` |
| `This doesn't belong between the --- lines` | Move that line below the second `---`, where it's checked. Only id, setting, page and kind stay at the top |
| `... hasn't said yes to this row` | It's a habit, a note or a second table on the voice bank page. Show the owner that row. Add their yes to `history/shared.csv`, with the cells joined by a bar, or take the row out |
| `A claim behind ... has ended or changed` | The yes no longer counts. Show the owner the draft again |
| `Only ... can make a rule` | Someone else's name is on a row in `stated.csv`. Ask the owner about that rule |
| `The yes to ... no longer holds` | Time, words or a claim changed. Show the owner the draft again |
| `Should this edit be a rule?` | Show the owner the exact words. Add a row to `stated.csv` with those words. For a yes, the kind is `yes cut`, `yes add` or `yes swap`, with the new word in `instead` for a swap. For a no, it's `fact` |
| `SET ASIDE` or `Is ... private?` | Ask the owner, then write yes or no in the private column |
| `0 rules` after `learn` | Normal at first. A rule needs the same edit twice in the same setting, and then the owner's yes. `compare` shows what it has seen |
| A rule you don't agree with | Add a row to `history/stated.csv` with your name and what you do want. For a phrase you want to keep, use `add` as the kind |
| `Your own edits say no` on a good sentence | The rule is too wide. Say so in `stated.csv`, or send it your way twice and the rule goes |
| `doesn't say which page it was drafted from` | `approve` needs to know. Copy the page version from the top of the brief into the file, as the message shows |
| `I don't check what's between` marks | Assistants like to wrap a draft in those. Take them out |
| `was drafted from page...` | The rules changed after that draft was written. Draft it again |
| `went out, and its words are missing` | There's a sent date and no file in `history/sent`. Add the file. Don't clear the date |
| `was never sent. Why?` | Put a word in the reason column of `pairs.csv` |
| `The words have changed since` | Someone edited a draft after it was approved. Give the new one a new id |
| `has no setting` | Write email, post, or your own word for it. Use the same word every time |
| `The rule page is out of date` | Run `learn`. Then find out why it hadn't run |
| The score went down | Look at what kind of message it was before you worry. A hard month has hard letters in it |

## How to check the kit yourself

1. `node --test` ends with `fail 0`.
2. Run the demo twice. The two reports are the same.
3. In `output/juniper/history/sent/E-1210.md`, take out the word "cinnamon". Then type `node run.mjs learn --voice output/juniper --today 2027-01-04`. With only one edit left on that side, the old rule comes back.
