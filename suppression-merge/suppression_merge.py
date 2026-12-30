"""Merge opt-out exports from several tools into one list.

    python3 suppression_merge.py export1.csv export2.csv ... --out optout.csv

Every row in every file is treated as an opt-out. Exit 0 when all rows were read, 1 when some row could not be
read (output stays unchanged unless --allow-partial is used), 2 when a file could not be used (nothing is written).
"""
import argparse
import csv
import tempfile
import os
import re
import sys

EMAIL = re.compile(r"[^@\s,;<>\"]+@[^@\s,;<>\"]+\.[^@\s,;<>\"]+")
DOMAIN = re.compile(r"@?([\w-]+(?:\.[\w-]+)+)")
COLUMNS = ("email", "email address", "email_address", "value")


def parse(cell):
    """('email', address), ('domain', name) or None."""
    v = cell.strip().lower()
    angled = re.fullmatch(r"[^<>]*<([^<>]+)>", v)  # Name <a@b.c>
    if angled:
        v = angled.group(1).strip()
    v = v.removeprefix("mailto:").rstrip(".")
    if EMAIL.fullmatch(v):
        return "email", v
    m = DOMAIN.fullmatch(v)
    return ("domain", m.group(1)) if m else None


def read(path, column=None):
    """[(line number, cell)] from the address column. A file with no header must be named with --column none."""
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    if column == "none":
        return [(n, r[0]) for n, r in enumerate(rows, 1) if any(c.strip() for c in r)]
    head = [h.strip().lower() for h in rows[0]] if rows else []
    wanted = (column.lower(),) if column else COLUMNS
    index = next((head.index(c) for c in wanted if c in head), None)
    if index is None:
        raise ValueError(f"{path}: no column named {' or '.join(wanted)}")
    return [(n, r[index] if index < len(r) else "") for n, r in enumerate(rows[1:], 2) if any(c.strip() for c in r)]


def merge(files, column=None):
    """{(type, value): {source file names}} and the rows that could not be read."""
    found, bad = {}, []
    for path in files:
        for n, cell in read(path, column):
            key = parse(cell)
            if key:
                found.setdefault(key, set()).add(os.path.basename(path))
            else:
                bad.append(f"{path} line {n}: {cell!r}")
    return found, bad


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--replace", action="store_true", help="replace output after complete validation")
    ap.add_argument("--allow-partial", action="store_true", help="write valid rows to a NEW file only")
    ap.add_argument("--out", required=True)
    ap.add_argument("--column", help="header of the address column, or 'none' for a plain list")
    a = ap.parse_args(argv)
    try:
        found, bad = merge(a.files, a.column)
        for line in bad:
            print("NOT READ " + line)
        if bad and not a.allow_partial:
            print(f"{len(bad)} unread row(s), output unchanged")
            return 1
        if any(os.path.realpath(path) == os.path.realpath(a.out) for path in a.files):
            raise ValueError("output cannot be an input")
        if os.path.lexists(a.out) and not a.replace:
            raise ValueError("choose a new file or use --replace for complete results")
        if not found:
            raise ValueError("no valid opt-outs, output unchanged")
        tmp = tempfile.NamedTemporaryFile("w", newline="", encoding="utf-8", delete=False,
                                          dir=os.path.dirname(os.path.abspath(a.out)))
        with tmp as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["value", "type", "sources"])
            for (kind, value), sources in sorted(found.items()):
                w.writerow([value, kind, ";".join(sorted(sources))])
            f.flush()
            os.fsync(f.fileno())
        if bad or not a.replace:
            os.link(tmp.name, a.out)
        else:
            os.replace(tmp.name, a.out)
    except (ValueError, OSError, csv.Error) as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 2
    finally:
        if "tmp" in locals() and os.path.exists(tmp.name):
            os.unlink(tmp.name)
    print(f"{len(found)} opt-outs written to {a.out}" + (f", {len(bad)} row(s) not read" if bad else ""))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
