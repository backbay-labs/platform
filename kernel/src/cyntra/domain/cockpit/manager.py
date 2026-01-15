"""
CockpitManager - Manages cockpit lifecycle and sessions.

Responsibilities:
- Load and resolve cockpits
- Enter/exit cockpit sessions
- Fork and customize cockpits
- Manage cockpit-scoped workcells
"""

from __future__ import annotations

import json
import shutil
import uuid
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING

import structlog
import yaml

from cyntra.domain.cockpit.schema import (
    Cockpit,
    CockpitConfig,
    KnowledgeConfig,
    RoutingConfig,
    SkillConfig,
    UIConfig,
    UIType,
    ResourcesConfig,
)
from cyntra.core.workcell.templates import TemplateApplicator, WorkcellTemplate

if TYPE_CHECKING:
    from cyntra.core.workcell.manager import WorkcellManager

logger = structlog.get_logger()


class CockpitManager:
    """
    Manages cockpit lifecycle and sessions.

    A cockpit session represents an active development environment
    with a specific workcell template, skill set, and knowledge base.
    """

    def __init__(
        self,
        repo_root: Path,
        cockpits_dir: Path | None = None,
        workcell_manager: WorkcellManager | None = None,
    ):
        self.repo_root = repo_root
        self.cockpits_dir = cockpits_dir or repo_root / "cockpits"
        self.user_cockpits_dir = repo_root / ".cyntra" / "cockpits"
        self.template_applicator = TemplateApplicator(repo_root)
        self.workcell_manager = workcell_manager

        # Active sessions (cockpit_id -> session_data)
        self._active_sessions: dict[str, dict] = {}

        # Ensure directories exist
        self.cockpits_dir.mkdir(parents=True, exist_ok=True)
        self.user_cockpits_dir.mkdir(parents=True, exist_ok=True)

    def list_cockpits(self) -> list[Cockpit]:
        """List all available cockpits (built-in + user)."""
        cockpits = []

        # Load from cockpits/ directory (built-in)
        if self.cockpits_dir.exists():
            for cockpit_dir in self.cockpits_dir.iterdir():
                if cockpit_dir.is_dir():
                    cockpit_file = cockpit_dir / "cockpit.yaml"
                    if cockpit_file.exists():
                        try:
                            cockpits.append(Cockpit.from_yaml(cockpit_file))
                        except Exception as e:
                            logger.warning(
                                "Failed to load cockpit",
                                path=str(cockpit_file),
                                error=str(e),
                            )

        # Load from .cyntra/cockpits/ (user-defined)
        if self.user_cockpits_dir.exists():
            for cockpit_dir in self.user_cockpits_dir.iterdir():
                if cockpit_dir.is_dir():
                    cockpit_file = cockpit_dir / "cockpit.yaml"
                    if cockpit_file.exists():
                        try:
                            cockpits.append(Cockpit.from_yaml(cockpit_file))
                        except Exception as e:
                            logger.warning(
                                "Failed to load user cockpit",
                                path=str(cockpit_file),
                                error=str(e),
                            )

        return cockpits

    def get_cockpit(self, cockpit_id: str) -> Cockpit | None:
        """Get a cockpit by ID."""
        # Check built-in cockpits first
        builtin_path = self.cockpits_dir / cockpit_id / "cockpit.yaml"
        if builtin_path.exists():
            return Cockpit.from_yaml(builtin_path)

        # Check user cockpits
        user_path = self.user_cockpits_dir / cockpit_id / "cockpit.yaml"
        if user_path.exists():
            return Cockpit.from_yaml(user_path)

        # Check registry for programmatic cockpits
        from cyntra.domain.cockpit.registry import BUILTIN_COCKPITS

        if cockpit_id in BUILTIN_COCKPITS:
            return BUILTIN_COCKPITS[cockpit_id]

        return None

    def resolve_cockpit(self, cockpit: Cockpit) -> Cockpit:
        """
        Resolve a cockpit with inheritance and path expansion.

        Returns a new cockpit with all inheritance resolved.
        """
        config = cockpit.config

        # Handle inheritance
        if config.extends:
            parent = self.get_cockpit(config.extends)
            if parent:
                config = self._merge_configs(parent.config, config)

        # Resolve knowledge paths
        knowledge_paths = []
        for path_str in config.knowledge.paths:
            path = Path(path_str)
            if not path.is_absolute():
                path = self.repo_root / path
            if path.exists():
                knowledge_paths.append(path)

        # Resolve skill paths
        skill_paths = []
        for path_str in config.skills.custom_paths:
            path = Path(path_str)
            if not path.is_absolute():
                path = self.repo_root / path
            if path.exists():
                skill_paths.append(path)

        return Cockpit(
            config=config,
            source_path=cockpit.source_path,
            knowledge_paths=knowledge_paths,
            skill_paths=skill_paths,
        )

    def _merge_configs(
        self, parent: CockpitConfig, child: CockpitConfig
    ) -> CockpitConfig:
        """Merge child config with parent, child overrides."""
        return CockpitConfig(
            id=child.id,
            name=child.name,
            description=child.description or parent.description,
            version=child.version,
            workcell_template=child.workcell_template or parent.workcell_template,
            skills=SkillConfig(
                core=list(set(parent.skills.core + child.skills.core)),
                optional=list(set(parent.skills.optional + child.skills.optional)),
                disabled=child.skills.disabled,  # Child overrides completely
                custom_paths=parent.skills.custom_paths + child.skills.custom_paths,
            ),
            knowledge=KnowledgeConfig(
                paths=parent.knowledge.paths + child.knowledge.paths
                if child.knowledge.inherit
                else child.knowledge.paths,
                inherit=child.knowledge.inherit,
                max_tokens=child.knowledge.max_tokens,
                priorities={**parent.knowledge.priorities, **child.knowledge.priorities},
            ),
            routing=RoutingConfig(
                default_toolchain=child.routing.default_toolchain
                or parent.routing.default_toolchain,
                toolchain_preferences={
                    **parent.routing.toolchain_preferences,
                    **child.routing.toolchain_preferences,
                },
                speculation_enabled=child.routing.speculation_enabled,
                speculation_threshold=child.routing.speculation_threshold,
                max_concurrent=child.routing.max_concurrent,
            ),
            resources=ResourcesConfig(
                gpu_pool=child.resources.gpu_pool or parent.resources.gpu_pool,
                gpu_share=child.resources.gpu_share
                if child.resources.gpu_share is not None
                else parent.resources.gpu_share,
                max_concurrent=child.resources.max_concurrent
                if child.resources.max_concurrent is not None
                else parent.resources.max_concurrent,
                max_gpu_hours_per_day=child.resources.max_gpu_hours_per_day
                if child.resources.max_gpu_hours_per_day is not None
                else parent.resources.max_gpu_hours_per_day,
                priority=child.resources.priority
                if child.resources.priority is not None
                else parent.resources.priority,
                gpu_backends=child.resources.gpu_backends
                if child.resources.gpu_backends
                else parent.resources.gpu_backends,
                gpu_backend_policy=child.resources.gpu_backend_policy
                or parent.resources.gpu_backend_policy,
            ),
            ui=child.ui if child.ui.type != UIType.NONE else parent.ui,
            extends=None,  # Already resolved
            tags=list(set(parent.tags + child.tags)),
            author=child.author or parent.author,
            repository=child.repository or parent.repository,
        )

    def enter(self, cockpit_id: str, issue_id: str | None = None) -> Cockpit:
        """
        Enter a cockpit session.

        Creates a workcell using the cockpit's template and returns
        the resolved cockpit with an active session.
        """
        cockpit = self.get_cockpit(cockpit_id)
        if not cockpit:
            raise ValueError(f"Cockpit not found: {cockpit_id}")

        # Resolve inheritance and paths
        cockpit = self.resolve_cockpit(cockpit)

        # Generate session ID
        session_id = f"sess_{cockpit_id}_{datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:6]}"

        # Create workcell if manager available
        workcell_path = None
        if self.workcell_manager and issue_id:
            workcell_path = self.workcell_manager.create(
                issue_id=issue_id,
                template=cockpit.config.workcell_template,
            )

        # Update cockpit state
        cockpit.session_id = session_id
        cockpit.active_workcell = workcell_path

        # Track session
        self._active_sessions[cockpit_id] = {
            "session_id": session_id,
            "cockpit_id": cockpit_id,
            "started": datetime.utcnow().isoformat(),
            "workcell_path": str(workcell_path) if workcell_path else None,
            "issue_id": issue_id,
        }

        logger.info(
            "Entered cockpit",
            cockpit_id=cockpit_id,
            session_id=session_id,
            template=cockpit.config.workcell_template,
            workcell=str(workcell_path) if workcell_path else None,
        )

        return cockpit

    def exit(self, cockpit_id: str, cleanup_workcell: bool = True) -> None:
        """
        Exit a cockpit session.

        Optionally cleans up the associated workcell.
        """
        if cockpit_id not in self._active_sessions:
            logger.warning("No active session for cockpit", cockpit_id=cockpit_id)
            return

        session = self._active_sessions.pop(cockpit_id)

        # Cleanup workcell if requested
        if cleanup_workcell and session.get("workcell_path") and self.workcell_manager:
            workcell_path = Path(session["workcell_path"])
            if workcell_path.exists():
                self.workcell_manager.cleanup(workcell_path)

        logger.info(
            "Exited cockpit",
            cockpit_id=cockpit_id,
            session_id=session["session_id"],
            cleaned_up=cleanup_workcell,
        )

    def fork(
        self,
        source_id: str,
        new_id: str,
        new_name: str | None = None,
        modifications: dict | None = None,
    ) -> Cockpit:
        """
        Fork an existing cockpit to create a customized version.

        The new cockpit is saved to .cyntra/cockpits/ for user customization.
        """
        source = self.get_cockpit(source_id)
        if not source:
            raise ValueError(f"Source cockpit not found: {source_id}")

        # Create new config based on source
        new_config = CockpitConfig(
            id=new_id,
            name=new_name or f"{source.config.name} (Fork)",
            description=f"Forked from {source_id}",
            version="1.0.0",
            workcell_template=source.config.workcell_template,
            skills=source.config.skills,
            knowledge=source.config.knowledge,
            routing=source.config.routing,
            ui=source.config.ui,
            extends=source_id,  # Inherit from source
            tags=source.config.tags + ["forked"],
        )

        # Apply modifications if provided
        if modifications:
            if "workcell_template" in modifications:
                new_config.workcell_template = modifications["workcell_template"]
            if "default_toolchain" in modifications:
                new_config.routing.default_toolchain = modifications["default_toolchain"]
            if "skills" in modifications:
                if "core" in modifications["skills"]:
                    new_config.skills.core = modifications["skills"]["core"]
                if "disabled" in modifications["skills"]:
                    new_config.skills.disabled = modifications["skills"]["disabled"]

        # Create cockpit directory
        cockpit_dir = self.user_cockpits_dir / new_id
        cockpit_dir.mkdir(parents=True, exist_ok=True)

        # Create new cockpit
        new_cockpit = Cockpit(config=new_config, source_path=cockpit_dir / "cockpit.yaml")

        # Save to file
        with open(new_cockpit.source_path, "w", encoding="utf-8") as f:
            f.write(new_cockpit.to_yaml())

        # Copy any additional files from source (learned_context, custom skills)
        if source.source_path and source.source_path.parent.exists():
            source_dir = source.source_path.parent
            for subdir in ["learned_context", "skills"]:
                src = source_dir / subdir
                dst = cockpit_dir / subdir
                if src.exists() and src.is_dir():
                    shutil.copytree(src, dst, dirs_exist_ok=True)

        logger.info(
            "Forked cockpit",
            source_id=source_id,
            new_id=new_id,
            path=str(cockpit_dir),
        )

        return new_cockpit

    def delete(self, cockpit_id: str, force: bool = False) -> bool:
        """
        Delete a user-defined cockpit.

        Built-in cockpits cannot be deleted.
        """
        # Check if it's a user cockpit
        user_path = self.user_cockpits_dir / cockpit_id
        if not user_path.exists():
            if (self.cockpits_dir / cockpit_id).exists():
                raise ValueError(f"Cannot delete built-in cockpit: {cockpit_id}")
            return False

        # Check for active sessions
        if cockpit_id in self._active_sessions and not force:
            raise ValueError(f"Cockpit has active session: {cockpit_id}")

        # Exit session if force
        if cockpit_id in self._active_sessions:
            self.exit(cockpit_id)

        # Delete directory
        shutil.rmtree(user_path)

        logger.info("Deleted cockpit", cockpit_id=cockpit_id)
        return True

    def get_session(self, cockpit_id: str) -> dict | None:
        """Get active session for a cockpit."""
        return self._active_sessions.get(cockpit_id)

    def list_active_sessions(self) -> list[dict]:
        """List all active cockpit sessions."""
        return list(self._active_sessions.values())

    def get_context_for_agent(self, cockpit: Cockpit) -> dict:
        """
        Get context to inject into an agent working in this cockpit.

        Returns a dict with:
        - skills: list of available skill IDs
        - knowledge_paths: paths to inject
        - routing: toolchain preferences
        - claude_md: additional CLAUDE.md content
        """
        return {
            "cockpit_id": cockpit.id,
            "cockpit_name": cockpit.name,
            "skills": cockpit.get_available_skills(),
            "knowledge_paths": [str(p) for p in cockpit.knowledge_paths],
            "routing": {
                "default_toolchain": cockpit.config.routing.default_toolchain,
                "preferences": cockpit.config.routing.toolchain_preferences,
            },
            "workcell_template": cockpit.config.workcell_template,
        }
