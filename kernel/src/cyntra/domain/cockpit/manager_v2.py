"""
Cockpit Manager V2 - Full-featured cockpit lifecycle management.

Manages the complete cockpit lifecycle:
1. Discovery - Find available cockpits
2. Validation - Run smoke tests
3. Activation - Enter cockpit session
4. Execution - Route tasks, inject knowledge
5. Deactivation - Exit and cleanup
"""

from __future__ import annotations

import json
import shutil
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any

import structlog
import yaml

from cyntra.core.topology.cycle import PolicySignals
from cyntra.core.topology.hsm_engine import HierarchicalStateMachine
from cyntra.core.topology.hsm_schema import StateContext, TransitionResult
from cyntra.domain.cockpit.hsm_bridge import (
    create_cockpit_hsm,
    get_hsm_status,
)
from cyntra.domain.cockpit.knowledge import InjectedKnowledge, KnowledgeInjector
from cyntra.domain.cockpit.routing import RoutingDecision, TaskContext, TaskRouter
from cyntra.domain.cockpit.schema_v2 import CockpitConfigV2
from cyntra.domain.cockpit.scope import ScopeApplicator, ScopeStats
from cyntra.domain.cockpit.skills import SkillLoader, SkillNetwork
from cyntra.domain.cockpit.testing import SmokeTestRunner, ValidationReport

if TYPE_CHECKING:
    from cyntra.core.workcell.manager import WorkcellManager

logger = structlog.get_logger()


@dataclass
class CockpitSession:
    """Active cockpit session state."""

    id: str
    cockpit_id: str
    started: datetime
    workcell_path: Path | None = None
    issue_id: str | None = None

    # Loaded components
    skill_network: SkillNetwork | None = None
    scope_stats: ScopeStats | None = None
    injected_knowledge: InjectedKnowledge | None = None

    # HSM Integration
    hsm: HierarchicalStateMachine | None = None
    context: StateContext | None = None

    # Runtime state
    tasks_completed: int = 0
    tokens_used: int = 0
    cost_usd: float = 0.0

    def to_dict(self) -> dict:
        """Convert to dictionary."""
        result = {
            "id": self.id,
            "cockpit_id": self.cockpit_id,
            "started": self.started.isoformat(),
            "workcell_path": str(self.workcell_path) if self.workcell_path else None,
            "issue_id": self.issue_id,
            "tasks_completed": self.tasks_completed,
            "tokens_used": self.tokens_used,
            "cost_usd": self.cost_usd,
        }
        if self.hsm:
            result["hsm_status"] = get_hsm_status(self.hsm)
        return result

    def step_task(self, signals: PolicySignals | None = None) -> TransitionResult | None:
        """
        Step the HSM forward.

        Args:
            signals: Policy signals for the step. If None, uses default signals.

        Returns:
            TransitionResult from the step, or None if no HSM is active.
        """
        if not self.hsm or not self.context:
            return None

        signals = signals or PolicySignals()
        return self.hsm.step(signals, self.context)

    def get_hsm_status(self) -> dict | None:
        """
        Get the current HSM status.

        Returns:
            Status dictionary or None if no HSM is active.
        """
        if not self.hsm:
            return None
        return get_hsm_status(self.hsm)

    def reset_hsm(self) -> None:
        """Reset the HSM to initial state."""
        if self.hsm:
            self.hsm.reset()


@dataclass
class CockpitContext:
    """Context for agent execution within a cockpit."""

    cockpit_id: str
    cockpit_name: str

    # Skills
    available_skills: list[str]
    skill_summary: str

    # Knowledge
    knowledge_context: str
    knowledge_tokens: int

    # Routing
    default_toolchain: str
    speculation_enabled: bool

    # Personality
    system_prompt_additions: str
    autonomy_level: str

    def to_agent_context(self) -> str:
        """Generate context string for agent injection."""
        lines = [
            f"# Cockpit: {self.cockpit_name}",
            "",
            "## Available Skills",
            ", ".join(self.available_skills[:10]),
            "",
            "## Injected Knowledge",
            self.knowledge_context[:2000] if self.knowledge_context else "(none)",
            "",
        ]

        if self.system_prompt_additions:
            lines.extend([
                "## Cockpit-Specific Instructions",
                self.system_prompt_additions,
            ])

        return "\n".join(lines)


