# presend-gate

Check an email sequence before anything goes out.

## The problem

An email sequence can read well and still go out with a problem: paragraphs that run together, an unfilled name, or a link in the first message.

## The choice we made

The rules live in a config file, and a script checks every step against them. Any `FAIL` means don't send. An unknown key in the config is an error, so a typo can't switch a check off.

| Key | Default | Fails when |
| --- | --- | --- |
| `blank_line_between_paragraphs` | true | two lines of text touch in a body |
| `banned_words` | none | a listed word or phrase is in a subject or body |
| `first_step_links` | false | the first subject or body has a link (when set to false) |
| `max_subject_chars` | 60 | a subject is longer than this |

An unfilled `{{variable}}`, an empty body and a sequence with no steps always fail.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install presend-gate --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Use YAML booleans without quotes. The first-message link check covers HTTP(S), www and domain-like text. It can flag filenames. Invalid config exits 2.

```console
$ python3 presend_gate.py sample_sequence.json --config gate.example.yaml
PASS
$ python3 presend_gate.py failing_sequence.json --config gate.example.yaml
FAIL step 1: paragraphs need a blank line between them
FAIL step 1: banned word 'act now'
FAIL step 1: no link in the first message
FAIL step 1: unfilled variable 'first_name'
4 problem(s): do not send
```

It exits 0 on a pass and 1 on a fail, so you can put it in front of your send step.

## What goes wrong without it

People review the words and miss the format. Spacing and spam signals matter as much as the copy.

## Limits

It checks format. It can't tell you if a message is true, wanted, legal to send or likely to reach the inbox. It reads plain text. It checks the subject and body for banned words, and the first subject and body for links when the rule is enabled.

## Tests

`python3 -m unittest`
