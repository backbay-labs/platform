"""Regression tests for sparse-checkout workcell creation."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from cyntra.core.workcell.manager import WorkcellManager
from cyntra.core.workcell.templates import SecretConfig, WorkcellTemplate


@dataclass
class _MockKernelConfig:
    workcells_dir: Path
    archives_dir: Path


def test_workcell_create_applies_sparse_before_checkout(tmp_path: Path) -> None:
    repo_root = tmp_path / "repo"
    repo_root.mkdir()

    config = _MockKernelConfig(
        workcells_dir=repo_root / ".workcells",
        archives_dir=repo_root / ".cyntra" / "archives",
    )
    manager = WorkcellManager(config=config, repo_root=repo_root)  # type: ignore[arg-type]

    # Avoid real git calls and main resolution.
    manager._branch_exists = lambda _name: False  # type: ignore[method-assign]
    manager._get_main_head = lambda: "mainsha"  # type: ignore[method-assign]

    template = WorkcellTemplate(
        id="test",
        description="test",
        sparse_checkout=["kernel/", "docs/", "README.md"],
        secrets=SecretConfig(inject=[]),
        setup=[],
    )

    calls: list[list[str]] = []

    def fake_run(args, *a, **kw):  # type: ignore[no-untyped-def]
        if isinstance(args, list):
            calls.append([str(x) for x in args])
            if args[:3] == ["git", "worktree", "add"]:
                # Workcell path is the argument after --no-checkout (or after add).
                workcell_path = Path(args[args.index("--no-checkout") + 1])
                workcell_path.mkdir(parents=True, exist_ok=True)
                return SimpleNamespace(returncode=0, stdout="", stderr="")
            return SimpleNamespace(returncode=0, stdout="", stderr="")
        return SimpleNamespace(returncode=0, stdout="", stderr="")

    with patch("cyntra.core.workcell.manager.subprocess.run", side_effect=fake_run):
        with patch("cyntra.core.workcell.templates.subprocess.run", side_effect=fake_run):
            path = manager.create(issue_id="issue-1", template=template)

    assert path.exists()

    sparse_calls = [i for i, c in enumerate(calls) if c[:3] == ["git", "sparse-checkout", "init"]]
    assert sparse_calls, f"expected sparse-checkout init, got: {calls!r}"
    set_calls = [i for i, c in enumerate(calls) if c[:3] == ["git", "sparse-checkout", "set"]]
    assert set_calls, f"expected sparse-checkout set, got: {calls!r}"
    checkout_calls = [i for i, c in enumerate(calls) if c[:2] == ["git", "checkout"]]
    assert checkout_calls, f"expected checkout, got: {calls!r}"

    # Ensure sparse checkout is configured before the first checkout.
    assert max(sparse_calls + set_calls) < min(checkout_calls)

    worktree_add = next((c for c in calls if c[:3] == ["git", "worktree", "add"]), None)
    assert worktree_add is not None
    assert "--no-checkout" in worktree_add


def test_suggest_template_prefers_docs_and_code(tmp_path: Path) -> None:
    repo_root = tmp_path / "repo"
    repo_root.mkdir()
    config = _MockKernelConfig(
        workcells_dir=repo_root / ".workcells",
        archives_dir=repo_root / ".cyntra" / "archives",
    )
    manager = WorkcellManager(config=config, repo_root=repo_root)  # type: ignore[arg-type]

    assert manager.suggest_template(domain="code", tags=["docs"]) == "docs"
    assert manager.suggest_template(domain="code", tags=["kernel"]) == "kernel-dev"
    assert manager.suggest_template(domain=None, tags=["unknown-tag"]) == "code"
