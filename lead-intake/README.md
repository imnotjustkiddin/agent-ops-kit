# lead-intake

Checks every lead for duplicates and opt-outs before you import it.

## The problem

A list from a search or an event goes straight into a send tool. It holds repeats, people you already talk to and people who asked you to stop.

## The choice we made

Every lead goes through one door. CSV in, two CSVs out, and each rejected lead says why. The first failed check is the reason:

1. no usable email
2. opted out, by address or by domain (subdomains included)
3. a shared mailbox such as `info@`
4. already known, by email, or by name and company
5. a repeat in the same list

The opt-out file is required, and a row in it that can't be read stops the run.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install lead-intake --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

```console
$ python3 lead_intake.py sample_leads.csv --optout sample_optout.csv --existing sample_existing.csv
reject ANA@northpine.example: duplicate in this list
reject bo@quietco.example: opted out
reject cy@harbor.example: already known: same email
reject c.okafor@harbor.example: already known: same name and company
reject info@harbor.example: shared mailbox, not a person
2 accepted, 5 rejected. Files are in result/
```

## What goes wrong without it

One person gets the same note twice, or somebody who said no hears from you again.

## What it does not catch

It compares exact addresses (ignoring case) and exact names and companies (ignoring case and punctuation). It misses nicknames, initials, a changed company name and plus or dot aliases of one mailbox. It does not test that an address can receive mail. It does not decide whether you may email someone. Output requires fresh filenames. Formula-like cells get a leading quote by default. Use `--raw` only for machine imports and never open raw output as a spreadsheet.

## Tests

`python3 -m unittest`

CSV inputs must have unique, nonempty headers and consistent field counts. An opt-out list must use exactly one of `email` and `value`. Broken quoting or ambiguous headers stop the run before either output is written.
