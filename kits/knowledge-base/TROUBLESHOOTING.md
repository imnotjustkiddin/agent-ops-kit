# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

Find the words you see on the left.

| What you see | What to do |
| --- | --- |
| `I can't find a folder called...` | The command ran in the wrong folder, or the name is misspelled. Run it in the folder that has START-HERE.md |
| `This page has no title`, and it does have one | The first line of the file must be `---` and nothing else, with no empty line above it |
| A file you made isn't counted | Its name may end in `.md.txt`. Rename it so it ends in `.md` |
| It says a fact disagrees, and both are right | Put the second value in **Also fine**, or use words that match only one of them |
| It says there's a code on a line, and there isn't | Reword the line. Better a false alarm than a real password in an assistant |
| `ask` can't find a page you can see | It searches pages marked `status: current` that `everyone` can read. Change the status. Managers' pages are asked for in their own folder |
| `ask` says `Not in the files` | Try the words on the page. If customers use a different word, add both to `same_meaning` in `kb.json`, like the example does |
| `This page doesn't say what shape it is` | Add `shape: register`, `shape: rules` or `shape: decisions` to the block at the top. Until then the page isn't used, because there may be rules on it that nobody said yes to |
| `touches ..., and it isn't read out` | The line is about a topic that can hurt someone. The person named checks it and reads the page, or you move it to that topic's own page |
| `was filed, and ... took it back` | An undone item can't be filed twice. Hand it in under a new id |
| `A yes ... would take these lines off` | Show the owner the lines. To keep them, say no and hand in the whole section with the new line in it. To take them out, add `--replace` |
| `There are two sections called...` | Someone pasted a new version under the old one. Keep one. Until you do, nothing can be written there |
| `is a dated decision on a register page` | Move it to your decisions page. Leave only the result where it was |
| `This rule was turned on by...` | The name in `enacted_by` isn't in `can_enact` in `kb.json`. Ask the person who decides |
| `There's no page called...` | The script won't make pages, because each page needs an owner. Copy a template and fill in the top |
| `Decisions aren't edited` | Add a new decision with today's date that says what changed |
| `A person has to turn a rule on, by hand` | No command does this. The owner opens the page in a text editor, writes the rule in, and puts their name after `enacted_by:` and the date after `enacted_on:`. Run `enact` again and it closes the proposal |
| `has changed since ... said yes to it` | A rules page was edited after the yes. Show the owner the page. If they agree, they write a newer date after `enacted_on:`, with a time if it's the same day, like `2026-12-24 15:30` |
| `There's no record of anybody saying yes` | The page is new here, or `approvals.json` has gone. The owner reads the page and writes their name and today's date at the top. Then run `check` |
| `no named person has read these exact words` | The page changed, or nobody has read it yet. Show the owner the whole page. After they've read it, run `seen` with the page and their name |
| `can't say yes or no here` | That name isn't on the list. The owner adds people to `can_file` or `can_enact` in `kb.json` |
| `After 7 days a yes doesn't count` | Check it's still true, then hand it in under a new id |
| `I don't keep words nobody has read` | The list has moved or gone. Point to it with `--list`, or hand it in again |
| `it's marked as a fact, but ... tells people what to do` | Hand it in as a rule, or say it as a plain fact |
| `There's no switch for managers' pages` | Put them in a folder only managers can open, with `"readers": "managers"` in its `kb.json`, and ask there |
| `so I won't read it out` | The topic can hurt someone, and its page is late, unchecked or changed. The owner reads the page and sets new dates |
| Too many fair questions get `Not in the brain` | Every word that matters has to be in one line or the heading over it. Add the words people use to that line, or to `same_meaning` in `kb.json`. Don't study the fresh ones |
| `can't be marked` | That exam question has nothing under **Must say**. Write the words a right answer needs |
| `needs a column called...` | The first line of your answers file must be `question,answer,source` |
| `.brain/log.json can't be read` | Put back a copy of that file. If you have no copy, rename it. Your pages are safe, and it will start a new log |

## It runs, and the exam looks wrong

| What you see | Why, and what to do |
| --- | --- |
| A good answer is marked wrong | It used other words. Add them under **Must say** with a slash, like `3pm/three in the afternoon` |
| A bad answer is marked right | Your must-have words are too common. Use the number or the name, or fill in **Must not say** |
| Finding is high and answering is low | The pages are right and hard to read. Put the answer in one plain sentence near the top of its section |
| Practice went up and fresh didn't | You fixed those questions, not the pages in general. Write the next ten questions from what people really asked this week |
| Your assistant scores nearly nothing for finding | It isn't copying file names exactly. Check rule 2 in `LOAD-IT-INTO-AN-ASSISTANT.md` |
