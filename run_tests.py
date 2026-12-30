"""Run every tool's tests, each from its own folder, then the plugin manifest tests. Exit 1 if any fail or a tool has none.

    python3 run_tests.py
"""
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))


def main():
    bad = 0
    folders = [(t, os.path.join(ROOT, t)) for t in sorted(os.listdir(ROOT))
               if t != "kits" and os.path.isfile(os.path.join(ROOT, t, "README.md"))]  # kits run under Node
    for tool, folder in folders + [("plugin manifests", ROOT)]:
        r = subprocess.run([sys.executable, "-m", "unittest"], cwd=folder, capture_output=True, text=True)
        ran = re.search(r"Ran (\d+) test", r.stderr)
        count = int(ran.group(1)) if ran else 0
        ok = r.returncode == 0 and count > 0
        bad += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {tool}: {count} tests")
        if not ok:
            print(r.stderr)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
