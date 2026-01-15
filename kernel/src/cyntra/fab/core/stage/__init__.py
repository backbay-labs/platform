"""Stage abstraction for fab pipelines."""

from .context import StageContext
from .executor import StageExecutor
from .result import StageError, StageResult
from .registry import StageTypeRegistry
from .types import BUILTIN_STAGE_TYPES, StageSpec, StageType, validate_stage_type

__all__ = [
    "BUILTIN_STAGE_TYPES",
    "StageContext",
    "StageError",
    "StageExecutor",
    "StageResult",
    "StageSpec",
    "StageType",
    "StageTypeRegistry",
    "validate_stage_type",
]
