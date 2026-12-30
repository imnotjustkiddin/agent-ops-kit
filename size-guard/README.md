# size-guard

Fail a change that adds a large file to your git repo.

## The problem

Large files crept into our repo and made it slow. Git keeps a copy of every version, so deleting a file later doesn't make the history smaller.

## The choice we made

Check in CI, before the file lands. Any new or changed file over 2 MB fails unless its path is on an allowlist you keep in the repo. An allowed file still prints a warning, so growth stays in view.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install size-guard --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Use `--staged` for pre-commit and `--committed --base origin/main` with full history in CI. Use `--history --base origin/main` to check each branch commit, including files deleted before the tip. Without a base, staged changes select the index automatically. With no staged changes the local default checks disk. Snapshot size checks trust the base allowlist unless you specify an explicit trusted file.

This makes a throwaway repo and adds a 3 MB file to it:

```console
$ demo=$(mktemp -d) && git init -q "$demo"
$ head -c 3145728 /dev/zero > "$demo"/big.bin
$ python3 size_guard.py --repo "$demo"
FAIL big.bin: 3.0 MB is over 2 MB and not in .size-allowlist (keep it out of git, for example in object storage)
size guard: 3.0 MB added or changed since 4b825dc642 (3.0 MB in files over 2 MB; 0 allowed, 1 blocked)
$ echo "*.bin" > "$demo"/.size-allowlist
$ python3 size_guard.py --repo "$demo"
WARN big.bin: 3.0 MB added (allowed by '*.bin')
size guard: 3.0 MB added or changed since 4b825dc642 (3.0 MB in files over 2 MB; 1 allowed, 0 blocked)
```

It exits 0 on a pass, 1 when a file is blocked and 2 when it can't run. Change the limit with `--limit-mb 5`. See `size-allowlist.example` for the pattern rules.

**In CI.** On a pull request, fetch the full history (`fetch-depth: 0` in GitHub Actions) and compare with `--committed --base origin/main`. On a push to `main`, use `--committed --base HEAD~1`. With no `--base` there, it compares main to itself and finds nothing.

## What broke for us

Media files were the usual cause. Keep them in object storage, not in git.

## Limits

The default modes compare snapshots. Use `--history` with a full checkout to catch files added and later deleted on the branch. The history total counts each added or changed version at its full size.

## Tests

`python3 -m unittest`
