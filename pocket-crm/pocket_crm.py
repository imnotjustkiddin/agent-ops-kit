#!/usr/bin/env python3
"""A one-file local CRM: people, companies, every touch, and the next step with its date.

    python3 pocket_crm.py add "Ana Ruiz" --email ana@northgym.example --company "North Gym"
    python3 pocket_crm.py touch ana@northgym.example --channel call --note "Asked for a quote" \\
        --next "Send the quote" --due 2026-03-04
    python3 pocket_crm.py today

WHO is an email, or a full name when only one person has it (case does not matter).
The data is one SQLite file: --db PATH, else $POCKET_CRM_DB, else crm.db in this folder.
Exit 0: done. 2: bad input, and nothing was changed.
"""
import argparse
import hashlib
import csv
import datetime as dt
import os
import re
import sqlite3
import sys

SCHEMA = """
CREATE TABLE IF NOT EXISTS companies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL,
  email TEXT UNIQUE, company_id INTEGER REFERENCES companies(id),
  next_step TEXT NOT NULL DEFAULT '', next_date TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS touches (id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id),
  day TEXT NOT NULL, channel TEXT NOT NULL, note TEXT NOT NULL);
"""
PEOPLE = ["name", "email", "company", "next_step", "next_date"]
TOUCHES = ["day", "name", "email", "channel", "note"]
SELECT = "SELECT p.*, coalesce(c.name, '') AS company FROM people p LEFT JOIN companies c ON c.id = p.company_id "
FORMULA = ("=", "+", "-", "@")


def day(text):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        raise ValueError(f"not a date (use YYYY-MM-DD): {text!r}")
    dt.date.fromisoformat(text)
    return text


def clean(text):
    """One line with no control characters, so stored text cannot drive your terminal."""
    return " ".join(re.sub(r"[\x00-\x1f\x7f-\x9f]", " ", text or "").split())


