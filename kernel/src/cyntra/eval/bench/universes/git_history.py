"""
Git History Generator.

Generates realistic git commit history for synthetic codebases.
"""

from __future__ import annotations

import random
import subprocess
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal

import structlog

from cyntra.eval.bench.universes.schema import GitHistoryConfig

logger = structlog.get_logger()


# Realistic commit message templates
COMMIT_TEMPLATES = {
    "feature": [
        "Add {noun} functionality",
        "Implement {noun} support",
        "Create {noun} module",
        "Add new {noun} endpoint",
        "Build {noun} component",
    ],
    "fix": [
        "Fix {noun} handling",
        "Fix bug in {noun} processing",
        "Resolve {noun} issue",
        "Fix {noun} validation",
        "Handle edge case in {noun}",
    ],
    "refactor": [
        "Refactor {noun} logic",
        "Clean up {noun} code",
        "Simplify {noun} implementation",
        "Extract {noun} helper",
        "Reorganize {noun} structure",
    ],
    "docs": [
        "Update {noun} documentation",
        "Add docstring for {noun}",
        "Document {noun} API",
    ],
    "test": [
        "Add tests for {noun}",
        "Improve {noun} test coverage",
        "Fix flaky {noun} test",
    ],
    "chore": [
        "Update {noun} dependencies",
        "Configure {noun} settings",
        "Clean up {noun} imports",
    ],
}

NOUNS = [
    "user", "auth", "api", "model", "service", "controller",
    "database", "cache", "config", "logging", "validation",
    "error", "response", "request", "middleware", "router",
]

# Realistic author names
AUTHOR_POOL = [
    ("Alice Chen", "alice.chen@example.com"),
    ("Bob Smith", "bob.smith@example.com"),
    ("Carol Johnson", "carol.j@example.com"),
    ("David Lee", "david.lee@example.com"),
    ("Emma Wilson", "emma.w@example.com"),
    ("Frank Brown", "frank.b@example.com"),
    ("Grace Kim", "grace.kim@example.com"),
    ("Henry Zhang", "henry.z@example.com"),
]


@dataclass
class CommitInfo:
    """Information about a generated commit."""

    hash: str
    message: str
    author: str
    timestamp: datetime
    branch: str


