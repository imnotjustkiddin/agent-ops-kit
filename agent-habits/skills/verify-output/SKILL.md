---
name: verify-output
description: "Check the finished thing the way its reader will see it. Use before saying a task is done, fixed or working, whether it is code, a page, an email, a post, a file or a scheduled job."
---

# Verify what the reader will see

Passing tests show the code runs. They do not show that the person on the other end gets the right thing.

## The rule

Say "done" or "works" only after a check you ran after your last change. Read all of its output first.

## Steps

1. Name the reader and what reaches them: a page, an email, a message, a file, a terminal screen.
2. Get that thing itself, as close to the reader's view as you safely can.
3. Look for what a reader would notice: missing or cut text, unfilled fields, broken links, wrong numbers,
   stale dates, layout on a small screen.
4. Report the command you ran, what it showed, and anything you could not check.

| What changed | A check that shows the reader's view |
|---|---|
| Web page | Load the live or local page and read the changed part, at phone width too |
| Email or message | Render it with a real-shaped test record, or send it to a test address you own |
| File or report | Open the file the job wrote and read it, not the log that says it wrote it |
| Command line tool | Run it on a sample and read the output and exit code |
| API or data change | Read the record back through the same route a consumer uses |

## Limits

Checking must not send, post or publish to real people. Use a preview, a draft or a test address. If the only
true check would reach someone, stop and ask. If a check fails or cannot run, say so plainly.

The idea of no success claim without fresh proof also appears in `verification-before-completion` from
[obra/superpowers](https://github.com/obra/superpowers) (MIT). This skill is written separately.
