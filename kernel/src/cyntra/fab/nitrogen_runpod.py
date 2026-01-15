"""NitroGen RunPod Manager - re-exports from canonical location."""

from cyntra.fab.adapters.runpod.nitrogen import (
    NitroGenEndpoint,
    NitroGenPodConfig,
    NitroGenRunPodManager,
)

# Re-export RunPod classes for backward-compatible patching in tests
from cyntra.fab.adapters.runpod.manager import (
    PodStatus,
    RunPodAPIError,
    RunPodConfig,
    RunPodError,
    RunPodManager,
    TunnelInfo,
)

__all__ = [
    "NitroGenEndpoint",
    "NitroGenPodConfig",
    "NitroGenRunPodManager",
    # RunPod classes (for patching)
    "PodStatus",
    "RunPodAPIError",
    "RunPodConfig",
    "RunPodError",
    "RunPodManager",
    "TunnelInfo",
]
