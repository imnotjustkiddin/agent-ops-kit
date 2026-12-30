#!/usr/bin/env python3
"""Back up named files, then prove the copy can be restored.

    python3 backup_check.py run backup.yaml       # back up, restore into a temp folder, check, then prune
    python3 backup_check.py verify backup.yaml    # restore test of the newest backup only
    python3 backup_check.py restore backup.yaml INTO_EMPTY_FOLDER

Config:
  root: .                 folder the file patterns start in (from the config's folder)
  dest: backups           where archives go (from the config's folder)
  keep: 7                 archives to keep; older ones go only after a new one passes
  max_age_hours: 26       `verify` fails when the newest archive is older (leave out to skip)
  files: ["data/*.db"]    every pattern must match at least one file

The restore test unpacks into a temp folder and checks every file's SHA-256 against the list made at
backup time. SQLite files are copied with SQLite's backup call and checked with PRAGMA integrity_check.
JSON and CSV files must parse. A new archive that fails is renamed to .failed and nothing is pruned.
Exit 0: passed. 1: failed. 2: bad config.
"""
import argparse
import csv
import datetime as dt
import glob
import fcntl
import hashlib
import io
import json
import os
import re
import sqlite3
import sys
import tarfile
import tempfile
import time

import yaml

MANIFEST = "MANIFEST.json"
SQLITE_HEAD = b"SQLite format 3\0"


class Failed(Exception):
    pass


def load(path):
    with open(path, encoding="utf-8") as f:
        c = yaml.safe_load(f)
    if not isinstance(c, dict) or not isinstance(c.get("files"), list) or not c["files"] or not c.get("dest"):
        raise ValueError("the config needs `files` (a list) and `dest`")
    base = os.path.dirname(os.path.abspath(path))
    c["root"] = os.path.realpath(os.path.join(base, c.get("root", ".")))
    c["dest"] = os.path.realpath(os.path.join(base, c["dest"]))
    c["owner"] = hashlib.sha256(os.path.realpath(path).encode()).hexdigest()
    c.setdefault("keep", 7)
    if type(c["keep"]) is not int or c["keep"] < 1:
        raise ValueError("`keep` must be 1 or more")
    for key in ("min_bytes", "min_rows"):
        if type(c.get(key, 1)) is not int or c.get(key, 1) < 0:
            raise ValueError(f"{key} must be a nonnegative integer")
    shrink = c.get("max_shrink_percent", 100)
    if type(shrink) not in (float, int) or not 0 <= shrink <= 100:
        raise ValueError("max_shrink_percent must be between 0 and 100")
    return c


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def is_sqlite(path):
    with open(path, "rb") as f:
        return f.read(len(SQLITE_HEAD)) == SQLITE_HEAD


def names(c):
    out = set()
    for pattern in c["files"]:
        hits = [p for p in glob.glob(os.path.join(glob.escape(c["root"]), pattern), recursive=True)
                if os.path.isfile(p)]
        if not hits:
            raise Failed(f"nothing matches {pattern}")
        for p in hits:
            real = os.path.realpath(p)
            if not real.startswith(c["root"] + os.sep):
                raise Failed(f"{pattern} reaches outside root")
            if not real.startswith(c["dest"] + os.sep):
                out.add(os.path.relpath(p, c["root"]))
    if MANIFEST in out:
        raise Failed(f"{MANIFEST} is a reserved name")
    return sorted(out)


def archives(c):
    """Candidate names, oldest first. Retention also requires ownership and a matching digest."""
    found = glob.glob(os.path.join(glob.escape(c["dest"]), "backup-*.tar.gz"))
    return sorted(p for p in found if re.fullmatch(r"backup-\d{8}-\d{6}-\d{6}\.tar\.gz", os.path.basename(p)))


