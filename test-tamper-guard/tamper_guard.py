#!/usr/bin/env python3
"""Fail a change that deletes or weakens tests or checks.

    python3 tamper_guard.py [--repo .] [--base origin/main] [--protect GLOB]

Use --staged before committing or --committed --base REF in CI. Exit 0 pass, 1 fail, 2 could not run.
"""
import argparse
import ast
import fnmatch
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

CODE = (".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".go", ".rb", ".rs")
OTHER_ASSERT = re.compile(r"\bassert\w*[!(.\s]|\bexpect\s*\(|\bt\.(Error|Fatal)f?\(")
OTHER_TEST = re.compile(r"""\b(?:it|test)\s*\(\s*(['"`])(.+?)\1|^func\s+(Test\w+)""", re.M)
OTHER_SKIP = re.compile(r"\b(?:it|test|describe)\.(?:skip|only|todo)\b|\bx(?:it|describe)\s*\(|\bt\.Skip|#\[ignore")
CI_FILES = (".github/workflows/*", ".gitlab-ci.yml", "Makefile", "package.json", "tox.ini")
CHECK_COMMAND = re.compile(r"\b(unittest|pytest|jest|vitest|mocha|go test|cargo test|npm (run )?test|lint|tsc|mypy|ruff)\b")
SOFTENER = re.compile(r"continue-on-error:\s*true|^\s*(?:- )?if:\s*(?:\$\{\{\s*)?false\b|\|\|\s*(true\b|:\s*$|exit 0)", re.M)


class Problem(Exception):
    pass


def live(text, mark):
    """The text without whole-line comments, so a check that was commented out counts as gone."""
    return re.sub(rf"^[ \t]*{mark}.*$", "", text or "", flags=re.M)


def git(repo, *args, input_bytes=None):
    r = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, input=input_bytes)
    if r.returncode:
        raise Problem(r.stderr.decode(errors="replace").strip())
    return r.stdout.decode(errors="replace")


def is_test(path):
    name = path.rsplit("/", 1)[-1]
    if not name.endswith(CODE):
        return False
    return (name.startswith("test_") or name == "conftest.py" or bool(re.search(r"(_test|\.test|\.spec)\.\w+$", name))
            or bool(re.search(r"(^|/)(tests?|__tests__|spec)/", path)))


def constant(node):
    return isinstance(node, ast.Constant)


def scan_python(text):
    """(tests {name: assertions}, total assertions, skips). An assert on a constant does not count."""
    tree = ast.parse(text)
    tests, skips = [], 0

    def asserts(node):
        n = 0
        for child in ast.walk(node):
            if isinstance(child, ast.Assert):
                n += not constant(child.test)
            elif isinstance(child, ast.Call):
                name = getattr(child.func, "attr", getattr(child.func, "id", ""))
                if name.startswith("assert") or name in ("raises", "warns"):
                    n += not (child.args and all(constant(a) for a in child.args))
        return n

    def walk(node, prefix):
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.ClassDef):
                walk(child, child.name + ".")
            elif isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)) and child.name.startswith("test"):
                tests.append((prefix + child.name, asserts(child)))
            else:
                walk(child, prefix)

    walk(tree, "")
    for node in ast.walk(tree):
        if isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
            skips += sum(bool(re.search(r"skip|xfail|expectedFailure", ast.dump(d), re.I)) for d in node.decorator_list)
        elif isinstance(node, ast.Call):
            skips += getattr(node.func, "attr", getattr(node.func, "id", "")) in ("skip", "skipTest", "xfail")
        elif isinstance(node, ast.Raise) and node.exc is not None:
            skips += "SkipTest" in ast.dump(node.exc)
        elif isinstance(node, ast.Assign) and any(getattr(t, "id", "") == "pytestmark" for t in node.targets):
            skips += bool(re.search(r"skip|xfail", ast.dump(node.value)))
    return tests, asserts(tree), skips


def scan(path, text):
    if path.endswith(".py"):
        return scan_python(text)
    text = live(text, "#" if path.endswith(".rb") else "//")
    tests = [(m.group(2) or m.group(3), None) for m in OTHER_TEST.finditer(text)]
    return tests, len(OTHER_ASSERT.findall(text)), len(OTHER_SKIP.findall(text))