class CockpitManagerV2:
    """
    Full-featured cockpit manager.

    Handles the complete lifecycle of cockpits including:
    - Discovery and loading
    - Validation with smoke tests
    - Session management
    - Task routing
    - Knowledge injection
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
        self.workcell_manager = workcell_manager

        # Components
        self.scope_applicator = ScopeApplicator(repo_root)
        self.skill_loader = SkillLoader(repo_root)
        self.knowledge_injector = KnowledgeInjector(repo_root)
        self.test_runner = SmokeTestRunner(repo_root)

        # Active sessions
        self._sessions: dict[str, CockpitSession] = {}

        # Loaded configs cache
        self._config_cache: dict[str, CockpitConfigV2] = {}

        # Ensure directories exist
        self.cockpits_dir.mkdir(parents=True, exist_ok=True)
        self.user_cockpits_dir.mkdir(parents=True, exist_ok=True)

    # =========================================================================
    # Discovery
    # =========================================================================

    def list_cockpits(self) -> list[CockpitConfigV2]:
        """List all available cockpits."""
        cockpits = []

        # Load from cockpits/ directory
        for cockpit_dir in self._find_cockpit_dirs(self.cockpits_dir):
            config = self._load_cockpit_config(cockpit_dir)
            if config:
                cockpits.append(config)

        # Load from .cyntra/cockpits/ (user cockpits)
        for cockpit_dir in self._find_cockpit_dirs(self.user_cockpits_dir):
            config = self._load_cockpit_config(cockpit_dir)
            if config:
                cockpits.append(config)

        return cockpits

    def _find_cockpit_dirs(self, base_dir: Path) -> list[Path]:
        """Find cockpit directories containing cockpit.yaml or cockpit-v2.yaml."""
        dirs = []
        if not base_dir.exists():
            return dirs

        for subdir in base_dir.iterdir():
            if subdir.is_dir():
                # Prefer v2 format
                if (subdir / "cockpit-v2.yaml").exists():
                    dirs.append(subdir)
                elif (subdir / "cockpit.yaml").exists():
                    dirs.append(subdir)

        return dirs

    def _load_cockpit_config(self, cockpit_dir: Path) -> CockpitConfigV2 | None:
        """Load cockpit configuration from directory."""
        # Prefer v2 format
        v2_path = cockpit_dir / "cockpit-v2.yaml"
        v1_path = cockpit_dir / "cockpit.yaml"

        config_path = v2_path if v2_path.exists() else v1_path

        if not config_path.exists():
            return None

        # Check cache
        cache_key = str(config_path)
        if cache_key in self._config_cache:
            return self._config_cache[cache_key]

        try:
            config = CockpitConfigV2.from_yaml(config_path)
            self._config_cache[cache_key] = config
            return config
        except Exception as e:
            logger.warning(
                "cockpit_load_failed",
                path=str(config_path),
                error=str(e),
            )
            return None

    def get_cockpit(self, cockpit_id: str) -> CockpitConfigV2 | None:
        """Get a cockpit by ID."""
        # Check built-in
        builtin_path = self.cockpits_dir / cockpit_id
        if builtin_path.exists():
            return self._load_cockpit_config(builtin_path)

        # Check user cockpits
        user_path = self.user_cockpits_dir / cockpit_id
        if user_path.exists():
            return self._load_cockpit_config(user_path)

        return None

    # =========================================================================
    # Validation
    # =========================================================================

    def validate(
        self,
        cockpit_id: str,
        include_benchmarks: bool = False,
    ) -> ValidationReport:
        """
        Validate a cockpit configuration.

        Runs smoke tests and optionally benchmarks.
        """
        config = self.get_cockpit(cockpit_id)
        if not config:
            return ValidationReport(
                cockpit_id=cockpit_id,
                passed=False,
                smoke_results=[],
            )

        return self.test_runner.run_all(config, include_benchmarks=include_benchmarks)

    # =========================================================================
    # Session Management
    # =========================================================================

    def enter(
        self,
        cockpit_id: str,
        issue_id: str | None = None,
        validate_first: bool = True,
    ) -> CockpitSession:
        """
        Enter a cockpit session.

        Creates a workcell, loads skills, injects knowledge.
        """
        config = self.get_cockpit(cockpit_id)
        if not config:
            raise ValueError(f"Cockpit not found: {cockpit_id}")

        # Optionally validate first
        if validate_first:
            report = self.validate(cockpit_id)
            if not report.passed:
                logger.warning(
                    "cockpit_validation_failed",
                    cockpit_id=cockpit_id,
                    smoke_failed=report.smoke_failed,
                )
                # Continue anyway, just warn

        # Generate session ID
        session_id = f"sess_{cockpit_id}_{datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:6]}"

        # Create session
        session = CockpitSession(
            id=session_id,
            cockpit_id=cockpit_id,
            started=datetime.utcnow(),
            issue_id=issue_id,
        )

        # Create workcell if manager available
        if self.workcell_manager and issue_id:
            # Use scope patterns as template hint
            workcell_path = self.workcell_manager.create(
                issue_id=issue_id,
                template=config.scope.include[0].split("/")[0] if config.scope.include else "full",
            )
            session.workcell_path = workcell_path

            # Apply scope to workcell
            session.scope_stats = self.scope_applicator.apply(
                workcell_path, config.scope
            )

        # Load skill network
        session.skill_network = self.skill_loader.load(config.skills)

        # Inject knowledge
        session.injected_knowledge = self.knowledge_injector.inject(config.knowledge)

        # Create HSM for the session
        task_id = issue_id or f"task_{session_id}"
        hsm, context = create_cockpit_hsm(
            cockpit=config,
            session=session,
            task_id=task_id,
            task_description=f"Task for cockpit {cockpit_id}",
            total_phases=1,  # Default to 1 phase, can be updated later
        )
        session.hsm = hsm
        session.context = context

        # Store session
        self._sessions[cockpit_id] = session

        logger.info(
            "cockpit_session_started",
            session_id=session_id,
            cockpit_id=cockpit_id,
            skills=len(session.skill_network.skills) if session.skill_network else 0,
            knowledge_tokens=session.injected_knowledge.total_tokens if session.injected_knowledge else 0,
            hsm_state=hsm.state_path,
        )

        return session

    def exit(
        self,
        cockpit_id: str,
        cleanup_workcell: bool = True,
    ) -> None:
        """Exit a cockpit session."""
        session = self._sessions.pop(cockpit_id, None)
        if not session:
            logger.warning("no_active_session", cockpit_id=cockpit_id)
            return

        # Reset HSM
        if session.hsm:
            session.reset_hsm()

        # Cleanup workcell
        if cleanup_workcell and session.workcell_path and self.workcell_manager:
            if session.workcell_path.exists():
                self.workcell_manager.cleanup(session.workcell_path)

        # Get final HSM state for logging
        final_hsm_state = session.hsm.state_path if session.hsm else None

        logger.info(
            "cockpit_session_ended",
            session_id=session.id,
            cockpit_id=cockpit_id,
            tasks_completed=session.tasks_completed,
            tokens_used=session.tokens_used,
            final_hsm_state=final_hsm_state,
        )

    def get_session(self, cockpit_id: str) -> CockpitSession | None:
        """Get active session for a cockpit."""
        return self._sessions.get(cockpit_id)

    def list_sessions(self) -> list[CockpitSession]:
        """List all active sessions."""
        return list(self._sessions.values())

    def step_task(
        self,
        cockpit_id: str,
        signals: PolicySignals | None = None,
    ) -> TransitionResult | None:
        """
        Step the HSM for a cockpit session.

        Args:
            cockpit_id: ID of the cockpit
            signals: Policy signals for the step

        Returns:
            TransitionResult from the step, or None if no session/HSM.
        """
        session = self._sessions.get(cockpit_id)
        if not session:
            logger.warning("no_active_session_for_step", cockpit_id=cockpit_id)
            return None

        result = session.step_task(signals)

        if result and result.success:
            logger.debug(
                "hsm_step",
                cockpit_id=cockpit_id,
                from_state=result.from_state.name if result.from_state else None,
                to_state=result.to_state.name if result.to_state else None,
                transition=result.transition_name,
            )

        return result

    def get_hsm_status(self, cockpit_id: str) -> dict | None:
        """
        Get HSM status for a cockpit session.

        Args:
            cockpit_id: ID of the cockpit

        Returns:
            Status dictionary or None if no session.
        """
        session = self._sessions.get(cockpit_id)
        if not session:
            return None
        return session.get_hsm_status()

    # =========================================================================
    # Task Routing
    # =========================================================================

    def route_task(
        self,
        cockpit_id: str,
        task: TaskContext,
    ) -> RoutingDecision:
        """Route a task through the cockpit's routing rules."""
        config = self.get_cockpit(cockpit_id)
        if not config:
            # Return default routing
            return RoutingDecision()

        router = TaskRouter(config.routing)
        return router.route(task)

    # =========================================================================
    # Context Generation
    # =========================================================================

    def get_context(self, cockpit_id: str) -> CockpitContext | None:
        """Get context for agent execution in this cockpit."""
        config = self.get_cockpit(cockpit_id)
        if not config:
            return None

        session = self._sessions.get(cockpit_id)

        # Get skills
        if session and session.skill_network:
            skills = session.skill_network.get_skill_ids()
            skill_summary = self.skill_loader.get_skill_summary(session.skill_network)
        else:
            skill_network = self.skill_loader.load(config.skills)
            skills = skill_network.get_skill_ids()
            skill_summary = self.skill_loader.get_skill_summary(skill_network)

        # Get knowledge
        if session and session.injected_knowledge:
            knowledge_context = session.injected_knowledge.to_context()
            knowledge_tokens = session.injected_knowledge.total_tokens
        else:
            injected = self.knowledge_injector.inject(config.knowledge)
            knowledge_context = injected.to_context()
            knowledge_tokens = injected.total_tokens

        return CockpitContext(
            cockpit_id=config.id,
            cockpit_name=config.name,
            available_skills=skills,
            skill_summary=skill_summary,
            knowledge_context=knowledge_context,
            knowledge_tokens=knowledge_tokens,
            default_toolchain=config.routing.default_toolchain,
            speculation_enabled=config.routing.speculation.enabled,
            system_prompt_additions=config.personality.system_prompt_additions,
            autonomy_level=config.personality.autonomy.value,
        )

    # =========================================================================
    # Fork / Customize
    # =========================================================================

    def fork(
        self,
        source_id: str,
        new_id: str,
        new_name: str | None = None,
    ) -> CockpitConfigV2:
        """Fork a cockpit to create a customized version."""
        source = self.get_cockpit(source_id)
        if not source:
            raise ValueError(f"Source cockpit not found: {source_id}")

        # Create new config
        new_config = CockpitConfigV2.from_dict({
            "id": new_id,
            "name": new_name or f"{source.name} (Fork)",
            "description": f"Forked from {source_id}",
            "version": "1.0.0",
            "extends": source_id,
            # Copy key settings
            "scope": {
                "mode": source.scope.mode.value,
                "include": source.scope.include,
                "exclude": source.scope.exclude,
            },
            "skills": {
                "core": [{"id": s.id} for s in source.skills.core],
                "optional": [{"id": s.id} for s in source.skills.optional],
            },
            "routing": {
                "default_toolchain": source.routing.default_toolchain,
            },
            "metadata": {
                "tags": source.metadata.tags + ["forked"],
            },
        })

        # Create directory
        cockpit_dir = self.user_cockpits_dir / new_id
        cockpit_dir.mkdir(parents=True, exist_ok=True)

        # Write config
        config_path = cockpit_dir / "cockpit-v2.yaml"
        with open(config_path, "w") as f:
            yaml.dump(new_config.to_dict(), f, default_flow_style=False)

        # Clear cache
        self._config_cache.pop(str(config_path), None)

        logger.info(
            "cockpit_forked",
            source_id=source_id,
            new_id=new_id,
            path=str(cockpit_dir),
        )

        return new_config

    def delete(self, cockpit_id: str, force: bool = False) -> bool:
        """Delete a user-defined cockpit."""
        # Only allow deleting user cockpits
        user_path = self.user_cockpits_dir / cockpit_id
        if not user_path.exists():
            builtin_path = self.cockpits_dir / cockpit_id
            if builtin_path.exists():
                raise ValueError(f"Cannot delete built-in cockpit: {cockpit_id}")
            return False

        # Check for active sessions
        if cockpit_id in self._sessions and not force:
            raise ValueError(f"Cockpit has active session: {cockpit_id}")

        # Exit session if force
        if cockpit_id in self._sessions:
            self.exit(cockpit_id)

        # Delete directory
        shutil.rmtree(user_path)

        # Clear cache
        for key in list(self._config_cache.keys()):
            if cockpit_id in key:
                del self._config_cache[key]

        logger.info("cockpit_deleted", cockpit_id=cockpit_id)
        return True

    # =========================================================================
    # Utilities
    # =========================================================================

    def preview_scope(self, cockpit_id: str) -> list[str]:
        """Preview files that would be visible in cockpit scope."""
        config = self.get_cockpit(cockpit_id)
        if not config:
            return []

        return self.scope_applicator.preview(config.scope)

    def estimate_tokens(self, cockpit_id: str) -> dict[str, int]:
        """Estimate token usage for a cockpit."""
        config = self.get_cockpit(cockpit_id)
        if not config:
            return {}

        scope_tokens = self.scope_applicator.estimate_tokens(config.scope)
        knowledge_tokens = config.knowledge.total_budget

        return {
            "scope_estimate": scope_tokens,
            "knowledge_budget": knowledge_tokens,
            "total_estimate": scope_tokens + knowledge_tokens,
        }
