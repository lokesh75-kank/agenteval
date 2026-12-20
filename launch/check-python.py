"""Smoke-test the installed wheel. Optional argument is an npm candidate project."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from importlib.metadata import version

import agenteval
from agenteval._engine import ENGINE_VERSION

assert version("agenteval-python") == agenteval.__version__
assert ENGINE_VERSION == json.loads((Path(__file__).resolve().parents[1] / "package.json").read_text())["version"]
cli = Path(sys.executable).parent / "agenteval"
assert cli.is_file(), "Run with the Python interpreter that installed the wheel"
env = dict(os.environ, CI="true")
env.pop("AGENTEVAL_ENGINE_VERSION", None)
env["PATH"] = str(cli.parent) + os.pathsep + env["PATH"]


def run(*args, status=0):
    result = subprocess.run([str(cli), *args], cwd=project, env=env, capture_output=True, text=True, timeout=90)
    assert result.returncode == status, (result.stderr, result.stdout)
    return result.stdout.strip()


with tempfile.TemporaryDirectory(prefix="wheel-check-") as tmp:
    project = Path(tmp)
    if len(sys.argv) > 1:
        # Prepublication CI tests the packed engine, without falling back to the registry.
        candidate = Path(sys.argv[1]).resolve()
        shutil.copyfile(candidate / "package.json", project / "package.json")
        (project / "node_modules").symlink_to(candidate / "node_modules", target_is_directory=True)
        env["npm_config_offline"] = "true"
    subprocess.run(["git", "init", "-q"], cwd=project, check=True)
    (project / ".gitignore").write_text("node_modules\n")
    assert run("--version") == ENGINE_VERSION
    test = project / "test_example.py"
    test.write_text("def test_ok(): assert 1 == 1\n")
    plan = json.loads(run("setup", "--json", "--suites", "pytest"))
    run("setup", "--suites", "pytest", "--approve", plan["approval"], "--json")
    for content, status, outcome in [
        ("def test_ok(): assert 1 == 1", 0, "passed"),
        ("def test_ok(): assert 1 == 2", 1, "failed"),
        ("", 1, "unverified"),
    ]:
        test.write_text(content + "\n")
        report = json.loads(run("verify", "--json", "-", "--claim", "tests-pass", status=status))
        assert report["verdict"] == outcome, report
    run("init", "--demo-python")
    run("run", "--json", "report.json", status=1)
    demo = json.loads((project / "report.json").read_text())
    scores = {s["scenarioId"]: s["passingRuns"] for s in demo["scenarios"]}
    assert scores["cancel-subscription"] == 1 and scores["refund-policy"] == 3, scores
    print(f"Python {agenteval.__version__} → engine {ENGINE_VERSION}: pytest and agent replay checks passed.")
