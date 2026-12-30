# test-tamper-guard

Fail a change that deletes or weakens tests or checks.

## The problem

When a test fails, an agent can make it pass by skipping it, cutting an assertion or deleting it. The run turns green and nothing was fixed.

## The choice we made

Compare the tests before and after the change, and fail when there is less checking than before:

- a test is removed or renamed
- a test, or the changed test files together, hold fewer assertions
- a skip, only or expected-failure marker is added
- a CI file loses a test or lint command, turns a step off, or lets a step pass when it fails
- a file you named with `--protect` is changed or deleted

Python tests are read as code. Other languages are read as text. A test moved to another file passes. When a removal is right, a person reads the list and merges anyway.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install test-tamper-guard --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

It needs Python 3.10 or newer and no packages. It also needs git.

## Run it

Use `--staged` for pre-commit and `--committed --base origin/main` with full history in CI. Without a base, staged changes select the index automatically. With no staged changes the local default checks disk.

This is a throwaway repo where the sample test was committed, then replaced with the weaker sample:

```console
$ demo=$(mktemp -d) && git init -q "$demo"
$ cp sample_before.py "$demo"/test_cart.py
$ git -C "$demo" add test_cart.py && git -C "$demo" -c user.name=Example -c user.email=test@example.invalid commit -qm "add tests"
$ cp sample_after.py "$demo"/test_cart.py
$ python3 tamper_guard.py --repo "$demo"
FAIL test_cart.py: 2 new skip, only or expected-failure marker(s)
FAIL test removed or renamed: Cart.test_negative_price_is_refused
FAIL test Cart.test_total: assertions went from 2 to 0
FAIL assertions in changed test files went from 3 to 0
tamper guard: 1 changed file(s), 4 problem(s)
```

It exits 0 on a pass, 1 on a fail and 2 when it can't run.

## What it does not catch

- It counts checks. It can't judge them. A changed expected value, or a weaker assertion in place of a strong one, passes.
- It can't see a test made useless from inside, for example by mocking the thing under test.
- It doesn't read the code under test, or test settings such as coverage limits, unless you `--protect` them.
- Outside Python the reading is rougher. A test inside a `/* */` block still counts.
- Run it from a place the change can't edit, or `--protect` the script and its CI step.

## Tests

`python3 -m unittest`
