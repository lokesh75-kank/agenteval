"""pytest plugin for the coding verifier. Emit only aggregate counts.

A test has up to three reports. Count it once even if both call and teardown
fail. JUnit XML alone cannot distinguish a non-strict XPASS from a pass.
"""
import json
import os

_cases = {}
_incomplete = False


def pytest_runtest_logreport(report):
    global _incomplete
    phases = _cases.setdefault(report.nodeid, {})
    if report.when in phases or report.outcome not in ("passed", "failed", "skipped"):
        _incomplete = True
    phases[report.when] = (report.outcome, hasattr(report, "wasxfail"))


def pytest_sessionfinish(session, exitstatus):
    if hasattr(session.config, "workerinput"):
        return
    passed = failed = 0
    for phases in _cases.values():
        if any(status == "failed" for status, _ in phases.values()):
            failed += 1
        elif all(phases.get(phase) == ("passed", False) for phase in ("setup", "call", "teardown")):
            passed += 1
    total = session.testscollected
    counts = dict(numTotalTests=total, numPassedTests=passed, numFailedTests=failed,
                  success=exitstatus == 0, complete=not _incomplete and len(_cases) == total)
    with open(os.environ["AGENTEVAL_PYTEST_REPORT"], "x", encoding="utf-8") as report:
        json.dump(counts, report)
