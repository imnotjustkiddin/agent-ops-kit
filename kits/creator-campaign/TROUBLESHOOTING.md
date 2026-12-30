# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

START-HERE.md covers the sums. If you started with an older copy of this kit, copy your numbers into the new blank sheets, because some have new columns. These come from `run.mjs`.

| What you see | What to do |
| --- | --- |
| `nobody is on the list yet` | Start with `04-sourcing.csv`. Give each person an id: C1, C2, C3 |
| `C9 isn't in 04-sourcing.csv` | A typing mistake in the id, or somebody skipped the first sheet |
| `isn't marked Hire` | You've made a deal or a code for someone you didn't pick. Find out which sheet is right |
| `there's no yes in 05-outreach-log.csv` | Write down their answer, or don't count on them |
| `the payouts add up to...` | The halves don't make the fee. Look at the signed agreement, then fix the sheet that's wrong |
| `isn't a date. Write it like 2027-02-17` | Your spreadsheet changed how dates look when it saved. Set the date columns to the format `yyyy-mm-dd`, then save as CSV again |
| `isn't in 00-people.csv` | Is it a real person who may do this? Then the owner adds them. If not, find out who really said yes |
| `doesn't say yes to "approve"` | That person is on the list for other jobs. Get the yes from somebody who may give it |
| `was a yes to version` | The file that went up isn't the one that was approved. Look at the live post now |
| `A2 was a yes to ...` and another file name | The post names a different file. Look at the live post, then find out which file went up |
| `I can't find ... in the cuts folder` | Put the approved video back in `cuts`, with the same name. Without it, nobody can prove which file was approved |
| `doesn't say which video it's about` | Fill in `post_id` on that row. Until then it could be about any of that creator's videos |
| `Yes as it is, or yes after a change?` | Ask the reviewer exactly that. Write the answer under `as_it_is`. If it's after a change, wait for the new file |
| `reads like a condition` | Ask again. If it's a full yes now, have them say so in new words with today's date |
| `Nobody has approved the story frames yet`, or the words under the post | Type the words in a text file in `cuts`, give it a row in the log, and get a yes for it |
| `Check the fact again` | The fact runs out before the post goes up. Look at today's price list, then write the new dates |
| `Who signed K1?` | Find the signed deal. Don't pay until it has a name from your list |
| `Being told isn't proof` | Ask the creator for a screenshot of where their viewers are |
| `Put your business name in a checked fact` | The label is fine if that's your business. The owner types the name on the NAME row of `07-facts.csv`, spelled the same way, with its proof and who checked it |
| `changed after A2 said yes`, `which captions were read` | A person reads the captions beside the video again. Then write the new yes and the fingerprint |
| `is on Nia Okafor's page` | Take the other creator's name or pay off that page before anyone sees it |
| `isn't one of the plain labels` | Use "This is an ad", "Ad" or "Loop paid me", with nothing else on the line. To add your name, fill in the NAME row of `07-facts.csv` first |
| `sounds like software` | Take it off the list. If it's a real person, describe the job in other words |
| `both say they're paid on signing`, `is more than half` | Read the signed deal. Copy what it says under `pay_plan`, like "60% on signing". Don't pay the second one yet |
| `caption files beside it` | Keep the one that goes up in `cuts`, and move the others out |
| `There's no due date` | Read the signed deal and write the day |
| `Which one is right?` about a due date | Read the signed deal. Fix the date, or fix `pay_plan` if that was copied down wrong |
| `I can't work out the due date` | Compare the date with the signed deal yourself. Wording like "half within 14 days of the second video" is one it can read |
| `has money in it` | Take pay out of the brief. If it's a price, add it to `07-facts.csv` with its proof |
| `A newer cut came in after A2` | The old yes is over. A person watches the newest one |
| `a yes lasts 14 days` | Watch it again. If it's still right, write a new date |
| `doesn't say which file was watched` | Work out the fingerprint of the file, and ask the reviewer if that's the one they saw. Don't guess |
| `isn't the file that A2 said yes to` | Somebody saved over it. Find the approved file, or approve this one as a new version |
| `is hired, and this is missing` | Ask the creator for a screenshot. Look at the last ten posts, line up the view counts and take the middle one |
| `on the list twice`, `The payments for K1 add up to` | Don't pay. Open the signed deal and fix the wrong row first |
| `there's no stop line` | Fill in `check_week` and `check_under` in `00-numbers.csv` |
| `is under your stop line` | Do what you wrote in the measurement plan. It stays until the next count |
| `claims more than a count can show` | Write what you counted. Leave the cause open |
| `looks like it has a bank, card or phone number` | Take it out of the sheet, and keep it in your payment app |
| `it went up without a yes` | If it's live, look at it now. If it's fine, the reviewer writes the approval with today's date and a note that it came late. Don't write an earlier date |
| `story frames have no label` | Call the creator. Save a screenshot before and after |
| `it was paid too early` | The money has gone. Agree a date for the video in writing |
| `isn't unique, so nobody can tell whose customer it was` | Change one code before launch. After launch, you'll have to report the two together |
| `nobody tested NIA before the first post` | Test it now, and write today's date |
| `should be 21, but the sheet says 28` | The reading and the weekly count disagree. The weekly count is the one from the door |
| `The count for ... is missing` | Ask who had the door list. If it's lost, write "lost" in the note and leave the number empty |
| `it was paid on..., after the due date` | It stays on the list, because it happened. Leave the real date in. It doesn't stop the next campaign |
| `was paid, but the budget line` | Put what you really paid in the `actual` column of `03-budget.csv` |
| `Nobody has decided` | Use `decide` with the name of the person who did |
| `is already there. I won't write over a campaign` | Choose another folder name |

## How to check the kit yourself

1. `node --test` ends with `fail 0`.
2. Run the demo twice. The two pages are the same.
3. In `output/campus-ride/11-posts.csv`, change P4's `approval_id` to `A3`. Run `node run.mjs check output/campus-ride`. It should say A3 says "Change".
4. In `output/campus-ride/cuts`, change one word in `campusride_nia_video1_v2.txt` and check again. It should say that isn't the file A2 said yes to.
5. In `output/campus-ride`, follow C1 from the first sheet to the last. You should find the same person, the same $1,200 and the same two videos.
