"""Stage executor protocol."""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from .context import StageContext
from .result import StageResult
from .types import StageSpec


@runtime_checkable
class StageExecutor(Protocol):
    """Protocol for stage executors."""

    stage_type: str

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        """Execute a stage and return results."""
        ...

    def validate_spec(self, spec: StageSpec) -> list[str]:
        """Validate stage specification, return errors."""
        ...
