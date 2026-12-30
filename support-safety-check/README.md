# support-safety-check

Screens a support reply draft for private data, risk words and promises.

## The problem

A reply written fast can carry another customer's address, a card number, an admission or a promise nobody can keep.

## The choice we made

A script reads the draft before a person sends it. It flags, with the line number:

- private data: email addresses, phone numbers, card numbers (checked with the Luhn sum), US social security numbers, common key and token shapes, a password written out
- promises: money back or free time, a fix or delivery by a date, "guarantee"
- risk words: legal, health and safety. Add your own with `--words words.json`

It never prints the private value, only its last four characters. `--allow` lets an address through, such as your own help inbox.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install support-safety-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

```console
$ python3 safety_check.py sample_draft.txt
line 3: private data: card number: ...1111
line 3: promise: promise of money back or free time: I will refund
line 5: promise: promise about time or outcome: will be fixed by
line 5: risk words: legal: our fault
line 7: private data: email address: ...mple
HOLD: 5 thing(s) to check
```

## What goes wrong without it

The person sending checks tone and spelling, and the private line goes out with it.

## What it does not catch

It matches patterns in English, so it misses a promise said another way, a name, a street address, other countries' ID numbers and many kinds of key. It can flag harmless text. It does not know if the reply is true or whether you may make a promise. It reads plain text only. `PASS` means nothing matched, not that the reply is safe.

## Tests

`python3 -m unittest`
