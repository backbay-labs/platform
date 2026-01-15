"""
Universe Generation Schema.

Defines the structure for universe templates and generated universes.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Literal


class BugType(str, Enum):
    """Types of bugs that can be injected."""

    NULL_POINTER = "null_pointer"
    TYPE_MISMATCH = "type_mismatch"
    MISSING_IMPORT = "missing_import"
    OFF_BY_ONE = "off_by_one"
    RACE_CONDITION = "race_condition"
    SQL_INJECTION = "sql_injection"
    MEMORY_LEAK = "memory_leak"
    UNHANDLED_EXCEPTION = "unhandled_exception"
    INFINITE_LOOP = "infinite_loop"
    INCORRECT_LOGIC = "incorrect_logic"


class FieldType(str, Enum):
    """Types of fields for generated models."""

    STRING = "str"
    INT = "int"
    FLOAT = "float"
    BOOL = "bool"
    DATETIME = "datetime"
    OPTIONAL_STRING = "Optional[str]"
    OPTIONAL_INT = "Optional[int]"
    LIST_STRING = "list[str]"
    LIST_INT = "list[int]"
    UUID = "uuid"


@dataclass
class DirectorySpec:
    """Specification for a directory in the template."""

    path: str
    description: str = ""


@dataclass
class FileSpec:
    """Specification for a file in the template."""

    path: str
    template: str | None = None  # Jinja2 template name
    content: str | None = None  # Static content
    description: str = ""


@dataclass
class RangeConfig:
    """Configuration for a numeric range."""

    min: int
    max: int


@dataclass
class EndpointConfig:
    """Configuration for generating API endpoints."""

    count: RangeConfig = field(default_factory=lambda: RangeConfig(min=5, max=15))
    types: list[str] = field(default_factory=lambda: ["get", "post", "put", "delete"])
    include_auth: bool = True
    include_validation: bool = True


@dataclass
class ModelFieldConfig:
    """Configuration for a model field."""

    name: str
    type: FieldType
    optional: bool = False
    default: Any = None


@dataclass
class ModelConfig:
    """Configuration for generating data models."""

    count: RangeConfig = field(default_factory=lambda: RangeConfig(min=3, max=8))
    fields_per_model: RangeConfig = field(default_factory=lambda: RangeConfig(min=3, max=10))
    field_types: list[FieldType] = field(
        default_factory=lambda: [
            FieldType.STRING,
            FieldType.INT,
            FieldType.FLOAT,
            FieldType.BOOL,
            FieldType.DATETIME,
            FieldType.OPTIONAL_STRING,
        ]
    )
    include_relationships: bool = True


@dataclass
class BugProbability:
    """Probability configuration for a bug type."""

    type: BugType
    probability: float  # 0.0 to 1.0


@dataclass
class BugConfig:
    """Configuration for bug injection."""

    count: RangeConfig = field(default_factory=lambda: RangeConfig(min=2, max=5))
    types: list[BugProbability] = field(default_factory=list)
    exclude_files: list[str] = field(default_factory=list)  # Glob patterns


@dataclass
class GitHistoryConfig:
    """Configuration for generating git history."""

    commits: RangeConfig = field(default_factory=lambda: RangeConfig(min=20, max=100))
    authors: RangeConfig = field(default_factory=lambda: RangeConfig(min=2, max=5))
    branch_probability: float = 0.3
    include_merge_commits: bool = True
    date_range_days: int = 90


@dataclass
class GenerationConfig:
    """Complete generation configuration."""

    endpoints: EndpointConfig = field(default_factory=EndpointConfig)
    models: ModelConfig = field(default_factory=ModelConfig)
    bugs: BugConfig = field(default_factory=BugConfig)
    git_history: GitHistoryConfig = field(default_factory=GitHistoryConfig)

    # Additional generation options
    include_tests: bool = True
    include_ci: bool = True
    include_docker: bool = False
    include_docs: bool = True


@dataclass
class UniverseTemplate:
    """Complete universe template definition."""

    # Identity
    id: str
    name: str
    description: str = ""
    version: str = "1.0.0"

    # Language/framework
    language: Literal["python", "typescript", "go", "rust"] = "python"
    framework: str | None = None  # e.g., "fastapi", "express", "gin"

    # Structure
    directories: list[DirectorySpec] = field(default_factory=list)
    files: list[FileSpec] = field(default_factory=list)

    # Generation
    generation: GenerationConfig = field(default_factory=GenerationConfig)

    # Dependencies
    dependencies: dict[str, str] = field(default_factory=dict)
    dev_dependencies: dict[str, str] = field(default_factory=dict)


@dataclass
class InjectedBug:
    """Record of an injected bug."""

    id: str
    type: BugType
    file: str
    line: int
    original_code: str
    buggy_code: str
    description: str
    hint: str | None = None


@dataclass
class GeneratedModel:
    """Record of a generated model."""

    name: str
    file: str
    fields: list[ModelFieldConfig]


@dataclass
class GeneratedEndpoint:
    """Record of a generated endpoint."""

    method: str
    path: str
    file: str
    handler: str
    model: str | None = None


@dataclass
class Universe:
    """A generated universe (synthetic codebase)."""

    # Identity
    id: str
    template_id: str
    seed: int

    # Location
    workspace: Path

    # Generation metadata
    injected_bugs: list[InjectedBug] = field(default_factory=list)
    generated_models: list[GeneratedModel] = field(default_factory=list)
    generated_endpoints: list[GeneratedEndpoint] = field(default_factory=list)

    # Statistics
    file_count: int = 0
    line_count: int = 0
    commit_count: int = 0

    # Additional metadata
    metadata: dict[str, Any] = field(default_factory=dict)
