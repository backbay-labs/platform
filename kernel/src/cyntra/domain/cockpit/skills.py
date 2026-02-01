"""
Skill Loader - Manages skill network for cockpits.

Handles:
- Loading skills from registry
- Validating skill availability
- Resolving skill dependencies
- Skill bundle expansion
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog
import yaml

from cyntra.domain.cockpit.schema_v2 import (
    CustomSkillDef,
    SkillBundle,
    SkillRef,
    SkillsConfig,
    SkillType,
)

logger = structlog.get_logger()


@dataclass
class SkillDefinition:
    """Full skill definition."""

    id: str
    name: str = ""
    description: str = ""
    version: str = "1.0.0"
    type: SkillType = SkillType.PROMPT

    # For prompt skills
    prompt: str = ""

    # For tool skills
    tool_type: str = ""  # bash, python, http
    tool_command: str = ""

    # For agent skills
    agent_type: str = ""
    agent_model: str = ""

    # Dependencies
    required_skills: list[str] = field(default_factory=list)
    required_tools: list[str] = field(default_factory=list)
    required_secrets: list[str] = field(default_factory=list)

    # Inputs/outputs
    inputs: list[dict] = field(default_factory=list)
    outputs: list[dict] = field(default_factory=list)

    # Configuration
    default_config: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_yaml(cls, path: Path) -> SkillDefinition:
        """Load skill from YAML file."""
        with open(path, encoding="utf-8") as f:
            data = yaml.safe_load(f)

        return cls(
            id=data.get("id", path.stem),
            name=data.get("name", ""),
            description=data.get("description", ""),
            version=data.get("version", "1.0.0"),
            type=SkillType(data.get("type", "prompt")),
            prompt=data.get("prompt", ""),
            tool_type=data.get("tool", {}).get("type", ""),
            tool_command=data.get("tool", {}).get("command", ""),
            agent_type=data.get("agent", {}).get("type", ""),
            agent_model=data.get("agent", {}).get("model", ""),
            required_skills=data.get("dependencies", {}).get("skills", []),
            required_tools=data.get("dependencies", {}).get("tools", []),
            required_secrets=data.get("dependencies", {}).get("secrets", []),
            inputs=data.get("inputs", []),
            outputs=data.get("outputs", []),
            default_config=data.get("config", {}),
        )


@dataclass
class LoadedSkill:
    """A skill loaded and configured for use."""

    definition: SkillDefinition
    config: dict[str, Any] = field(default_factory=dict)
    enabled: bool = True
    source: str = "registry"  # registry, custom, builtin


@dataclass
class SkillNetwork:
    """Complete skill network for a cockpit."""

    skills: dict[str, LoadedSkill] = field(default_factory=dict)
    bundles: dict[str, list[str]] = field(default_factory=dict)

    # Validation state
    missing_skills: list[str] = field(default_factory=list)
    missing_dependencies: dict[str, list[str]] = field(default_factory=dict)

    def get_skill(self, skill_id: str) -> LoadedSkill | None:
        """Get a loaded skill by ID."""
        return self.skills.get(skill_id)

    def get_enabled_skills(self) -> list[LoadedSkill]:
        """Get all enabled skills."""
        return [s for s in self.skills.values() if s.enabled]

    def get_skill_ids(self) -> list[str]:
        """Get all skill IDs."""
        return list(self.skills.keys())

    def is_valid(self) -> bool:
        """Check if network is fully valid."""
        return not self.missing_skills and not self.missing_dependencies


# Built-in skill definitions (simplified versions)
BUILTIN_SKILLS: dict[str, SkillDefinition] = {
    "fab-gate-evaluator": SkillDefinition(
        id="fab-gate-evaluator",
        name="Fab Gate Evaluator",
        description="Run quality gates on 3D assets",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-gate --config {gate_config} --asset {asset_path}",
        required_tools=["python"],
        default_config={"default_gate": "godot_integration_v001"},
    ),
    "blender-deterministic-render": SkillDefinition(
        id="blender-deterministic-render",
        name="Blender Deterministic Render",
        description="CPU-only Blender rendering with fixed seeds",
        type=SkillType.TOOL,
        tool_type="bash",
        tool_command="blender -b {blend_file} -o {output} -f 1",
        required_tools=["blender"],
        default_config={"cpu_only": True, "seed": 42},
    ),
    "godot-integration-validator": SkillDefinition(
        id="godot-integration-validator",
        name="Godot Integration Validator",
        description="Validate Godot marker compliance",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-godot --asset {asset_path}",
        required_tools=["python"],
        default_config={"strict_markers": True},
    ),
    "lookdev-render-harness": SkillDefinition(
        id="lookdev-render-harness",
        name="Lookdev Render Harness",
        description="Multi-view lookdev rendering",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-render --asset {asset} --lookdev {lookdev_scene}",
        required_tools=["python", "blender"],
        default_config={"resolution": [1024, 1024]},
    ),
    "asset-proof-packager": SkillDefinition(
        id="asset-proof-packager",
        name="Asset Proof Packager",
        description="Bundle asset proofs with renders and critics",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-proof --asset {asset} --output {output_dir}",
        required_tools=["python"],
    ),
    "sverchok-scaffold-generator": SkillDefinition(
        id="sverchok-scaffold-generator",
        name="Sverchok Scaffold Generator",
        description="Generate procedural geometry with Sverchok",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="blender -b --python {script}",
        required_tools=["blender"],
    ),
    "material-library-sampler": SkillDefinition(
        id="material-library-sampler",
        name="Material Library Sampler",
        description="Sample materials from library with deterministic selection",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-material --library {library} --seed {seed}",
        required_tools=["python"],
    ),
    "multi-signal-critic": SkillDefinition(
        id="multi-signal-critic",
        name="Multi-Signal Critic",
        description="Aggregate multiple critic scores",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-critics --critics {critics} --renders {renders_dir}",
        required_tools=["python"],
        default_config={"critics": ["geometry", "material"]},
    ),
    "asset-repair-playbook": SkillDefinition(
        id="asset-repair-playbook",
        name="Asset Repair Playbook",
        description="Generate repair instructions for failed assets",
        type=SkillType.PROMPT,
        prompt="Analyze the gate failure and generate repair instructions...",
    ),
    "deterministic-world-builder": SkillDefinition(
        id="deterministic-world-builder",
        name="Deterministic World Builder",
        description="Build reproducible worlds with SHA manifests",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="fab-world --config {world_config} --seed {seed}",
        required_tools=["python"],
    ),
    "systematic-debugging": SkillDefinition(
        id="systematic-debugging",
        name="Systematic Debugging",
        description="4-phase structured debugging workflow",
        type=SkillType.PROMPT,
        prompt="Follow the 4-phase debugging workflow: OBSERVE, HYPOTHESIZE, TEST, FIX...",
    ),
    "quality-gate-runner": SkillDefinition(
        id="quality-gate-runner",
        name="Quality Gate Runner",
        description="Run pytest/mypy/ruff gates",
        type=SkillType.TOOL,
        tool_type="bash",
        tool_command="pytest {test_path} && mypy {src_path} && ruff check {src_path}",
        required_tools=["python"],
    ),
    "find-tests": SkillDefinition(
        id="find-tests",
        name="Find Tests",
        description="Find tests related to source files",
        type=SkillType.TOOL,
        tool_type="python",
        tool_command="find-tests --source {source_file}",
        required_tools=["python"],
    ),
    "check-coverage": SkillDefinition(
        id="check-coverage",
        name="Check Coverage",
        description="Analyze test coverage and identify gaps",
        type=SkillType.TOOL,
        tool_type="bash",
        tool_command="pytest --cov={src_path} --cov-report=term-missing",
        required_tools=["python"],
    ),
    "web-research": SkillDefinition(
        id="web-research",
        name="Web Research",
        description="Comprehensive web research on a topic",
        type=SkillType.AGENT,
        agent_type="web-researcher",
        agent_model="haiku",
    ),
    "firecrawl-search": SkillDefinition(
        id="firecrawl-search",
        name="Firecrawl Search",
        description="Web search with content scraping",
        type=SkillType.TOOL,
        tool_type="http",
        tool_command="POST https://api.firecrawl.dev/search",
        required_secrets=["FIRECRAWL_API_KEY"],
    ),
    "firecrawl-scrape": SkillDefinition(
        id="firecrawl-scrape",
        name="Firecrawl Scrape",
        description="Scrape a single URL",
        type=SkillType.TOOL,
        tool_type="http",
        tool_command="POST https://api.firecrawl.dev/scrape",
        required_secrets=["FIRECRAWL_API_KEY"],
    ),
    "firecrawl-crawl": SkillDefinition(
        id="firecrawl-crawl",
        name="Firecrawl Crawl",
        description="Recursively crawl a website",
        type=SkillType.TOOL,
        tool_type="http",
        tool_command="POST https://api.firecrawl.dev/crawl",
        required_secrets=["FIRECRAWL_API_KEY"],
    ),
    "firecrawl-extract": SkillDefinition(
        id="firecrawl-extract",
        name="Firecrawl Extract",
        description="Extract structured data from URLs",
        type=SkillType.TOOL,
        tool_type="http",
        tool_command="POST https://api.firecrawl.dev/extract",
        required_secrets=["FIRECRAWL_API_KEY"],
    ),
}


class SkillLoader:
    """
    Loads and validates skill networks for cockpits.
    """

    def __init__(self, repo_root: Path, skills_dir: Path | None = None):
        self.repo_root = repo_root
        self.skills_dir = skills_dir or repo_root / "skills"
        self._custom_skills: dict[str, SkillDefinition] = {}

    def load(self, config: SkillsConfig) -> SkillNetwork:
        """
        Load skill network from configuration.

        Returns a SkillNetwork with all skills loaded and validated.
        """
        network = SkillNetwork()

        # Load custom skills first
        for custom in config.custom:
            self._load_custom_skill(custom, network)

        # Load core skills
        for skill_ref in config.core:
            self._load_skill(skill_ref, network, required=True)

        # Load optional skills
        for skill_ref in config.optional:
            self._load_skill(skill_ref, network, required=False)

        # Expand bundles
        for bundle in config.bundles:
            self._expand_bundle(bundle, network)

        # Validate dependencies
        self._validate_dependencies(network)

        logger.info(
            "skill_network_loaded",
            total_skills=len(network.skills),
            enabled_skills=len(network.get_enabled_skills()),
            missing=len(network.missing_skills),
            bundles=len(network.bundles),
        )

        return network

    def _load_skill(
        self,
        ref: SkillRef,
        network: SkillNetwork,
        required: bool = True,
    ) -> None:
        """Load a single skill from reference."""
        skill_id = ref.id

        # Check if already loaded
        if skill_id in network.skills:
            # Update config if provided
            if ref.config:
                network.skills[skill_id].config.update(ref.config)
            network.skills[skill_id].enabled = ref.enabled
            return

        # Try to find skill definition
        definition = self._find_skill_definition(skill_id)

        if definition is None:
            if required:
                network.missing_skills.append(skill_id)
                logger.warning("skill_not_found", skill_id=skill_id)
            return

        # Merge configs
        merged_config = {**definition.default_config, **ref.config}

        # Create loaded skill
        loaded = LoadedSkill(
            definition=definition,
            config=merged_config,
            enabled=ref.enabled,
            source="builtin" if skill_id in BUILTIN_SKILLS else "custom",
        )

        network.skills[skill_id] = loaded

        logger.debug(
            "skill_loaded",
            skill_id=skill_id,
            type=definition.type.value,
            enabled=ref.enabled,
        )

    def _find_skill_definition(self, skill_id: str) -> SkillDefinition | None:
        """Find skill definition from various sources."""
        # Check custom skills first
        if skill_id in self._custom_skills:
            return self._custom_skills[skill_id]

        # Check builtin skills
        if skill_id in BUILTIN_SKILLS:
            return BUILTIN_SKILLS[skill_id]

        # Try loading from skills directory
        skill_path = self.skills_dir / f"{skill_id}.yaml"
        if skill_path.exists():
            try:
                definition = SkillDefinition.from_yaml(skill_path)
                self._custom_skills[skill_id] = definition
                return definition
            except Exception as e:
                logger.error(
                    "skill_load_failed",
                    skill_id=skill_id,
                    path=str(skill_path),
                    error=str(e),
                )

        return None

    def _load_custom_skill(
        self, custom: CustomSkillDef, network: SkillNetwork
    ) -> None:
        """Load a custom skill from path."""
        skill_path = self.repo_root / custom.path
        if not skill_path.exists():
            logger.warning("custom_skill_not_found", path=custom.path)
            return

        try:
            definition = SkillDefinition.from_yaml(skill_path)
            self._custom_skills[definition.id] = definition

            # Load it
            ref = SkillRef(id=definition.id, enabled=True)
            self._load_skill(ref, network, required=True)
        except Exception as e:
            logger.error(
                "custom_skill_load_failed",
                path=custom.path,
                error=str(e),
            )

    def _expand_bundle(self, bundle: SkillBundle, network: SkillNetwork) -> None:
        """Expand a skill bundle into individual skills."""
        network.bundles[bundle.id] = bundle.skills

        for skill_id in bundle.skills:
            ref = SkillRef(id=skill_id, config=bundle.config, enabled=True)
            self._load_skill(ref, network, required=False)

    def _validate_dependencies(self, network: SkillNetwork) -> None:
        """Validate skill dependencies are met."""
        for skill_id, loaded in network.skills.items():
            if not loaded.enabled:
                continue

            missing = []

            # Check required skills
            for dep_skill in loaded.definition.required_skills:
                if dep_skill not in network.skills:
                    missing.append(f"skill:{dep_skill}")

            # Note: Tool and secret dependencies are checked at runtime
            if missing:
                network.missing_dependencies[skill_id] = missing

    def get_skill_summary(self, network: SkillNetwork) -> str:
        """Generate a summary of the skill network."""
        lines = ["# Skill Network Summary\n"]

        # Core skills
        core_skills = [
            s for s in network.skills.values() if s.enabled and s.source == "builtin"
        ]
        if core_skills:
            lines.append("## Core Skills")
            for skill in sorted(core_skills, key=lambda s: s.definition.id):
                lines.append(
                    f"- **{skill.definition.name}** ({skill.definition.id})"
                )
                lines.append(f"  {skill.definition.description}")

        # Custom skills
        custom_skills = [
            s for s in network.skills.values() if s.enabled and s.source == "custom"
        ]
        if custom_skills:
            lines.append("\n## Custom Skills")
            for skill in sorted(custom_skills, key=lambda s: s.definition.id):
                lines.append(
                    f"- **{skill.definition.name}** ({skill.definition.id})"
                )

        # Bundles
        if network.bundles:
            lines.append("\n## Skill Bundles")
            for bundle_id, skills in network.bundles.items():
                lines.append(f"- **{bundle_id}**: {', '.join(skills)}")

        # Validation issues
        if network.missing_skills:
            lines.append("\n## Missing Skills")
            for skill_id in network.missing_skills:
                lines.append(f"- {skill_id}")

        return "\n".join(lines)
