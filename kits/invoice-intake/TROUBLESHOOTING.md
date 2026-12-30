# Troubleshooting

**You don't have to fix these yourself.** Copy the message to your AI and say: "Look this up in TROUBLESHOOTING.md and fix it. Ask me first if it needs a decision." The commands below are for your AI.

START-HERE.md has a table for the mail desk. This one is for the money desk and the demo.

| What you see | What to do |
| --- | --- |
| `UNKNOWN` on a bank line | Nothing is broken. Ask whoever has the receipt, then use `teach`. If it's a one-off, add `--once` |
| `isn't a name I know. The amount fits...` | The bank shortened a supplier's name. Look at the payment it suggests. If it's right, `teach --line ... --payee ...` |
| `was paid..., and nobody wrote that payment down` | Either somebody paid and forgot to say, or the same bill went out twice. Look at the bank before you add anything to `payments.csv` |
| `hasn't checked this yes today` | Run `node intake.mjs paylist`, with the same folders and `--out`, then record the payment again |
| `The yes for ... no longer counts` | Something changed after the approval, or it got old. If money has gone out, tell the approver and call the supplier now. Then `run`, `clear --code changed` with a checker's reason, `run`, and a new `approve` |
| `are both for that amount` or `in one go` | Look at the bank's reference and ask whoever paid. Then `teach --line ... --payments P-...,P-...` |
| `more than the bank says` or `less than the bank says` | Find out what was really sent, and why. Look for a bill paid twice first. If the rest is still to come, `teach --line ... --payments P-... --part --why "..."`. If it was a fee, `teach --line ... --payments P-... --rest "Bank charges" --why "..."` |
| `lets 25.00 through as a fee` | The difference is bigger than your limit. If it's real, the owner can raise `small_difference` in `start.json`. First make sure it isn't a second bill |
| `the bill says when to pay, and I couldn't read it` | Open the bill and pay by the day on it. The kit won't use your usual days in its place |
| `BILL?` | Money went out with no bill behind it. Ask the shop for a copy. Categories that never have one go under `no_bill_needed` in `start.json` |
| `The bank lines don't add up to the statement` | The download is missing a line or has one twice. Download the month again. Check that you copied the statement's balances into the right columns |
| `is still open. Close the oldest month first` | Do that. A gap in November will turn up in December as a mystery |
| `hasn't reached the bank. Nobody has said why` | If it was paid in the last few days, say so with `teach --line P-... --why "..."`. If it was weeks ago, call the supplier. It may never have been sent |
| `was closed, and its numbers have changed since` | Somebody edited a bank file, a payment or a balance in a finished month. Put it back, and make the correction in the open month |
| `UNREAD` | The file for that month or that balance isn't there, or it's too old. Get a new one. Don't type in the old number |
| `approved this one, so somebody else has to pay it` | One person can't do both. Put another name under `payers` in `start.json`, someone who doesn't close the month |
| `is closed, so a payment can't be added to it` | Use a day in the open month, and tell whoever closes. The finished month stays as it was |
| `can't close a month` or `doesn't pay bills here` | The names are in `start.json`. Keep the payer and the closer different people |
| `taught me that ... is ...` | Two people disagree about the same bank text. Ask both. Then use `--once` or `--replace` |
| `gives the mail desk a bank` | Someone put both kinds of access on one desk. Take it out of `connections.json` |
| `The money desk doesn't open...` | Code was changed so that the money side reads mail. Undo that |
| `Another approval is running` | A lock was left behind. Check that no other window is busy, then delete the `register.lock` it names |
| The alarm says a job is late, and you know it ran | Look at `runs.csv`. If the last state is `failed`, it started and didn't finish. That counts as not run |

## Start clean

`node run.mjs reset` deletes `output/` and nothing else. Your own folders are never touched by the demo.

## How to check the kit yourself

1. `node --test` ends with `fail 0`.
2. Run the demo twice and compare the two reports. They're the same.
3. In `output/money/bank-2026-12.csv`, delete one line and type `node books.mjs report --month 2026-12 --folder output/money --mail output/mail --mail-out output/mail-out --out output --today 2027-01-04`. The report says the numbers don't add up, and by how much.
4. Pick a paid bill in the report. Find it in `messages.csv`, `register.csv`, `payments.csv` and the bank file. It should take you under a minute.
