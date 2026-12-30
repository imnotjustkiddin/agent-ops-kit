"""Repo size guard: check large files at a selected Git snapshot.

    python3 size_guard.py                    # index when staged, otherwise working tree
    python3 size_guard.py --base HEAD~3      # working tree vs another ref
    python3 size_guard.py --limit-mb 5 --allowlist .size-allowlist

Use --staged for the index, --committed --base REF for the branch tip, or --history --base REF for each commit.
Disk mode includes untracked files except ignored paths. For each file over the limit
(default 2 MB):

- covered by a pattern in .size-allowlist (paths you chose to allow): a warning, exit 0
- not covered: a failure, exit 1

Every new or changed binary is a full new copy in git history, so the report gives the
total MB the change adds, counting every added or modified file at its full size.

.size-allowlist holds one glob per line; # starts a comment. `*` and `?` stay inside one
folder, `**` matches across folders, a trailing `/` means everything under that folder, and
a pattern with no `/` matches the file name in any folder.
"""
import argparse
import os
import re
import subprocess
import sys

MB = 1024 * 1024
EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"


def git(repo, *args, check=True):
    r = subprocess.run(["git", *args], cwd=repo, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r


def has_ref(repo, ref):
    return git(repo, "rev-parse", "--verify", "-q", ref + "^{commit}", check=False).returncode == 0


def resolve_base(repo, base=None):
    """The commit to compare against: --base, else origin/main, else HEAD~1, else the empty tree."""
    if base:
        if not has_ref(repo, base):
            raise RuntimeError(f"base ref not found: {base}")
        cands = [base]
    else:
        cands = [c for c in ("origin/main", "HEAD~1") if has_ref(repo, c)]
    if not cands:
        return EMPTY_TREE
    ref = cands[0]
    if has_ref(repo, "HEAD"):
        mb = git(repo, "merge-base", ref, "HEAD", check=False)
        if mb.returncode == 0 and mb.stdout.strip():
            return mb.stdout.strip()
    return git(repo, "rev-parse", ref).stdout.strip()


def changed_files(repo, base):
    """Paths added or modified between base and the working tree, plus untracked files."""
    out = git(repo, "diff", "--name-only", "--no-renames", "--diff-filter=AM", "-z", base).stdout
    paths = [p for p in out.split("\0") if p]
    untracked = git(repo, "ls-files", "--others", "--exclude-standard", "-z").stdout
    paths += [p for p in untracked.split("\0") if p]
    return sorted(set(paths))


def glob_to_regex(pattern):
    pat = pattern.strip()
    if pat.endswith("/"):
        pat += "**"
    pat = pat.lstrip("/")
    out, i = [], 0
    while i < len(pat):
        c = pat[i]
        if pat.startswith("**/", i):
            out.append("(?:.*/)?")
            i += 3
        elif pat.startswith("**", i):
            out.append(".*")
            i += 2
        elif c == "*":
            out.append("[^/]*")
            i += 1
        elif c == "?":
            out.append("[^/]")
            i += 1
        else:
            out.append(re.escape(c))
            i += 1
    return re.compile("".join(out) + r"\Z")


def parse_allowlist(lines):
    """Read the patterns from allowlist lines, ignoring comments."""
    pats = []
    for line in lines:
        line = line.split("#", 1)[0].strip()
        if line:
            pats.append(line)
    return pats


def load_allowlist(path):
    """Patterns from the allowlist file (missing file = empty list)."""
    if not path or not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as fh:
        return parse_allowlist(fh)


def covered(path, patterns):
    """The first allowlist pattern that matches path, or None."""
    for p in patterns:
        target = path if "/" in p.rstrip("/") or p.endswith("/") else path.rsplit("/", 1)[-1]
        if glob_to_regex(p).match(target):
            return p
    return None


def history_files(repo, base):
    if git(repo, "rev-parse", "--is-shallow-repository").stdout.strip() == "true":
        raise RuntimeError("--history needs a full Git checkout")
    args = ["rev-list", "--reverse", "--topo-order", "HEAD"]
    if base != EMPTY_TREE:
        args.append("^" + base)
    for revision in git(repo, *args).stdout.splitlines():
        # Combined diffs report merge changes that differ from every parent.
        paths = git(repo, "diff-tree", "--root", "-c", "-r", "--no-commit-id",
                    "--name-only", "--no-renames", "--diff-filter=AMT", "-z", revision).stdout
        for rel in filter(None, paths.split("\0")):
            yield revision, rel


def check(repo, base=None, limit_mb=2.0, allowlist=None, snapshot=None, history=False):
    """Return (failures, warnings, total_bytes, base_commit); each finding is (path, bytes, pattern)."""
    repo = os.path.abspath(repo)
    commit = resolve_base(repo, base)
    if snapshot == "index" and not base:
        commit = git(repo, "rev-parse", "HEAD").stdout.strip() if has_ref(repo, "HEAD") else EMPTY_TREE
    tree = git(repo, "write-tree").stdout.strip() if snapshot == "index" else snapshot
    if (tree or history) and not allowlist:
        # A PR cannot grant itself an exception.
        saved = git(repo, "show", commit + ":.size-allowlist", check=False)
        patterns = parse_allowlist(saved.stdout.splitlines()) if not saved.returncode else []
    else:
        patterns = load_allowlist(allowlist or os.path.join(repo, ".size-allowlist"))
    limit = int(limit_mb * MB)
    failures, warnings, total = [], [], 0
    if history:
        files = history_files(repo, commit)
    elif tree:
        paths = git(repo, "diff", "--name-only", "--no-renames", "--diff-filter=AMT", "-z", commit, tree).stdout
        files = ((tree, rel) for rel in filter(None, paths.split("\0")))
    else:
        files = ((None, rel) for rel in changed_files(repo, commit))
    for revision, rel in files:
        if revision:
            size = int(git(repo, "cat-file", "-s", revision + ":" + rel).stdout)
        else:
            full = os.path.join(repo, rel)
            if os.path.islink(full) or not os.path.isfile(full):
                continue
            size = os.path.getsize(full)
        total += size
        if size <= limit:
            continue
        pat = covered(rel, patterns)
        (warnings if pat else failures).append((rel, size, pat))
    return failures, warnings, total, commit


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--base", help="ref to compare against (default origin/main if it exists, else HEAD~1)")
    ap.add_argument("--limit-mb", type=float, default=2.0)
    ap.add_argument("--allowlist", help="allowlist file (default .size-allowlist at the repo root)")
    ap.add_argument("--repo", default=".")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true", help="check the index against HEAD")
    mode.add_argument("--committed", action="store_true", help="check HEAD against the base")
    mode.add_argument("--history", action="store_true", help="check changed files in every branch commit")
    a = ap.parse_args(argv)
    try:
        top = git(a.repo, "rev-parse", "--show-toplevel").stdout.strip()
        staged = a.staged or (not a.committed and not a.history and a.base in (None, "HEAD") and git(top, "diff", "--cached", "--name-only").stdout)
        snapshot = "index" if staged else "HEAD" if a.committed else None
        failures, warnings, total, commit = check(top, a.base, a.limit_mb, a.allowlist, snapshot, history=a.history)
    except RuntimeError as exc:
        print(f"size guard: {exc}")
        return 2
    for rel, size, pat in warnings:
        print(f"WARN {rel}: {size / MB:.1f} MB added (allowed by '{pat}')")
    for rel, size, _ in failures:
        print(f"FAIL {rel}: {size / MB:.1f} MB is over {a.limit_mb:g} MB and not in .size-allowlist "
              "(keep it out of git, for example in object storage)")
    big = sum(s for _, s, _ in warnings + failures)
    print(f"size guard: {total / MB:.1f} MB added or changed since {commit[:10]} "
          f"({big / MB:.1f} MB in files over {a.limit_mb:g} MB; "
          f"{len(warnings)} allowed, {len(failures)} blocked)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