class GitHistoryGenerator:
    """
    Generates realistic git commit history.

    Features:
    - Multiple commits over configurable date range
    - Multiple authors with varying activity levels
    - Branch creation and merging
    - Realistic commit message patterns
    """

    def __init__(
        self,
        config: GitHistoryConfig,
        workspace: Path,
        seed: int | None = None,
    ):
        """
        Initialize git history generator.

        Args:
            config: Git history configuration.
            workspace: Repository workspace path.
            seed: Random seed for reproducibility.
        """
        self.config = config
        self.workspace = workspace
        self.seed = seed

        if seed is not None:
            random.seed(seed)

        # Select authors for this repository
        num_authors = random.randint(config.authors.min, config.authors.max)
        self.authors = random.sample(AUTHOR_POOL, min(num_authors, len(AUTHOR_POOL)))

        # Track generated commits
        self.commits: list[CommitInfo] = []
        self.branches: list[str] = ["main"]

    def generate(self) -> int:
        """
        Generate git history in the workspace.

        Returns:
            Number of commits generated.
        """
        try:
            # Initialize repository
            if not self._init_repo():
                return 0

            # Generate commit count
            num_commits = random.randint(
                self.config.commits.min,
                self.config.commits.max,
            )

            # Calculate date range
            end_date = datetime.now()
            start_date = end_date - timedelta(days=self.config.date_range_days)

            # Generate commits
            for i in range(num_commits):
                # Progress through date range
                progress = i / max(num_commits - 1, 1)
                commit_date = start_date + timedelta(
                    seconds=int(progress * self.config.date_range_days * 24 * 3600)
                )

                # Decide if we should create/switch branches
                if self.config.branch_probability > 0 and random.random() < self.config.branch_probability * 0.1:
                    self._maybe_create_branch(i)

                # Generate and apply commit
                self._generate_commit(commit_date, i)

            # Merge branches back if configured
            if self.config.include_merge_commits and len(self.branches) > 1:
                self._merge_branches()

            logger.info(
                "git_history_generated",
                commits=len(self.commits),
                branches=len(self.branches),
                authors=len(self.authors),
            )

            return len(self.commits)

        except subprocess.CalledProcessError as e:
            logger.warning("git_history_generation_failed", error=str(e))
            return 0

    def _init_repo(self) -> bool:
        """Initialize git repository."""
        try:
            # Check if already initialized
            git_dir = self.workspace / ".git"
            if git_dir.exists():
                return True

            # Initialize
            subprocess.run(
                ["git", "init", "-b", "main"],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )

            # Configure repo (local only)
            author = self.authors[0]
            subprocess.run(
                ["git", "config", "user.email", author[1]],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )
            subprocess.run(
                ["git", "config", "user.name", author[0]],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )

            return True

        except subprocess.CalledProcessError:
            return False

    def _generate_commit(self, commit_date: datetime, index: int) -> None:
        """Generate a single commit."""
        # Select author (weighted towards more active authors)
        author_weights = [1.0 / (i + 1) for i in range(len(self.authors))]
        author = random.choices(self.authors, weights=author_weights)[0]

        # Generate commit message
        commit_type = random.choices(
            ["feature", "fix", "refactor", "docs", "test", "chore"],
            weights=[0.3, 0.25, 0.15, 0.1, 0.1, 0.1],
        )[0]
        template = random.choice(COMMIT_TEMPLATES[commit_type])
        noun = random.choice(NOUNS)
        message = template.format(noun=noun)

        # Make a small change to create something to commit
        self._make_change(commit_type, noun)

        # Stage and commit with author and date
        try:
            subprocess.run(
                ["git", "add", "-A"],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )

            env = {
                "GIT_AUTHOR_NAME": author[0],
                "GIT_AUTHOR_EMAIL": author[1],
                "GIT_AUTHOR_DATE": commit_date.isoformat(),
                "GIT_COMMITTER_NAME": author[0],
                "GIT_COMMITTER_EMAIL": author[1],
                "GIT_COMMITTER_DATE": commit_date.isoformat(),
            }

            result = subprocess.run(
                ["git", "commit", "-m", message, "--allow-empty"],
                cwd=self.workspace,
                capture_output=True,
                env={**subprocess.os.environ, **env},
            )

            if result.returncode == 0:
                # Get commit hash
                hash_result = subprocess.run(
                    ["git", "rev-parse", "HEAD"],
                    cwd=self.workspace,
                    capture_output=True,
                    text=True,
                )
                commit_hash = hash_result.stdout.strip()[:8]

                current_branch = self._get_current_branch()
                self.commits.append(CommitInfo(
                    hash=commit_hash,
                    message=message,
                    author=author[0],
                    timestamp=commit_date,
                    branch=current_branch,
                ))

        except subprocess.CalledProcessError:
            pass

    def _make_change(self, commit_type: str, noun: str) -> None:
        """Make a small file change for the commit."""
        # Find a file to modify or create
        if commit_type == "docs":
            # Add/update a comment
            target = self.workspace / "CHANGELOG.md"
            if target.exists():
                content = target.read_text()
                content += f"\n- Updated {noun}\n"
            else:
                content = f"# Changelog\n\n- Initial {noun} work\n"
            target.write_text(content)

        elif commit_type == "test":
            # Modify a test file
            tests_dir = self.workspace / "tests"
            if tests_dir.exists():
                test_files = list(tests_dir.glob("*.py")) + list(tests_dir.glob("*.ts"))
                if test_files:
                    target = random.choice(test_files)
                    content = target.read_text()
                    content += f"\n# Test for {noun}\n"
                    target.write_text(content)
                    return
            # Fallback - create changelog entry
            target = self.workspace / "CHANGELOG.md"
            content = target.read_text() if target.exists() else "# Changelog\n"
            content += f"\n- Added {noun} tests\n"
            target.write_text(content)

        else:
            # Modify a source file or create changelog
            src_dir = self.workspace / "src"
            if src_dir.exists():
                source_files = list(src_dir.rglob("*.py")) + list(src_dir.rglob("*.ts"))
                if source_files:
                    target = random.choice(source_files)
                    content = target.read_text()
                    # Add a comment
                    if target.suffix == ".py":
                        content += f"\n# {commit_type}: {noun}\n"
                    else:
                        content += f"\n// {commit_type}: {noun}\n"
                    target.write_text(content)
                    return

            # Fallback to changelog
            target = self.workspace / "CHANGELOG.md"
            content = target.read_text() if target.exists() else "# Changelog\n"
            content += f"\n- {commit_type.title()}: {noun}\n"
            target.write_text(content)

    def _maybe_create_branch(self, commit_index: int) -> None:
        """Maybe create a feature branch."""
        if len(self.branches) >= 5:
            return  # Limit branch count

        branch_name = f"feature/{random.choice(NOUNS)}-{commit_index}"

        try:
            subprocess.run(
                ["git", "checkout", "-b", branch_name],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )
            self.branches.append(branch_name)
        except subprocess.CalledProcessError:
            pass

    def _get_current_branch(self) -> str:
        """Get current branch name."""
        try:
            result = subprocess.run(
                ["git", "rev-parse", "--abbrev-ref", "HEAD"],
                cwd=self.workspace,
                capture_output=True,
                text=True,
                check=True,
            )
            return result.stdout.strip()
        except subprocess.CalledProcessError:
            return "main"

    def _merge_branches(self) -> None:
        """Merge feature branches back to main."""
        try:
            # Switch to main
            subprocess.run(
                ["git", "checkout", "main"],
                cwd=self.workspace,
                capture_output=True,
                check=True,
            )

            # Merge each feature branch
            for branch in self.branches:
                if branch == "main":
                    continue

                try:
                    result = subprocess.run(
                        ["git", "merge", branch, "--no-ff", "-m", f"Merge {branch} into main"],
                        cwd=self.workspace,
                        capture_output=True,
                    )

                    if result.returncode == 0:
                        self.commits.append(CommitInfo(
                            hash="merge",
                            message=f"Merge {branch} into main",
                            author=self.authors[0][0],
                            timestamp=datetime.now(),
                            branch="main",
                        ))

                except subprocess.CalledProcessError:
                    # Merge conflict - just skip
                    subprocess.run(
                        ["git", "merge", "--abort"],
                        cwd=self.workspace,
                        capture_output=True,
                    )

        except subprocess.CalledProcessError:
            pass


def generate_git_history(
    workspace: Path,
    config: GitHistoryConfig,
    seed: int | None = None,
) -> int:
    """
    Convenience function to generate git history.

    Args:
        workspace: Repository workspace path.
        config: Git history configuration.
        seed: Random seed for reproducibility.

    Returns:
        Number of commits generated.
    """
    generator = GitHistoryGenerator(config, workspace, seed)
    return generator.generate()
