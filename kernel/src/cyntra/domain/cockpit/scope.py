"""
Scope Applicator - Manages filesystem scope for cockpits.

Handles:
- Sparse checkout configuration
- Symlink creation
- Virtual file generation
- Scope estimation and preview
"""

from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import structlog

from cyntra.domain.cockpit.schema_v2 import (
    ScopeConfig,
    ScopeMode,
    SymlinkConfig,
    SymlinkMode,
    VirtualFileConfig,
)

logger = structlog.get_logger()


@dataclass
class ScopeStats:
    """Statistics about the applied scope."""

    total_files: int = 0
    total_size_bytes: int = 0
    include_patterns: int = 0
    exclude_patterns: int = 0
    symlinks: int = 0
    virtual_files: int = 0
    estimated_tokens: int = 0


# Virtual file generators
VirtualFileGenerator = Callable[[Path, dict], str]

_virtual_generators: dict[str, VirtualFileGenerator] = {}


def register_generator(name: str) -> Callable[[VirtualFileGenerator], VirtualFileGenerator]:
    """Decorator to register a virtual file generator."""

    def decorator(fn: VirtualFileGenerator) -> VirtualFileGenerator:
        _virtual_generators[name] = fn
        return fn

    return decorator


@register_generator("list-gate-configs")
def generate_gate_list(repo_root: Path, args: dict) -> str:
    """Generate list of available gate configs."""
    gates_dir = repo_root / args.get("gates_dir", "fab/gates")
    if not gates_dir.exists():
        return "# No gate configs found\n"

    lines = ["# Available Gate Configs\n"]
    for gate_file in sorted(gates_dir.glob("*.yaml")):
        lines.append(f"- {gate_file.stem}")

    return "\n".join(lines)


@register_generator("extract-marker-docs")
def generate_marker_reference(repo_root: Path, args: dict) -> str:
    """Extract marker documentation from contract."""
    contract_path = repo_root / "docs/fab-godot-marker-contract.md"
    if not contract_path.exists():
        return "# Marker reference not found\n"

    # Extract just the marker naming section
    content = contract_path.read_text()
    # Return abbreviated version
    return f"# Marker Reference\n\nSee: docs/fab-godot-marker-contract.md\n"


@register_generator("context-summary")
def generate_context_summary(repo_root: Path, args: dict) -> str:
    """Generate project context summary."""
    return """# Cockpit Context Summary

This file is auto-generated when entering the cockpit.
It provides a summary of the current project state.
"""


@register_generator("skill-inventory")
def generate_skill_inventory(repo_root: Path, args: dict) -> str:
    """Generate skill inventory."""
    return """# Available Skills

Skills are loaded from the cockpit configuration.
Use /skills to see the full list.
"""


@register_generator("summarize-gate-configs")
def generate_gate_summary(repo_root: Path, args: dict) -> str:
    """Summarize gate configurations."""
    gates_dir = repo_root / args.get("gates_dir", "fab/gates")
    if not gates_dir.exists():
        return "# No gates found\n"

    lines = ["# Gate Configuration Summary\n"]
    for gate_file in sorted(gates_dir.glob("*.yaml"))[:5]:
        lines.append(f"\n## {gate_file.stem}")
        lines.append(f"Path: {gate_file.relative_to(repo_root)}")

    return "\n".join(lines)


@register_generator("git-diff-summary")
def generate_git_diff_summary(repo_root: Path, args: dict) -> str:
    """Generate git diff summary."""
    since = args.get("since", "7 days ago")
    paths = args.get("paths", [])

    try:
        cmd = ["git", "log", "--oneline", f"--since={since}", "-n", "10"]
        if paths:
            cmd.extend(["--", *paths])

        result = subprocess.run(
            cmd,
            cwd=repo_root,
            capture_output=True,
            text=True,
            timeout=10,
        )

        if result.returncode == 0 and result.stdout.strip():
            return f"# Recent Changes (since {since})\n\n```\n{result.stdout}\n```"
        else:
            return f"# No recent changes (since {since})\n"
    except Exception as e:
        return f"# Could not get recent changes: {e}\n"


