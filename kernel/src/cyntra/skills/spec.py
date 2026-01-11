from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, field_validator

SKILL_NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class SkillInputSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    type: str
    description: str = ""
    required: bool = False
    default: Any | None = None
    enum: list[Any] | None = None


class SkillOutputSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    type: str
    description: str = ""


class SkillImplementationSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["python"] = "python"
    path: str


class SkillExampleSpec(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str | None = None
    description: str | None = None
    inputs: dict[str, Any] | None = None
    outputs: dict[str, Any] | None = None
    expected_outputs: dict[str, Any] | None = None


class SkillDisclosureLevelSpec(BaseModel):
    """Progressive disclosure level configuration."""

    model_config = ConfigDict(extra="allow")

    description: str
    context: str | None = None
    max_iterations: int | None = None
    fast_iterations: int | None = None
    review_depth: str | None = None
    exploration_depth: str | None = None
    critique_rounds: int | None = None


class SkillDisclosureSpec(BaseModel):
    """Progressive disclosure configuration for skills."""

    model_config = ConfigDict(extra="forbid")

    level_1: SkillDisclosureLevelSpec | None = None
    level_2: SkillDisclosureLevelSpec | None = None
    level_3: SkillDisclosureLevelSpec | None = None


class SkillWorkflowPhaseSpec(BaseModel):
    """Workflow phase definition for multi-phase skills."""

    model_config = ConfigDict(extra="allow")

    name: str
    instructions: str | None = None
    outputs: dict[str, str] | list[str] | None = None
    model: str | None = None


class SkillWorkflowSpec(BaseModel):
    """Workflow specification with named phases."""

    model_config = ConfigDict(extra="allow")

    # Allow arbitrary phase names
    def __init__(self, **data: Any) -> None:
        super().__init__(**data)
        for key, value in data.items():
            if isinstance(value, dict):
                setattr(self, key, SkillWorkflowPhaseSpec.model_validate(value))


class SkillImplementationExtendedSpec(BaseModel):
    """Extended implementation spec supporting prompts and two-stage workflows."""

    model_config = ConfigDict(extra="allow")

    type: Literal["python", "prompt", "two_stage"] = "python"
    path: str | None = None
    model_preference: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    system_context: str | None = None
    stage_1: dict[str, Any] | None = None
    stage_2: dict[str, Any] | None = None


class SkillPredicateSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    predicate: str
    args: list[str] = Field(default_factory=list)
    when: str | None = None


class SkillCallEdgeSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skill_id: str
    condition: str | None = None


class SkillMaturitySpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    successes: int = 0
    failures: int = 0

    @field_validator("successes", "failures")
    @classmethod
    def _non_negative(cls, value: int) -> int:
        if value < 0:
            raise ValueError("must be >= 0")
        return value


class SkillLineageSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    created_from: str | None = None
    refactored_at: str | None = None
    parent_version: str | None = None


class SkillSpec(BaseModel):
    """
    Canonical representation of a Cyntra skill YAML spec.

    This is a superset of the existing schema, with optional PSN extensions.
    Supports progressive disclosure via the `disclosure` field.
    """

    model_config = ConfigDict(extra="forbid")

    # Core fields
    name: str
    version: str
    description: str
    category: str
    priority: str
    phase: str | int | None = None

    # Optional scheduling metadata (sleeptime)
    trigger: dict[str, Any] | None = None
    state: dict[str, Any] | None = None

    # Progressive disclosure (optional, inspired by superpowers)
    disclosure: SkillDisclosureSpec | None = None
    workflow: dict[str, Any] | None = None  # Flexible workflow phases
    integration: dict[str, Any] | None = None  # Integration notes

    # Interface
    inputs: list[SkillInputSpec]
    outputs: list[SkillOutputSpec]
    examples: list[SkillExampleSpec] | None = None
    implementation: SkillImplementationSpec | SkillImplementationExtendedSpec

    # PSN extensions (optional)
    preconditions: list[SkillPredicateSpec] | None = None
    postconditions: list[SkillPredicateSpec] | None = None
    calls: list[SkillCallEdgeSpec] | None = None
    maturity: SkillMaturitySpec | None = None
    lineage: SkillLineageSpec | None = None

    @field_validator("name")
    @classmethod
    def _validate_name(cls, value: str) -> str:
        if not SKILL_NAME_RE.match(value):
            raise ValueError("must be kebab-case (e.g. quality-gate-runner)")
        return value

    @field_validator("phase")
    @classmethod
    def _normalize_phase(cls, value: str | int | None) -> str | None:
        if value is None:
            return None
        return str(value)

    @property
    def skill_id(self) -> str:
        return f"{self.category}:{self.name}"


def load_skill_spec(yaml_path: Path) -> SkillSpec:
    data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"Invalid skill YAML (expected object): {yaml_path}")
    return SkillSpec.model_validate(data)