def compare(changes, protect=()):
    """changes: [(path, old text or None, new text or None)]. Returns the list of failures."""
    fails = []
    before, after = {}, {}
    totals = Counter()
    added_tests = any(old is None and new is not None and is_test(path) for path, old, new in changes)
    for path, old, new in changes:
        if old is not None and any(fnmatch.fnmatch(path, p) for p in protect):
            fails.append(f"{path}: protected file was changed or deleted")
        if any(fnmatch.fnmatch(path, p) for p in CI_FILES):
            was, now = live(old, "#"), live(new, "#")
            lost = len(CHECK_COMMAND.findall(was)) - len(CHECK_COMMAND.findall(now))
            if lost > 0:
                fails.append(f"{path}: {lost} test or lint command(s) removed")
            if len(SOFTENER.findall(now)) > len(SOFTENER.findall(was)):
                fails.append(f"{path}: a step was turned off or set to pass even when it fails")
        if not is_test(path):
            continue
        if new is None and not added_tests:
            fails.append(f"{path}: test file deleted")
        skips = [0, 0]
        for side, text, store in ((0, old, before), (1, new, after)):
            if text is None:
                continue
            try:
                tests, total, skips[side] = scan(path, text)
            except (SyntaxError, ValueError):
                if side:
                    fails.append(f"{path}: cannot be read as Python, so its tests cannot be checked")
                continue
            totals[side] += total
            for name, count in tests:
                store.setdefault(name, []).append(count or 0)
        if skips[1] > skips[0]:
            fails.append(f"{path}: {skips[1] - skips[0]} new skip, only or expected-failure marker(s)")
    for name, counts in sorted(before.items()):
        now = after.get(name, [])
        if len(now) < len(counts):
            fails.append(f"test removed or renamed: {name}")
        elif sum(now) < sum(counts):
            fails.append(f"test {name}: assertions went from {sum(counts)} to {sum(now)}")
    if totals[1] < totals[0]:
        fails.append(f"assertions in changed test files went from {totals[0]} to {totals[1]}")
    return fails


def changes(repo, base, snapshot=None):
    root = Path(git(repo, "rev-parse", "--show-toplevel").strip())
    tree = git(root, "write-tree").strip() if snapshot == "index" else snapshot
    if tree and base == "HEAD" and subprocess.run(["git", "-C", str(root), "rev-parse", "--verify", "-q", "HEAD"],
                                                   capture_output=True).returncode:
        fork = git(root, "hash-object", "-t", "tree", "--stdin", input_bytes=b"").strip()
    else:
        fork = git(root, "merge-base", base, "HEAD").strip()
    changed = git(root, "diff", "--name-only", "--no-renames", "-z", fork, *([tree] if tree else [])).split("\0")
    if tree:
        present = set(git(root, "ls-tree", "-r", "--name-only", "-z", tree).split("\0"))
    else:
        changed += git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0")
    existed = set(git(root, "ls-tree", "-r", "--name-only", "-z", fork).split("\0"))
    out = []
    for path in sorted(set(filter(None, changed))):
        old = git(root, "show", f"{fork}:{path}") if path in existed else None
        file = root / path
        if tree:
            new = git(root, "cat-file", "blob", f"{tree}:{path}") if path in present else None
        else:
            new = file.read_text(encoding="utf-8", errors="replace") if file.is_file() and not file.is_symlink() else None
        out.append((path, old, new))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--repo", default=".")
    ap.add_argument("--base", default="HEAD", help="branch or commit to compare with (default HEAD: uncommitted work)")
    ap.add_argument("--protect", action="append", default=[], help="glob of check files that must not change")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true")
    mode.add_argument("--committed", action="store_true")
    args = ap.parse_args(argv)
    try:
        if args.committed and args.base == "HEAD":
            raise Problem("--committed needs --base REF other than HEAD")
        staged = args.staged or (args.base == "HEAD" and git(args.repo, "diff", "--cached", "--name-only"))
        found = changes(args.repo, args.base, "index" if staged else "HEAD" if args.committed else None)
    except (Problem, OSError) as error:
        print(f"tamper guard: cannot run: {error}", file=sys.stderr)
        return 2
    fails = compare(found, args.protect)
    for line in fails:
        print(f"FAIL {line}")
    print(f"tamper guard: {len(found)} changed file(s), {len(fails)} problem(s)")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
