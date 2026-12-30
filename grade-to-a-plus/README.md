# grade-to-a-plus

A score sheet, two graders and one next fix.

## The problem

Ask an agent to grade its own work and it tends to like it. An average can also hide one part that is bad.

## The choice we made

Write the score sheet before the work is graded. Each row says what bad, baseline and great look like. Two graders who did not build it grade every row and write what they saw. Then a script does the sums.

- The lower of the two grades counts.
- Two or more letters apart means no overall grade until a third read.
- No grade, or a grade with nothing under `seen`, counts as F.
- The overall grade is the weighted average, and never more than one letter above the worst row.
- The next fix is the row where weight times distance from A+ is largest.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install grade-to-a-plus --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages.

## Run it

```console
$ python3 grade.py sample_sheet.json sample_grader_one.json sample_grader_two.json
A  setup
C  errors
A+ example
overall: B (target A+)
next fix: errors. Great looks like: says what failed and what to do
```

The letters are F, D, C, B, A and A+. It exits 0 when the target is met, 1 when it isn't and 2 when a file is wrong. Use `--target A` to change the target and `--third file.json` to settle a split. Copy the sample files to start your own.

## What it does not catch

- It can't tell whether the score sheet asks the right things. A row you left out is never graded.
- It can't tell whether two graders were really separate. It only checks that the names differ from each other and from the builder.
- It doesn't check that what a grader says they saw is true.

## Tests

`python3 -m unittest`
