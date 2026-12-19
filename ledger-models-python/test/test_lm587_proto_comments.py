"""LM-587: scripts/checks/lm587-proto-comments.sh and its self-test pass, so
the ETF look-through spec in the proto comments and the ADR is checked in
this PR's gate, not only once test.sh is on main. The self-test breaks each
checked statement in turn and asserts the check then fails.
"""
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CHECKS = REPO_ROOT / "scripts" / "checks"


def _run(script: str) -> subprocess.CompletedProcess:
    return subprocess.run(["bash", str(CHECKS / script)], cwd=REPO_ROOT, capture_output=True, text=True)


def test_the_comment_check_passes():
    result = _run("lm587-proto-comments.sh")
    assert result.returncode == 0, result.stderr


def test_the_comment_check_self_test_passes():
    result = _run("lm587-proto-comments.test.sh")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "fails: no P&L dropped" in result.stdout
    assert "fails: shares outstanding read on the position date" in result.stdout
    assert "lm587-proto-comments.test.sh: all passed" in result.stdout