class ScopeApplicator:
    """
    Applies filesystem scope to a workcell.

    Handles sparse checkout, symlinks, and virtual file generation.
    """

    def __init__(self, repo_root: Path):
        self.repo_root = repo_root

    def apply(self, workcell_path: Path, scope: ScopeConfig) -> ScopeStats:
        """
        Apply scope configuration to a workcell.

        Returns statistics about the applied scope.
        """
        stats = ScopeStats(
            include_patterns=len(scope.include),
            exclude_patterns=len(scope.exclude),
        )

        # Apply based on mode
        if scope.mode == ScopeMode.SPARSE:
            self._apply_sparse_checkout(workcell_path, scope)
        elif scope.mode == ScopeMode.FULL:
            pass  # Full checkout, nothing to do
        elif scope.mode == ScopeMode.VIRTUAL:
            logger.warning("Virtual scope mode not yet implemented")

        # Create symlinks
        for symlink in scope.symlinks:
            self._create_symlink(workcell_path, symlink)
            stats.symlinks += 1

        # Generate virtual files
        for virtual in scope.virtual:
            self._generate_virtual_file(workcell_path, virtual)
            stats.virtual_files += 1

        # Calculate stats
        stats.total_files, stats.total_size_bytes = self._count_files(workcell_path)
        stats.estimated_tokens = stats.total_size_bytes // 4  # Rough estimate

        logger.info(
            "scope_applied",
            mode=scope.mode.value,
            files=stats.total_files,
            size_bytes=stats.total_size_bytes,
            symlinks=stats.symlinks,
            virtual_files=stats.virtual_files,
        )

        return stats

    def _apply_sparse_checkout(self, workcell_path: Path, scope: ScopeConfig) -> None:
        """Configure sparse checkout for workcell."""
        if not scope.include:
            logger.info("sparse_checkout_skipped", reason="no_include_patterns")
            return

        try:
            # Initialize sparse checkout
            subprocess.run(
                ["git", "sparse-checkout", "init", "--cone"],
                cwd=workcell_path,
                check=True,
                capture_output=True,
            )

            # Set include patterns
            subprocess.run(
                ["git", "sparse-checkout", "set", *scope.include],
                cwd=workcell_path,
                check=True,
                capture_output=True,
            )

            logger.info(
                "sparse_checkout_applied",
                patterns=len(scope.include),
                workcell=str(workcell_path),
            )
        except subprocess.CalledProcessError as e:
            logger.error(
                "sparse_checkout_failed",
                error=e.stderr.decode() if e.stderr else str(e),
            )

    def _create_symlink(self, workcell_path: Path, config: SymlinkConfig) -> None:
        """Create a symlink in the workcell."""
        # Resolve target path
        target = config.target.replace("${REPO_ROOT}", str(self.repo_root))
        target_path = Path(target)

        if not target_path.exists():
            logger.warning(
                "symlink_target_missing",
                target=str(target_path),
                link=config.path,
            )
            return

        # Create link path
        link_path = workcell_path / config.path
        link_path.parent.mkdir(parents=True, exist_ok=True)

        # Remove existing
        if link_path.exists() or link_path.is_symlink():
            link_path.unlink()

        # Create symlink
        link_path.symlink_to(target_path)

        logger.debug(
            "symlink_created",
            link=str(link_path),
            target=str(target_path),
            mode=config.mode.value,
        )

    def _generate_virtual_file(
        self, workcell_path: Path, config: VirtualFileConfig
    ) -> None:
        """Generate a virtual file in the workcell."""
        generator = _virtual_generators.get(config.generator)
        if not generator:
            logger.warning(
                "virtual_generator_not_found",
                generator=config.generator,
                path=config.path,
            )
            return

        try:
            content = generator(self.repo_root, config.args)

            # Write to workcell
            file_path = workcell_path / config.path
            file_path.parent.mkdir(parents=True, exist_ok=True)
            file_path.write_text(content)

            logger.debug(
                "virtual_file_generated",
                path=config.path,
                generator=config.generator,
                size=len(content),
            )
        except Exception as e:
            logger.error(
                "virtual_file_generation_failed",
                generator=config.generator,
                path=config.path,
                error=str(e),
            )

    def _count_files(self, path: Path) -> tuple[int, int]:
        """Count files and total size in a directory."""
        total_files = 0
        total_size = 0

        try:
            for root, dirs, files in os.walk(path):
                # Skip .git
                if ".git" in dirs:
                    dirs.remove(".git")

                for file in files:
                    total_files += 1
                    try:
                        total_size += (Path(root) / file).stat().st_size
                    except OSError:
                        pass
        except OSError:
            pass

        return total_files, total_size

    def preview(self, scope: ScopeConfig) -> list[str]:
        """
        Preview what files would be included in the scope.

        Returns list of file paths that would be visible.
        """
        if scope.mode == ScopeMode.FULL:
            # Return all files (limited)
            files = []
            for path in self.repo_root.rglob("*"):
                if path.is_file() and ".git" not in str(path):
                    files.append(str(path.relative_to(self.repo_root)))
                    if len(files) >= 100:
                        break
            return files

        # For sparse mode, simulate matching
        files = []
        for pattern in scope.include:
            # Glob pattern matching
            for path in self.repo_root.glob(pattern.rstrip("/")):
                if path.is_file():
                    files.append(str(path.relative_to(self.repo_root)))
                elif path.is_dir():
                    for subpath in path.rglob("*"):
                        if subpath.is_file():
                            files.append(str(subpath.relative_to(self.repo_root)))

        # Apply excludes
        for exclude in scope.exclude:
            files = [f for f in files if not self._matches_pattern(f, exclude)]

        return sorted(set(files))[:100]  # Limit preview size

    def _matches_pattern(self, path: str, pattern: str) -> bool:
        """Check if path matches glob pattern."""
        import fnmatch

        return fnmatch.fnmatch(path, pattern)

    def estimate_tokens(self, scope: ScopeConfig) -> int:
        """Estimate total tokens for files in scope."""
        files = self.preview(scope)
        total_bytes = 0

        for file_path in files:
            full_path = self.repo_root / file_path
            try:
                total_bytes += full_path.stat().st_size
            except OSError:
                pass

        # Rough estimate: 4 bytes per token
        return total_bytes // 4
