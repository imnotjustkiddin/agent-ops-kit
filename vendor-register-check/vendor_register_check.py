#!/usr/bin/env python3
"""Flag a connected tool that has no row in your vendor register.

    python3 vendor_register_check.py vendors.yaml

Config (paths and globs start at the config file's folder):
  register: vendors.csv            needs a `tool` column; `aliases` (split with ;) is optional
  required: [owner, sign_in]       columns that may not be blank
  ignore: [localhost]              names that are not vendors
  sources:                         where to find what is connected; each pattern must match a file
    mcp: [".mcp.json"]             the server names under mcpServers
    env: [".env.example"]          variable names such as ACME_API_KEY (values are never read out)
    actions: [".github/workflows/*.yml"]   names used as secrets.NAME
    lists: ["tools.txt"]           one tool per line, for what no file shows

Exit 0: every tool has a row and no required column is blank. 1: a gap. 2: the check could not run.
"""
import argparse
import csv
import glob
import json
import os
import re
import sys

import yaml

SECRET_NAME = re.compile(
    r"^([A-Z0-9_]+?)_(?:API_KEY|API_TOKEN|API_SECRET|ACCESS_KEY(?:_ID)?|ACCESS_TOKEN|AUTH_TOKEN|SECRET_KEY|"
    r"CLIENT_ID|CLIENT_SECRET|WEBHOOK_URL|SECRET|TOKEN|KEY|DSN)$")
ENV_LINE = re.compile(r"^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=")
ACTION_REF = re.compile(r"\bsecrets\.([A-Za-z_]\w*)")
KINDS = ("mcp", "env", "actions", "lists")


def norm(name):
    return re.sub(r"[\s_.-]+", "", str(name).lower())


def tool_from_variable(var):
    m = SECRET_NAME.match(var.upper())
    return m.group(1).lower() if m else None


def read_source(kind, path):
    with open(path, encoding="utf-8-sig") as f:
        text = f.read()
    if kind == "mcp":
        servers = json.loads(text).get("mcpServers")
        if not isinstance(servers, dict):
            raise ValueError(f"{path}: no mcpServers map")
        return list(servers)
    if kind == "lists":
        return [t for t in (line.split("#")[0].strip() for line in text.splitlines()) if t]
    if kind == "env":
        found = [m.group(1) for m in map(ENV_LINE.match, text.splitlines()) if m]
    else:
        found = ACTION_REF.findall(text)
        literal = re.compile(r"""\bsecrets\s*\[\s*['"]([A-Za-z_]\w*)['"]\s*\]""", re.I)
        found.extend(literal.findall(text))
        if re.search(r"\bsecrets\s*\[", literal.sub("", text), re.I):
            raise ValueError(f"{path}: dynamic secrets reference needs human review")
    return [t for t in map(tool_from_variable, found) if t and t != "github"]  # GITHUB_TOKEN is built in


def connected(sources, root):
    """{normalised name: (name as found, first file it was found in)}."""
    if not isinstance(sources, dict) or not sources or set(sources) - set(KINDS):
        raise ValueError(f"`sources` takes {', '.join(KINDS)}")
    out = {}
    for kind, patterns in sources.items():
        for pattern in patterns:
            paths = sorted(glob.glob(os.path.join(glob.escape(root), pattern), recursive=True))
            if not paths:
                raise ValueError(f"nothing matches {pattern}")
            for path in paths:
                for name in read_source(kind, path):
                    out.setdefault(norm(name), (name, os.path.relpath(path, root)))
    return out


def check(config_path):
    root = os.path.dirname(os.path.abspath(config_path))
    with open(config_path, encoding="utf-8") as f:
        c = yaml.safe_load(f)
    if not isinstance(c, dict) or not c.get("register") or "sources" not in c:
        raise ValueError("the config needs `register` and `sources`")
    with open(os.path.join(root, c["register"]), encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        columns, rows = reader.fieldnames or [], list(reader)
    required = c.get("required") or []
    absent = [col for col in ["tool", *required] if col not in columns]
    if absent:
        raise ValueError(f"the register has no column: {', '.join(absent)}")
    known = {}
    for i, row in enumerate(rows):
        for name in [row["tool"], *(row.get("aliases") or "").split(";")]:
            if name and name.strip():
                known[norm(name)] = i
    used = connected(c["sources"], root)
    if not used:
        raise ValueError("found no connected tools at all, so there is nothing to vouch for")
    skip = {norm(n) for n in c.get("ignore") or []}
    missing = sorted(v for k, v in used.items() if k not in known and k not in skip)
    seen = {known[k] for k in used if k in known}
    blanks, unused = [], []
    for i, row in enumerate(rows):
        empty = [col for col in required if not (row[col] or "").strip()]
        if empty:
            blanks.append((row["tool"], empty))
        if i not in seen:
            unused.append(row["tool"])
    return {"connected": len(used), "missing": missing, "blank": blanks, "unused": unused}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("config")
    a = ap.parse_args(argv)
    try:
        r = check(a.config)
    except (OSError, ValueError, TypeError, AttributeError, csv.Error, yaml.YAMLError) as exc:
        print(f"vendor register check: {exc}", file=sys.stderr)
        return 2
    for name, where in r["missing"]:
        print(f"NO ROW  {name} (found in {where})")
    for tool, empty in r["blank"]:
        print(f"BLANK   {tool}: {', '.join(empty)}")
    for tool in r["unused"]:
        print(f"note    {tool}: has a row, not found in any source")
    print(f"{r['connected']} connected tool(s), {len(r['missing'])} without a row, "
          f"{len(r['blank'])} row(s) with blanks")
    return 1 if r["missing"] or r["blank"] else 0


if __name__ == "__main__":
    sys.exit(main())
