#!/usr/bin/env python3
"""Read a domain's SPF, DKIM and DMARC records, and DMARC report files.

    python3 mail_domain_check.py records example.com --selector mail [--records file.json]
    python3 mail_domain_check.py report FILE_OR_FOLDER ...

Live lookups use the `dig` command. Exit 0 no FAIL, 1 at least one FAIL, 2 could not run.
"""
import argparse
import base64
import gzip
import io
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

MAX_XML = 20_000_000


class Problem(Exception):
    pass


def dig(name):
    """TXT records for a name. Raises Problem if the lookup itself fails, so it is never read as 'no record'."""
    try:
        r = subprocess.run(["dig", "+time=5", "+tries=2", "TXT", name], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise Problem(f"dig failed: {error}")
    status = re.search(r"status: (\w+)", r.stdout)
    if r.returncode or not status or status.group(1) not in ("NOERROR", "NXDOMAIN"):
        raise Problem(f"DNS lookup for {name} failed ({status.group(1) if status else 'no answer'})")
    records = []
    for line in r.stdout.splitlines():
        parts = line.split(None, 4)
        if not line.startswith(";") and len(parts) == 5 and parts[3] == "TXT":
            records.append("".join(re.findall(r'"((?:[^"\\]|\\.)*)"', parts[4])).replace("\\;", ";"))
    return records


def tags(record):
    return dict((k.strip().lower(), v.strip()) for k, _, v in (p.partition("=") for p in record.split(";")) if k.strip())


def spf_of(records):
    return [r for r in records if r.lower() == "v=spf1" or r.lower().startswith("v=spf1 ")]


def spf_lookups(record, txt, seen):
    """DNS lookups an SPF record causes, following include and redirect."""
    count = 0
    for term in record.lower().split()[1:]:
        m = re.match(r"[+?~-]?(include|redirect|exists|ptr|mx|a)(?=$|[:=/])[:=]?([^/]*)", term)
        if not m:
            continue
        count += 1
        kind, target = m.groups()
        if kind in ("include", "redirect") and target and "%" not in target and target not in seen and count <= 10:
            for inner in spf_of(txt(target))[:1]:
                count += spf_lookups(inner, txt, seen | {target})
    return count


def check_spf(domain, txt):
    found = spf_of(txt(domain))
    if len(found) != 1:
        return [("FAIL", "SPF", "no record" if not found else f"{len(found)} records; there must be one")]
    terms = found[0].lower().split()[1:]
    end = next((t for t in terms if t.lstrip("+?~-") == "all"), None)
    out = []
    if end in ("all", "+all"):
        out.append(("FAIL", "SPF", "ends in +all, so any server may send as you"))
    elif end == "?all":
        out.append(("WARN", "SPF", "ends in ?all, which asks receivers to do nothing"))
    elif end is None and not any(t.startswith("redirect=") for t in terms):
        out.append(("WARN", "SPF", "no all term and no redirect"))
    lookups = spf_lookups(found[0], txt, {domain.lower()})
    if lookups > 10:
        out.append(("FAIL", "SPF", f"{lookups} DNS lookups; the limit is 10"))
    if any(re.match(r"[+?~-]?ptr\b", t) for t in terms):
        out.append(("WARN", "SPF", "uses ptr, which the standard says not to"))
    return out or [("OK", "SPF", f"one record, ends in {end or 'a redirect'}, {lookups} lookup(s)")]


def check_dmarc(domain, txt):
    found = [r for r in txt(f"_dmarc.{domain}") if r.replace(" ", "").lower().startswith("v=dmarc1")]
    if len(found) != 1:
        return [("FAIL", "DMARC", "no record" if not found else f"{len(found)} records; there must be one")]
    t = tags(found[0])
    policy = t.get("p", "").lower()
    if policy not in ("none", "quarantine", "reject"):
        return [("FAIL", "DMARC", "p= is missing or not none, quarantine or reject")]
    out = []
    if policy == "none":
        out.append(("WARN", "DMARC", "p=none only watches; failing mail is still delivered"))
    if t.get("pct", "100") != "100":
        out.append(("WARN", "DMARC", f"pct={t['pct']}, so the policy covers only part of your mail"))
    if not t.get("rua"):
        out.append(("WARN", "DMARC", "no rua address, so you get no reports"))
    return out or [("OK", "DMARC", f"p={policy}, reports on")]


def check_dkim(domain, selector, txt):
    label = f"DKIM {selector}"
    found = [r for r in txt(f"{selector}._domainkey.{domain}") if "p" in tags(r)]
    if len(found) != 1:
        return [("FAIL", label, "no record" if not found else f"{len(found)} records; there must be one")]
    t = tags(found[0])
    key = re.sub(r"\s", "", t["p"])
    if not key:
        return [("FAIL", label, "key is empty, which means it was withdrawn")]
    try:
        size = len(base64.b64decode(key, validate=True))
    except ValueError:
        return [("FAIL", label, "key is not valid base64")]
    if t.get("k", "rsa").lower() == "rsa" and size < 270:
        return [("WARN", label, "RSA key looks shorter than 2048 bits")]
    return [("OK", label, "key published")]


def check_records(domain, selectors, txt):
    out = check_spf(domain, txt)
    for selector in selectors:
        out += check_dkim(domain, selector, txt)
    if not selectors:
        out.append(("SKIP", "DKIM", "not checked: pass --selector (it is the s= value in a sent message's header)"))
    return out + check_dmarc(domain, txt)


def report_xml(path):
    data = path.read_bytes()
    name = path.name.lower()
    if name.endswith(".gz"):
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as f:
            blobs = [f.read(MAX_XML + 1)]
    elif name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            blobs = [z.open(n).read(MAX_XML + 1) for n in z.namelist() if n.lower().endswith(".xml")]
    else:
        blobs = [data]
    for blob in blobs:
        # Reports come from strangers: no document type (entity tricks), no UTF-16 that would hide one, no huge files.
        if len(blob) > MAX_XML or b"\0" in blob or b"<!DOCTYPE" in blob or b"<!ENTITY" in blob:
            raise Problem("too large, has a DOCTYPE or is not UTF-8")
        yield ET.fromstring(blob)


def read_reports(paths):
    """({(header from, source ip): [passed, failed]}, files read, [files that could not be read])."""
    files = []
    for p in map(Path, paths):
        files += sorted(f for f in p.rglob("*") if f.name.lower().endswith((".xml", ".gz", ".zip"))) if p.is_dir() else [p]
    totals, read, bad = defaultdict(lambda: [0, 0]), 0, []
    for file in files:
        try:
            rows = []
            for root in report_xml(file):
                if root.tag != "feedback":
                    raise Problem("not a DMARC aggregate report")
                for rec in root.iter("record"):
                    policy = "row/policy_evaluated/"
                    passed = "pass" in (rec.findtext(policy + "dkim"), rec.findtext(policy + "spf"))
                    rows.append(((rec.findtext("identifiers/header_from", "?"), rec.findtext("row/source_ip", "?")),
                                 passed, int(rec.findtext("row/count", "0"))))
        except Exception as error:  # one broken attachment must not stop the rest
            bad.append(f"{file.name}: {error}")
            continue
        read += 1
        for key, passed, count in rows:
            totals[key][0 if passed else 1] += count
    return totals, read, bad


def clean(text):
    return re.sub(r"[^\w.:@-]", "?", text)[:100]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="command", required=True)
    rec = sub.add_parser("records", help="check a domain's DNS records")
    rec.add_argument("domain")
    rec.add_argument("--selector", action="append", default=[])
    rec.add_argument("--records", help='JSON {"name": ["txt record"]} to read instead of DNS')
    rep = sub.add_parser("report", help="total DMARC report files (.xml, .gz, .zip)")
    rep.add_argument("paths", nargs="+")
    args = ap.parse_args(argv)

    if args.command == "report":
        totals, read, bad = read_reports(args.paths)
        for line in bad:
            print(f"could not read {line}", file=sys.stderr)
        if not read:
            print("mail-domain-check: no report could be read", file=sys.stderr)
            return 2
        for (domain, ip), (ok, fail) in sorted(totals.items(), key=lambda kv: (-kv[1][1], -kv[1][0], kv[0])):
            print(f"{'FAIL' if fail else 'OK':<5}{clean(domain)} from {clean(ip)}: {ok} passed, {fail} failed")
        failed = sum(v[1] for v in totals.values())
        print(f"{read} report file(s), {sum(map(sum, totals.values()))} message(s), {failed} failed DMARC")
        return 1 if failed else (2 if bad else 0)

    try:
        if args.records:
            saved = {k.lower().rstrip("."): v for k, v in json.loads(Path(args.records).read_text()).items()}
            txt = lambda name: saved.get(name.lower().rstrip("."), [])  # noqa: E731
        else:
            txt = dig
        domain = args.domain.strip().rstrip(".")
        if not all(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", x) for x in [domain, *args.selector]):
            raise Problem("that does not look like a domain or selector")
        results = check_records(domain, args.selector, txt)
    except (Problem, OSError, ValueError, AttributeError) as error:
        print(f"mail-domain-check: {error}", file=sys.stderr)
        return 2
    for status, what, note in results:
        print(f"{status:<5}{what}: {note}")
    return 1 if any(r[0] == "FAIL" for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
