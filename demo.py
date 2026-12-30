"""Run a disposable scheduled job and retry the same batch after a silent failure."""
from pathlib import Path
import subprocess
import sys
import tempfile

import yaml

ROOT = Path(__file__).resolve().parent
PYTHON = sys.executable
CHECK = [PYTHON, ROOT / "proof-of-output/proof_of_output.py", "outputs.yaml"]


def checked_worker(mode):
    """Inside the breaker. A successful child exit alone cannot advance the gate."""
    with Path("attempts").open("a") as log:
        log.write(mode + "\n")
    if Path("report.csv").exists():
        raise SystemExit("Expected a fresh batch directory")
    child = "pass" if mode == "missing" else (
        "from pathlib import Path\n"
        "count = len(Path('orders.csv').read_text().splitlines())\n"
        "Path('report.csv').write_text(f'orders\\n{count}\\n')"
    )
    subprocess.run([PYTHON, "-c", child], check=True)
    return subprocess.run(CHECK).returncode


def workflow(work):
    # This directory belongs to exactly one batch. Never reuse an older report.
    orders = work / "orders.csv"
    orders.write_text("101\n102\n103\n")
    (work / "outputs.yaml").write_text(yaml.safe_dump({"jobs": {
        "report": {"path": "report.csv", "required_columns": ["orders"], "max_age_hours": 1}
    }}))
    (work / "gate.yaml").write_text("gates: {report: [{new_lines: orders.csv}]}\n")
    for mode, expected in (("missing", 1), ("repaired", 0), ("retry", 0)):
        command = [PYTHON, str(ROOT / "work-gate/work_gate.py"), "run", "gate.yaml", "report", "--",
                   PYTHON, str(ROOT / "circuit-breaker/breaker.py"), "run", "--job", "report", "--",
                   PYTHON, str(ROOT / "demo.py"), "--worker", mode]
        (work / "jobs.yaml").write_text(yaml.safe_dump({"jobs": [{"name": "report", "command": command}]}))
        runner = subprocess.run([PYTHON, ROOT / "night-runner/night_runner.py", "run", "jobs.yaml",
                                 "--go", "--state-dir", "state"], cwd=work)
        monitor = subprocess.run(CHECK, cwd=work)
        if (runner.returncode, monitor.returncode) != (expected, expected):
            raise SystemExit((work / "state/runner.log").read_text())
        if mode == "missing":
            if (work / "gate.yaml.state.json").exists() or (work / "report.csv").exists():
                raise SystemExit("Failed batch was consumed")
            print("Worker exited 0 without a report. Retrying the same three orders.", flush=True)
        elif (work / "report.csv").read_text() != "orders\n3\n":
            raise SystemExit("Wrong order count")
    if ((work / "attempts").read_text() != "missing\nrepaired\n"
            or "SKIP report" not in (work / "state/runner.log").read_text()):
        raise SystemExit("Expected the third run to skip completed work")
    print("Verified recovery. Third run skipped the completed batch.")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--worker":
        sys.exit(checked_worker(sys.argv[2]))
    with tempfile.TemporaryDirectory() as folder:
        workflow(Path(folder))
    print("Temporary output removed.")
