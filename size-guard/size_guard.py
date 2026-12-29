"""Repo size guard: stop new large files landing in git history.

    python3 size_guard.py                    # working tree vs origin/main (else HEAD~1)
    python3 size_guard.py --base HEAD~3      # working tree vs another ref
    python3 size_guard.py --limit-mb 5 --allowlist .size-allowlist

Looks at every file added or modified since the base (committed, staged, unstaged and
untracked-but-not-ignored, measured from the merge base of the base and HEAD, so changes
that landed on main after this branch started do not count). For each file over the limit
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


def check(repo, base=None, limit_mb=2.0, allowlist=None):
    """Return (failures, warnings, total_bytes, base_commit); each finding is (path, bytes, pattern)."""
    repo = os.path.abspath(repo)
    commit = resolve_base(repo, base)
    patterns = load_allowlist(allowlist if allowlist else os.path.join(repo, ".size-allowlist"))
    limit = int(limit_mb * MB)
    failures, warnings, total = [], [], 0
    for rel in changed_files(repo, commit):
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
    a = ap.parse_args(argv)
    try:
        top = git(a.repo, "rev-parse", "--show-toplevel").stdout.strip()
        failures, warnings, total, commit = check(top, a.base, a.limit_mb, a.allowlist)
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
