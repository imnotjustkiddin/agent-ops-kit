# mail-domain-check

Read a domain's SPF, DKIM and DMARC records, and the DMARC report files receivers send you.

## The problem

Mail from your domain can fail its checks and you may not hear about it. The reports that would tell you arrive as zipped XML.

## The choice we made

Two commands. `records` reads DNS and marks what is wrong or weak. `report` totals `.xml`, `.gz` and `.zip` report files by sending address. It changes nothing.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install mail-domain-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages. Live lookups also need the `dig` command. Saved records and report files don't.

## Run it

A live check of a reserved example domain:

```console
$ python3 mail_domain_check.py records example.com
OK   SPF: one record, ends in -all, 0 lookup(s)
SKIP DKIM: not checked: pass --selector (it is the s= value in a sent message's header)
WARN DMARC: no rua address, so you get no reports
```

Made-up records and a made-up report, with no network:

```console
$ python3 mail_domain_check.py records shop.example --selector old --records sample_records.json
OK   SPF: one record, ends in ~all, 1 lookup(s)
FAIL DKIM old: key is empty, which means it was withdrawn
WARN DMARC: p=none only watches; failing mail is still delivered
$ python3 mail_domain_check.py report sample_report.xml
FAIL shop.example from 203.0.113.7: 0 passed, 3 failed
OK   shop.example from 192.0.2.10: 40 passed, 0 failed
1 report file(s), 43 message(s), 3 failed DMARC
```

It exits 0 with no FAIL, 1 with a FAIL and 2 when it can't run. `report` also takes a folder.

## What it does not catch

- A good record doesn't mean mail reaches the inbox.
- It can't guess DKIM selectors.
- On a subdomain with no DMARC record it says there is none, even if the main domain's record covers it.
- The key size is estimated from the record's length.
- A failed line in a report may be someone faking your domain, or a forwarder. It may also be a service of yours that isn't set up. It can't tell which.
- Very large reports are refused.

## Tests

`python3 -m unittest`
