"""Tests for the Verifier."""

import json
import subprocess
from pathlib import Path

from cyntra.core.adapters.base import PatchProof
from cyntra.core.gates.runner import GateConfig
from cyntra.core.scheduler.routing import GatesConfig, KernelConfig, PostExecutionHooksConfig
from cyntra.core.verifier import Verifier
from cyntra.core.verifier.verifier import GateSpec


def test_verifier_never_passes_failed_execution(tmp_path: Path) -> None:
    """A toolchain-level failure cannot be marked verified by downstream gates."""
    config = KernelConfig(
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        gates=GatesConfig(
            test_command="pytest",
            typecheck_command="mypy .",
            lint_command="ruff check .",
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-1"
    workcell_path.mkdir(parents=True, exist_ok=True)

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-1",
        issue_id="1",
        status="failed",
        patch={},
        verification={"all_passed": True},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    assert isinstance(proof.verification, dict)
    assert proof.verification.get("all_passed") is False
    assert "status:failed" in (proof.verification.get("blocking_failures") or [])

    assert (workcell_path / "proof.json").exists()


def test_verifier_blocks_zero_diff_without_noop_justification(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-zero-diff-blocked"
    workcell_path.mkdir(parents=True, exist_ok=True)
    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-zero-diff-blocked",
                "issue": {"id": "1001", "title": "Zero diff blocked"},
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-zero-diff-blocked",
        issue_id="1001",
        status="success",
        patch={"files_modified": []},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    assert isinstance(proof.verification, dict)
    gates = proof.verification.get("gates") or {}
    assert gates["nonzero-diff"]["passed"] is False
    assert gates["nonzero-diff"]["reason"] == "zero_diff_without_justification"
    assert "nonzero-diff" in (proof.verification.get("blocking_failures") or [])


def test_verifier_allows_zero_diff_with_explicit_noop_justification(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-zero-diff-allowed"
    workcell_path.mkdir(parents=True, exist_ok=True)
    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-zero-diff-allowed",
                "issue": {
                    "id": "1002",
                    "title": "Zero diff allowed",
                    "noop_justification": "No-op expected: reconciliation-only pass",
                },
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-zero-diff-allowed",
        issue_id="1002",
        status="success",
        patch={"files_modified": []},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is True
    assert isinstance(proof.verification, dict)
    gates = proof.verification.get("gates") or {}
    assert gates["nonzero-diff"]["passed"] is True
    assert gates["nonzero-diff"]["skipped"] is True
    assert str(gates["nonzero-diff"]["reason"]).startswith("zero_diff_allowed:")


def test_verifier_prefers_git_diff_over_patch_metadata_for_zero_diff_detection(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-zero-diff-git-truth"
    workcell_path.mkdir(parents=True, exist_ok=True)
    subprocess.run(["git", "init"], cwd=workcell_path, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=workcell_path, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.name", "Verifier Test"], cwd=workcell_path, check=True, capture_output=True)
    (workcell_path / "tracked.txt").write_text("seed\n", encoding="utf-8")
    subprocess.run(["git", "add", "tracked.txt"], cwd=workcell_path, check=True, capture_output=True)
    subprocess.run(["git", "commit", "-m", "seed"], cwd=workcell_path, check=True, capture_output=True)
    subprocess.run(["git", "branch", "-M", "main"], cwd=workcell_path, check=True, capture_output=True)

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-zero-diff-git-truth",
                "issue": {"id": "1003", "title": "Prefer git diff truth"},
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )
    subprocess.run(["git", "add", "manifest.json"], cwd=workcell_path, check=True, capture_output=True)
    subprocess.run(["git", "commit", "-m", "add manifest"], cwd=workcell_path, check=True, capture_output=True)

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-zero-diff-git-truth",
        issue_id="1003",
        status="success",
        patch={"files_modified": ["tracked.txt"]},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    assert isinstance(proof.verification, dict)
    gates = proof.verification.get("gates") or {}
    assert gates["nonzero-diff"]["passed"] is False
    assert gates["nonzero-diff"]["reason"] == "zero_diff_without_justification"


def test_verifier_runs_psn_skill_tests_for_psn_skill_edits(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-psn-1"
    workcell_path.mkdir(parents=True, exist_ok=True)

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-psn-1",
                "issue": {"id": "1", "title": "PSN fix", "tags": ["psn:repair-skill"]},
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )

    skills_root = workcell_path / "skills" / "development"
    skills_root.mkdir(parents=True, exist_ok=True)
    (skills_root / "sample-skill.yaml").write_text(
        "\n".join(
            [
                "name: sample-skill",
                "version: 1.0.0",
                "description: sample",
                "category: development",
                "priority: low",
                "phase: 0",
                "",
                "inputs:",
                "  - name: x",
                "    type: integer",
                "    description: x",
                "    required: true",
                "",
                "outputs:",
                "  - name: success",
                "    type: boolean",
                "    description: ok",
                "",
                "examples:",
                "  - name: ok",
                "    inputs:",
                "      x: 1",
                "    expected_outputs:",
                "      success: true",
                "",
                "implementation:",
                "  type: python",
                "  path: sample_skill.py",
            ]
        ),
        encoding="utf-8",
    )
    (skills_root / "sample_skill.py").write_text(
        "\n".join(
            [
                "def execute(x: int):",
                "    return {'success': True, 'x': x}",
            ]
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-psn-1",
        issue_id="1",
        status="success",
        patch={"files_modified": ["skills/development/sample-skill.yaml"]},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is True
    assert isinstance(proof.verification, dict)
    gates = proof.verification.get("gates") or {}
    assert "psn-skill-tests" in gates
    assert gates["psn-skill-tests"]["passed"] is True


def test_verifier_skips_psn_skill_tests_when_no_skill_files_modified(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-psn-2"
    workcell_path.mkdir(parents=True, exist_ok=True)
    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-psn-2",
                "issue": {"id": "2", "title": "PSN non-skill", "tags": ["psn:repair-skill"]},
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-psn-2",
        issue_id="2",
        status="success",
        patch={"files_modified": ["src/main.py"]},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is True
    assert isinstance(proof.verification, dict)
    gates = proof.verification.get("gates") or {}
    assert "psn-skill-tests" not in gates


def test_verifier_fails_psn_skill_tests_when_no_runnable_examples(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-psn-3"
    workcell_path.mkdir(parents=True, exist_ok=True)

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-psn-3",
                "issue": {"id": "3", "title": "PSN strict", "tags": ["psn:repair-skill"]},
                "quality_gates": {"noop": 'python -c "import sys; sys.exit(0)"'},
            }
        ),
        encoding="utf-8",
    )

    skills_root = workcell_path / "skills" / "development"
    skills_root.mkdir(parents=True, exist_ok=True)
    (skills_root / "no-examples.yaml").write_text(
        "\n".join(
            [
                "name: no-examples",
                "version: 1.0.0",
                "description: sample",
                "category: development",
                "priority: low",
                "phase: 0",
                "",
                "inputs:",
                "  - name: x",
                "    type: integer",
                "    description: x",
                "    required: true",
                "",
                "outputs:",
                "  - name: success",
                "    type: boolean",
                "    description: ok",
                "",
                "implementation:",
                "  type: python",
                "  path: no_examples.py",
            ]
        ),
        encoding="utf-8",
    )
    (skills_root / "no_examples.py").write_text(
        "\n".join(
            [
                "def execute(x: int):",
                "    return {'success': True, 'x': x}",
            ]
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-psn-3",
        issue_id="3",
        status="success",
        patch={"files_modified": ["skills/development/no-examples.yaml"]},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    assert isinstance(proof.verification, dict)
    assert "psn-skill-tests" in (proof.verification.get("blocking_failures") or [])


def test_verifier_runs_max_diff_gate(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-diff-1"
    workcell_path.mkdir(parents=True, exist_ok=True)
    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-diff-1",
                "quality_gates": {
                    "max-diff-size": {"type": "diff-check", "max_lines": 5}
                },
            }
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-diff-1",
        issue_id="1",
        status="success",
        patch={
            "diff_stats": {"insertions": 4, "deletions": 4},
            "files_modified": ["src/main.py"],
        },
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    gates = proof.verification.get("gates") or {}
    assert gates["max-diff-size"]["passed"] is False
    summary = proof.verification.get("gate_summary") or {}
    assert summary.get("blocking_failed") == 1


def test_verifier_runs_secret_detection_gate(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-diff-2"
    workcell_path.mkdir(parents=True, exist_ok=True)
    secret_path = workcell_path / "secrets.txt"
    secret_path.write_text("AKIA1234567890ABCD12", encoding="utf-8")

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "workcell_id": "wc-diff-2",
                "quality_gates": {
                    "secret-detection": {"type": "diff-check", "paths": ["**/*.txt"]}
                },
            }
        ),
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-diff-2",
        issue_id="2",
        status="success",
        patch={"files_modified": ["secrets.txt"]},
        verification={},
        metadata={},
    )

    passed = verifier.verify(proof, workcell_path)

    assert passed is False
    gates = proof.verification.get("gates") or {}
    assert gates["secret-detection"]["passed"] is False


def test_gate_cache_key_includes_repo_head_and_gate_files(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        max_concurrent_workcells=1,
        toolchain_priority=["codex"],
    )
    verifier = Verifier(config)

    spec = GateSpec(
        config=GateConfig(name="test", command="pytest"),
        gate_type="code",
    )
    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-cache",
        issue_id="3",
        status="success",
        patch={
            "files_modified": ["src/main.py"],
            "diff_stats": {"insertions": 1, "deletions": 0},
        },
        verification={},
        metadata={},
    )

    key_a = verifier._build_gate_cache_key(
        proof,
        spec,
        gate_files=["src/main.py"],
        repo_head="abc123",
    )
    key_b = verifier._build_gate_cache_key(
        proof,
        spec,
        gate_files=["src/other.py"],
        repo_head="abc123",
    )
    key_c = verifier._build_gate_cache_key(
        proof,
        spec,
        gate_files=["src/main.py"],
        repo_head="def456",
    )

    assert key_a and key_b and key_c
    assert key_a != key_b
    assert key_a != key_c
