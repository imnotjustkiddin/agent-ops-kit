"""Check every lead for duplicates and opt-outs before it is imported. CSV in, CSV out.

    python3 lead_intake.py leads.csv --optout optout.csv [--existing crm.csv ...] [--out result]

Writes result/accepted.csv and result/rejected.csv (with a reason column). Exit 0 when it ran, 2 on bad input.
"""
import argparse
import csv
import os
import re
import sys

EMAIL = re.compile(r"[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+")
ROLE = {"admin", "billing", "contact", "help", "hello", "info", "jobs", "noreply", "no-reply", "office", "sales",
        "support", "team"}


class BadInput(Exception):
    pass


def read(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f, strict=True)
        fields = [h.strip().lower() for h in next(reader, [])]
        if len(set(fields)) != len(fields) or any(not h or "\0" in h for h in fields):
            raise BadInput(f"{path}: invalid or duplicate column names")
        rows = []
        for row in reader:
            if not row:
                continue
            if len(row) != len(fields) or any("\0" in v for v in row):
                raise BadInput(f"{path} line {reader.line_num}: malformed row")
            rows.append(dict(zip(fields, (v.strip() for v in row))))
    return fields, rows


def email_of(row):
    return row.get("email", "").lower()


def person_of(row):
    """(name, company) with case and punctuation removed, or None unless both are there."""
    name = row.get("name") or f"{row.get('first_name', '')} {row.get('last_name', '')}"
    key = tuple(re.sub(r"[^\w]+", "", v.lower()) for v in (name, row.get("company", "")))
    return key if all(key) else None


def load_optouts(path):
    """Addresses and whole domains. A row we cannot read stops the run: it could be somebody's opt-out."""
    fields, rows = read(path)
    column = next((c for c in ("email", "value") if c in fields), None)
    if not column or {"email", "value"}.issubset(fields):
        raise BadInput(f"{path}: needs an 'email' or 'value' column")
    emails, domains = set(), set()
    for n, row in enumerate(rows, 2):
        v = row.get(column, "").lower()
        if EMAIL.fullmatch(v):
            emails.add(v)
        elif re.fullmatch(r"@?[\w-]+(\.[\w-]+)+", v):
            domains.add(v.lstrip("@"))
        elif any(row.values()):
            raise BadInput(f"{path} line {n}: not an address or a domain: {v!r}")
    return emails, domains


def check(leads, optouts, existing):
    """Return (accepted, rejected). The first failed check is the reason."""
    emails, domains = optouts
    known_emails = {email_of(r) for r in existing} - {""}
    known_people = {person_of(r) for r in existing} - {None}
    seen_emails, seen_people, accepted, rejected = set(), set(), [], []
    for row in leads:
        email, person = email_of(row), person_of(row)
        local, _, domain = email.partition("@")
        parts = domain.split(".")
        if not EMAIL.fullmatch(email):
            reason = "no usable email"
        elif email in emails or any(".".join(parts[i:]) in domains for i in range(len(parts) - 1)):
            reason = "opted out"
        elif local in ROLE:
            reason = "shared mailbox, not a person"
        elif email in known_emails:
            reason = "already known: same email"
        elif person in known_people:
            reason = "already known: same name and company"
        elif email in seen_emails or person in seen_people:
            reason = "duplicate in this list"
        else:
            reason = ""
        if reason:
            rejected.append({**row, "reason": reason})
        else:
            accepted.append(row)
            seen_emails.add(email)
            if person:
                seen_people.add(person)
    return accepted, rejected


def write(path, fields, rows, raw=False):
    def cell(value):
        return "'" + value if not raw and value.lstrip().startswith(("=", "+", "-", "@")) else value
    with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([cell(k) for k in fields])
        for row in rows:
            w.writerow([cell(row.get(k, "")) for k in fields])


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("leads")
    ap.add_argument("--optout", required=True)
    ap.add_argument("--existing", action="append", default=[])
    ap.add_argument("--raw", action="store_true", help="preserve formulas for machine import only")
    ap.add_argument("--out", default="result")
    a = ap.parse_args(argv)
    try:
        fields, leads = read(a.leads)
        if "email" not in fields:
            raise BadInput(f"{a.leads}: needs an 'email' column")
        existing = []
        for path in a.existing:
            have, rows = read(path)
            if "email" not in have:
                raise BadInput(f"{path}: needs an 'email' column")
            existing += rows
        accepted, rejected = check(leads, load_optouts(a.optout), existing)
        os.makedirs(a.out, mode=0o700, exist_ok=True)
        if any(os.path.lexists(os.path.join(a.out, name)) for name in ("accepted.csv", "rejected.csv")):
            raise BadInput("results already exist, choose a fresh --out folder")
        write(os.path.join(a.out, "accepted.csv"), fields, accepted, a.raw)
        write(os.path.join(a.out, "rejected.csv"), fields + ["reason"], rejected, a.raw)
    except (BadInput, OSError, UnicodeError, csv.Error) as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 2
    for r in rejected:
        print(f"reject {r.get('email') or '(blank)'}: {r['reason']}")
    print(f"{len(accepted)} accepted, {len(rejected)} rejected. Files are in {a.out}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