def connect(path):
    if path != ":memory:" and not os.path.lexists(path):
        os.close(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def company_id(db, name, domain=""):
    name, domain = clean(name), clean(domain).lower()
    if not name:
        return None
    db.execute("INSERT OR IGNORE INTO companies (name, key) VALUES (?, ?)", (name, name.casefold()))
    if domain:
        db.execute("UPDATE companies SET domain = ? WHERE key = ?", (domain, name.casefold()))
    return db.execute("SELECT id FROM companies WHERE key = ?", (name.casefold(),)).fetchone()["id"]


def by_email(db, email):
    return db.execute(SELECT + "WHERE p.email = ?", (email,)).fetchone()


def by_name(db, name):
    rows = db.execute(SELECT + "WHERE p.key = ?", (name.casefold(),)).fetchall()
    if len(rows) > 1:
        raise ValueError(f"{len(rows)} people are named {name!r}; use an email")
    return rows[0] if rows else None


def find(db, who):
    who = clean(who)
    row = by_email(db, who.lower()) if "@" in who else by_name(db, who)
    if not row:
        raise ValueError(f"no one found for {who!r}")
    return row


def insert(db, name, email):
    if not name:
        raise ValueError("a name is needed")
    if email and not re.fullmatch(r"[^@\s]+@[^@\s]+", email):
        raise ValueError(f"not an email: {email!r}")
    cur = db.execute("INSERT INTO people (name, key, email) VALUES (?, ?, ?)", (name, name.casefold(), email or None))
    return cur.lastrowid


def set_next(db, person_id, step, due):
    step = clean(step)
    if bool(step) != bool(due):
        raise ValueError("a next step needs both the step and its date")
    db.execute("UPDATE people SET next_step = ?, next_date = ? WHERE id = ?",
               (step, day(due) if due else "", person_id))


def import_csv(db, path):
    """Add or update people. Blank cells keep what is stored. One bad row and nothing is imported."""
    added = updated = 0
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        if "name" not in fields or set(fields) - set(PEOPLE):
            raise ValueError(f"the header needs `name` and may only use: {', '.join(PEOPLE)}")
        for row in reader:
            try:
                cells = {k: clean(row.get(k)) for k in PEOPLE}
                for k, v in cells.items():  # take off the guard that export adds
                    if v.startswith("'") and v[1:].startswith(FORMULA):
                        cells[k] = v[1:]
                email = cells["email"].lower()
                old = by_email(db, email) if email else by_name(db, cells["name"])
                if old:
                    person_id, updated = old["id"], updated + 1
                    if cells["name"]:
                        db.execute("UPDATE people SET name = ?, key = ? WHERE id = ?",
                                   (cells["name"], cells["name"].casefold(), person_id))
                else:
                    person_id, added = insert(db, cells["name"], email), added + 1
                if cells["company"]:
                    db.execute("UPDATE people SET company_id = ? WHERE id = ?",
                               (company_id(db, cells["company"]), person_id))
                if cells["next_step"] or cells["next_date"]:
                    set_next(db, person_id, cells["next_step"], cells["next_date"])
            except ValueError as e:
                raise ValueError(f"line {reader.line_num}: {e}; nothing imported") from None
    return added, updated


def export_csv(db, path, what):
    if what == "people":
        columns, rows = PEOPLE, db.execute(SELECT + "ORDER BY p.key, p.id").fetchall()
    else:
        columns = TOUCHES
        rows = db.execute("SELECT t.day, p.name, p.email, t.channel, t.note FROM touches t "
                          "JOIN people p ON p.id = t.person_id ORDER BY t.day, t.id").fetchall()
    with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w", newline="", encoding="utf-8") as f:
        out = csv.writer(f)
        out.writerow(columns)
        for row in rows:
            values = [row[c] or "" for c in columns]
            # a leading quote stops a spreadsheet from running a cell as a formula
            out.writerow(["'" + v if v.startswith(FORMULA) else v for v in values])
    return len(rows)


def label(row):
    extra = ", ".join(x for x in (row["email"], row["company"]) if x)
    return f"{row['name']} ({extra})" if extra else row["name"]


def today_list(db, today):
    rows = db.execute(SELECT + "WHERE p.next_date != '' AND p.next_date <= ? ORDER BY p.next_date, p.key",
                      (today,)).fetchall()
    lines = []
    for row in rows:
        late = (dt.date.fromisoformat(today) - dt.date.fromisoformat(row["next_date"])).days
        when = f"{late} day(s) late" if late else "today"
        lines.append(f"{row['next_date']}  {when:<14} {label(row)}: {row['next_step']}")
    lines.append(f"{len(rows)} next step(s) due on {today}")
    idle = db.execute("SELECT count(*) FROM people WHERE next_date = ''").fetchone()[0]
    if idle:
        lines.append(f"{idle} person(s) have no next step (see: list --no-next)")
    return lines


def run(db, a):
    today = day(a.today) if getattr(a, "today", None) else dt.date.today().isoformat()
    if a.command == "add":
        email = clean(a.email).lower()
        if email and by_email(db, email):
            raise ValueError(f"{email} is already stored")
        if not email and by_name(db, clean(a.name)):
            raise ValueError(f"{a.name!r} is already stored; give an email if this is someone else")
        person_id = insert(db, clean(a.name), email)
        db.execute("UPDATE people SET company_id = ? WHERE id = ?", (company_id(db, a.company), person_id))
        print(f"added {clean(a.name)}")
    elif a.command == "company":
        if company_id(db, a.name, a.domain) is None:
            raise ValueError("a company name is needed")
        print(f"saved {clean(a.name)}")
    elif a.command == "companies":
        for row in db.execute("SELECT c.name, c.domain, count(p.id) AS n FROM companies c "
                              "LEFT JOIN people p ON p.company_id = c.id GROUP BY c.id ORDER BY c.key"):
            print(f"{row['name']}  {row['domain'] or '-'}  {row['n']} person(s)")
    elif a.command == "touch":
        person = find(db, a.who)
        when = day(a.on) if a.on else today
        db.execute("INSERT INTO touches (person_id, day, channel, note) VALUES (?, ?, ?, ?)",
                   (person["id"], when, clean(a.channel), clean(a.note)))
        if a.next or a.due:
            set_next(db, person["id"], a.next, a.due)
        print(f"logged {clean(a.channel)} with {person['name']} on {when}")
        if not (a.next or a.due) and person["next_date"]:
            print(f"next step unchanged: {person['next_date']} {person['next_step']}")
    elif a.command == "next":
        person = find(db, a.who)
        if a.clear == bool(a.step or a.due):
            raise ValueError("give a step and --due, or --clear")
        set_next(db, person["id"], a.step, a.due)
        print(f"{person['name']}: " + ("next step cleared" if a.clear else f"{a.due} {clean(a.step)}"))
    elif a.command == "today":
        print("\n".join(today_list(db, today)))
    elif a.command == "list":
        where = "WHERE p.next_date = '' " if a.no_next else ""
        for row in db.execute(SELECT + where + "ORDER BY p.key, p.id"):
            print(label(row))
    elif a.command == "show":
        person = find(db, a.who)
        print(label(person))
        print(f"next: {person['next_date']} {person['next_step']}".rstrip() if person["next_date"] else "next: none")
        for t in db.execute("SELECT * FROM touches WHERE person_id = ? ORDER BY day DESC, id DESC", (person["id"],)):
            print(f"  {t['day']}  {t['channel']}: {t['note']}")
    elif a.command == "import":
        added, updated = import_csv(db, a.file)
        print(f"{added} added, {updated} updated")
    elif a.command == "export":
        if os.path.exists(a.file) and os.path.samefile(a.file, a.db):  # also true through a link or other letter case
            raise ValueError("the export file is the database")
        print(f"{export_csv(db, a.file, a.what)} row(s) written to {a.file}")


def default_db():
    if os.environ.get("POCKET_CRM_DB"):
        return os.environ["POCKET_CRM_DB"]
    if os.path.isfile("crm.db"):
        return "crm.db"
    base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    key = hashlib.sha256(os.getcwd().encode()).hexdigest()[:20]
    return os.path.join(base, "agent-ops-kit", "pocket-crm", key, "crm.db")


def parser():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--db", default=default_db())
    sub = ap.add_subparsers(dest="command", required=True)
    p = sub.add_parser("add", help="add a person")
    p.add_argument("name")
    p.add_argument("--email", default="")
    p.add_argument("--company", default="")
    p = sub.add_parser("company", help="add a company or set its domain")
    p.add_argument("name")
    p.add_argument("--domain", default="")
    sub.add_parser("companies", help="list companies")
    p = sub.add_parser("touch", help="log a touch")
    p.add_argument("who")
    p.add_argument("--note", required=True)
    p.add_argument("--channel", default="email")
    p.add_argument("--on", help="day of the touch (default today)")
    p.add_argument("--next", help="next step")
    p.add_argument("--due", help="date of the next step")
    p.add_argument("--today")
    p = sub.add_parser("next", help="set or clear the next step")
    p.add_argument("who")
    p.add_argument("step", nargs="?", default="")
    p.add_argument("--due", default="")
    p.add_argument("--clear", action="store_true")
    p = sub.add_parser("today", help="next steps due today or late")
    p.add_argument("--today", help="pretend it is this day")
    p = sub.add_parser("list", help="list people")
    p.add_argument("--no-next", action="store_true")
    p = sub.add_parser("show", help="one person and every touch")
    p.add_argument("who")
    p = sub.add_parser("import", help="add or update people from a CSV")
    p.add_argument("file")
    p = sub.add_parser("export", help="write people or touches to a CSV")
    p.add_argument("file")
    p.add_argument("--what", choices=["people", "touches"], default="people")
    return ap


def main(argv=None):
    a = parser().parse_args(argv)
    try:
        if a.command not in ("add", "company", "import") and not os.path.isfile(a.db):
            raise ValueError(f"no database at {a.db}; check --db, or start one with add or import")
        if a.db == default_db() and not os.environ.get("POCKET_CRM_DB") and os.path.isabs(a.db):
            os.makedirs(os.path.dirname(a.db), mode=0o700, exist_ok=True)
        db = connect(a.db)
        try:
            with db:  # commit on success, roll back on any error
                run(db, a)
        finally:
            db.close()
    except (ValueError, OSError, sqlite3.Error, csv.Error) as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
