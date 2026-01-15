"""Registry for stage executors."""

from __future__ import annotations

from .context import StageContext
from .executor import StageExecutor
from .result import StageResult
from .types import StageSpec


class StageTypeRegistry:
    """Registry for stage type executors."""

    def __init__(self) -> None:
        self._executors: dict[str, StageExecutor] = {}

    @property
    def registered_types(self) -> set[str]:
        return set(self._executors.keys())

    def register(self, executor: StageExecutor) -> None:
        self._executors[executor.stage_type] = executor

    def get_executor(self, stage_type: str) -> StageExecutor:
        if stage_type not in self._executors:
            raise ValueError(f"No executor registered for {stage_type}")
        return self._executors[stage_type]

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        executor = self.get_executor(spec.type)
        return await executor.execute(spec, context)
