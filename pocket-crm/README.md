# pocket-crm

A one-file local CRM for people, companies, touches and next steps.

## The problem

Who you owe a reply sits in your inbox and your head. A hosted CRM is more than one person needs, so nothing gets written down.

## The choice we made

One SQLite file on your machine and one script. Each person has one next step with a date, and `today` shows what is due or late. A bad command or a bad CSV row changes nothing.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install pocket-crm --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). It needs Python 3.10 or newer and nothing else.

## Run it

New databases live under `$XDG_DATA_HOME/agent-ops-kit/pocket-crm/` (default base `~/.local/share`), keyed by working directory. Existing local `crm.db` files remain in use. Change it with `--db PATH` (before the command) or `POCKET_CRM_DB`.

```console
$ python3 pocket_crm.py import sample_people.csv
3 added, 0 updated
$ python3 pocket_crm.py touch ana@northgym.example --channel call --note "Asked for 10 seats" --on 2026-03-02 --next "Send the new quote" --due 2026-03-06
logged call with Ana Ruiz on 2026-03-02
$ python3 pocket_crm.py today --today 2026-03-06
2026-03-05  1 day(s) late  Ben Okafor (ben@tidewater.example, Tidewater Clinic): Book a demo
2026-03-06  today          Ana Ruiz (ana@northgym.example, North Gym): Send the new quote
2 next step(s) due on 2026-03-06
1 person(s) have no next step (see: list --no-next)
$ python3 pocket_crm.py show ana@northgym.example
Ana Ruiz (ana@northgym.example, North Gym)
next: 2026-03-06 Send the new quote
  2026-03-02  call: Asked for 10 seats
```

Other commands: `add`, `company` (set a domain), `companies`, `next` (set or `--clear`), `list`.

`import` takes a header with `name` and any of `email`, `company`, `next_step`, `next_date`. It updates by email, or by name when there is no email. Blank cells keep what is stored. `export FILE` writes people; add `--what touches` for the history. Export requires a new file. Cells that a spreadsheet could run as a formula get a leading quote, which `import` removes.

## What it does not catch

- The same person under two emails, or one name typed two ways.
- Touches you did not log. It reads no mail or calendar.
- Opt-outs. It does not track consent and it sends nothing.
- Touches are export only. `import` loads people, not history.
- It cannot delete or merge people. Use any SQLite tool.
- The file is not encrypted or backed up, and it holds personal data. Keep it out of git.
- Dates are your computer's local day, with no time zones.

## Tests

`python3 -m unittest`
