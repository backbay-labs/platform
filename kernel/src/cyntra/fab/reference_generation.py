"""Reference generation - re-exports from canonical location."""

from cyntra.fab.domain.generators.reference import (
    ComfyUIWorkflow,
    GenerationConfig,
    GenerationResult,
    build_ip_adapter_workflow,
)

__all__ = [
    "ComfyUIWorkflow",
    "GenerationConfig",
    "GenerationResult",
    "build_ip_adapter_workflow",
]
