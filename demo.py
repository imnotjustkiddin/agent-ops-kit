"""Run a disposable scheduled job, detect missing output and verify recovery."""
from pathlib import Path
import subprocess
import sys
import tempfile

import yaml

ROOT = Path(__file__).resolve().parent


def main():
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        checks = work / "outputs.yaml"
        checks.write_text(yaml.safe_dump({"jobs": {"report": {"path": "report.csv", "max_age_hours": 1}}}))
        jobs = work / "jobs.yaml"
        gate = work / "gate.yaml"
        gate.write_text("gates: {report: [{new_lines: orders.csv}]}\n")
        for step, code in enumerate(("pass", "from pathlib import Path; Path('report.csv').write_text('orders\\n3\\n')")):
            with (work / "orders.csv").open("a") as orders:
                orders.write(f"{step}\n")
            command = [sys.executable, str(ROOT / "work-gate/work_gate.py"), "run", "gate.yaml", "report", "--",
                       sys.executable, str(ROOT / "circuit-breaker/breaker.py"), "run", "--job", "report", "--",
                       sys.executable, "-c", code]
            jobs.write_text(yaml.safe_dump({"jobs": [{"name": "report", "command": command}]}))
            subprocess.run([sys.executable, ROOT / "night-runner/night_runner.py", "run", jobs, "--go",
                            "--state-dir", work / "state"], check=True, cwd=work)
            check = subprocess.run([sys.executable, ROOT / "proof-of-output/proof_of_output.py", checks], cwd=work)
            if check.returncode != (1 if step == 0 else 0):
                raise SystemExit("Unexpected check result")
    print("Verified recovery. Temporary output removed.")


if __name__ == "__main__":
    main()