def backup(c):
    files = names(c)
    os.makedirs(c["dest"], mode=0o700, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    final = os.path.join(c["dest"], f"backup-{stamp}.tar.gz")
    partial = final + ".partial"
    listing = {}
    created = False
    try:
        with tempfile.TemporaryDirectory() as tmp:
            with os.fdopen(os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
                created = True
                with tarfile.open(fileobj=out, mode="w:gz") as tar:
                    for name in files:
                        src = os.path.join(c["root"], name)
                        copy = os.path.join(tmp, "copy")
                        if is_sqlite(src):
                            a, b = sqlite3.connect(src), sqlite3.connect(copy)
                            try:
                                a.backup(b)
                            finally:
                                a.close()
                                b.close()
                        else:  # one private copy, so the checksum and the archive see the same bytes
                            with open(src, "rb") as i, open(copy, "wb") as o:
                                for block in iter(lambda: i.read(1 << 20), b""):
                                    o.write(block)
                        listing[name] = digest(copy)
                        tar.add(copy, arcname=name)
                        os.remove(copy)
                    data = json.dumps(listing, indent=1).encode()
                    info = tarfile.TarInfo(MANIFEST)
                    info.size, info.mtime = len(data), int(time.time())
                    tar.addfile(info, io.BytesIO(data))
        os.link(partial, final)
    finally:
        if created and os.path.exists(partial):
            os.remove(partial)
    return final, files


def unpack(archive, into):
    """Write every member under `into`. Names that try to leave the folder, and links, are refused."""
    with tarfile.open(archive, mode="r:gz") as tar:
        for m in tar:
            target = os.path.normpath(os.path.join(into, m.name))
            if not m.isfile() or not target.startswith(os.path.join(into, "")):
                raise Failed(f"unsafe entry in archive: {m.name}")
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with tar.extractfile(m) as i, open(target, "xb") as o:
                for block in iter(lambda: i.read(1 << 20), b""):
                    o.write(block)


def check_content(path, name, policy):
    if os.path.getsize(path) < policy.get("min_bytes", 1):
        raise Failed(f"{name}: below min_bytes")
    if is_sqlite(path):
        db = sqlite3.connect(path)
        try:
            if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise Failed(f"{name}: database integrity check failed")
        finally:
            db.close()
    elif name.lower().endswith(".json"):
        with open(path, encoding="utf-8-sig") as f:
            json.load(f)
    elif name.lower().endswith(".csv"):
        with open(path, encoding="utf-8-sig", newline="") as f:
            rows = csv.reader(f, strict=True)
            header = next(rows, [])
            count = 0
            for row in rows:
                if not row:
                    continue
                if len(row) != len(header) or any("\0" in v for v in row):
                    raise Failed(f"{name}: malformed row at line {rows.line_num}")
                if any(v.strip() for v in row):
                    count += 1
            if count < policy.get("min_rows", 1):
                raise Failed(f"{name}: below min_rows")


def verify(archive, policy=None):
    """Restore into a temp folder and check it. Returns the number of files."""
    try:
        with tempfile.TemporaryDirectory() as tmp:
            unpack(archive, tmp)
            with open(os.path.join(tmp, MANIFEST), encoding="utf-8") as f:
                listing = json.load(f)
            if not isinstance(listing, dict) or not listing:
                raise Failed("the archive lists no files")
            for name, want in listing.items():
                path = os.path.abspath(os.path.join(tmp, name))
                if os.path.commonpath([tmp, path]) != tmp or os.path.isabs(name):
                    raise Failed("unsafe manifest path")
                if not os.path.isfile(path):
                    raise Failed(f"{name}: missing after restore")
                if digest(path) != want:
                    raise Failed(f"{name}: checksum differs after restore")
                check_content(path, name, policy or {})
            return len(listing)
    except (tarfile.TarError, EOFError, OSError, ValueError, csv.Error, sqlite3.Error) as exc:
        raise Failed(f"cannot restore: {exc}") from exc


def guard_shrinkage(c, newest):
    limit = c.get("max_shrink_percent", 100)
    if limit == 100:
        return
    record = os.path.join(c["dest"], ".retention-" + c["owner"] + ".json")
    if not os.path.exists(record):
        return
    with open(record, encoding="utf-8") as f:
        tracked = json.load(f)
    if not isinstance(tracked, dict) or not tracked:
        raise Failed("invalid retention record")
    previous = max(tracked)
    if previous not in archives(c) or os.path.islink(previous) or digest(previous) != tracked[previous]:
        raise Failed("previous backup missing or changed")

    def sizes(archive):
        with tarfile.open(archive, "r:gz") as tar:
            return {m.name: m.size for m in tar if m.isfile() and m.name != MANIFEST}

    current = sizes(newest)
    for name, size in sizes(previous).items():
        if name not in current or current[name] * 100 < size * (100 - limit):
            raise Failed(f"{name}: missing or shrank by more than {limit}%")


def retain(c, newest):
    """Only prune unchanged archives recorded by this configuration."""
    record = os.path.join(c["dest"], ".retention-" + c["owner"] + ".json")
    files = archives(c)
    if not files or files[-1] != newest:
        raise Failed("unexpected archive order, no pruning performed")
    tracked = {}
    if os.path.exists(record):
        with open(record, encoding="utf-8") as f:
            tracked = json.load(f)
        if not isinstance(tracked, dict):
            raise Failed("invalid retention record")
    owned = [p for p in files if p in tracked and not os.path.islink(p) and digest(p) == tracked[p]]
    owned.append(newest)
    keep = owned[-c["keep"]:]
    with tempfile.NamedTemporaryFile("w", dir=c["dest"], delete=False) as f:
        json.dump({p: digest(p) for p in keep}, f)
    os.replace(f.name, record)
    for old in owned[:-c["keep"]]:
        if old != newest and digest(old) == tracked[old]:
            os.remove(old)
            print(f"pruned {os.path.basename(old)}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("action", choices=("run", "verify", "restore"))
    ap.add_argument("config")
    ap.add_argument("into", nargs="?")
    a = ap.parse_args(argv)
    if (a.action == "restore") != bool(a.into):
        ap.error("`restore` needs a folder, and only `restore` takes one")
    try:
        c = load(a.config)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"backup check: {exc}", file=sys.stderr)
        return 2
    lock = None
    try:
        if a.action == "run":
            os.makedirs(c["dest"], mode=0o700, exist_ok=True)
            lock = open(os.path.join(c["dest"], ".backup.lock"), "a")
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            if archives(c) and os.path.basename(archives(c)[-1]) > dt.datetime.now().strftime("backup-%Y%m%d-%H%M%S-%f.tar.gz"):
                raise Failed("future archive found, no pruning performed")
            newest, _ = backup(c)
        else:
            found = archives(c)
            if not found:
                raise Failed(f"no backup in {c['dest']}")
            newest = found[-1]
        if a.action == "verify" and os.path.getmtime(newest) > time.time() + 60:
            raise Failed("backup has a future modification time")
        if a.action == "verify" and c.get("max_age_hours"):
            age = (time.time() - os.path.getmtime(newest)) / 3600
            if age > c["max_age_hours"]:
                raise Failed(f"newest backup is {age:.0f} hours old, limit {c['max_age_hours']}")
        try:
            # Restore remains available for legacy backups even with stricter new minimums.
            policy = {"min_bytes": 0, "min_rows": 0} if a.action == "restore" else c
            count = verify(newest, policy)
            if a.action == "run":
                guard_shrinkage(c, newest)
        except (Failed, ValueError, OSError, tarfile.TarError, EOFError) as exc:
            if a.action == "run":  # set it aside, so a bad copy never counts toward `keep`
                os.link(newest, newest + ".failed")
                os.unlink(newest)
            raise Failed(str(exc)) from exc
        if a.action == "restore":
            into = os.path.abspath(a.into)
            if os.path.exists(into) and os.listdir(into):
                raise Failed(f"{a.into} is not empty")
            unpack(newest, into)
            os.remove(os.path.join(into, MANIFEST))
            print(f"RESTORED {count} file(s) from {os.path.basename(newest)} into {a.into}")
            return 0
        if a.action == "run":
            retain(c, newest)
        print(f"PASS {os.path.basename(newest)}: {count} file(s) restored and checked")
        return 0
    except (Failed, ValueError, OSError, sqlite3.Error, tarfile.TarError) as exc:
        print(f"FAIL {exc}")
        return 1
    finally:
        if lock:
            lock.close()


if __name__ == "__main__":
    sys.exit(main())
