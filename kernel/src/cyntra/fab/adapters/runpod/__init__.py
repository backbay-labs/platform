"""RunPod adapter package.

Provides RunPod GPU pod management for various ML inference servers:
- manager: Core RunPod API and SSH tunnel management
- gen3r: Gen3R video-to-3D reconstruction
- nitrogen: NitroGen H100 inference
- realm: Realm asset generation (SDXL, Trellis, TripoSR)
- worldplay: WorldPlay video generation
"""

from .manager import (
    PodPort,
    PodStatus,
    RunPodAPIError,
    RunPodAuthError,
    RunPodConfig,
    RunPodError,
    RunPodManager,
    TunnelInfo,
)
from .worker_pool import WorkerPool

from .gen3r import (
    Gen3REndpoint,
    Gen3RPodConfig,
    Gen3RRunPodManager,
)
from .nitrogen import (
    NitroGenEndpoint,
    NitroGenPodConfig,
    NitroGenRunPodManager,
)
from .realm import (
    RealmEndpoint,
    RealmPodConfig,
    RealmRunPodManager,
)
from .worldplay import (
    WorldPlayEndpoint,
    WorldPlayPodConfig,
    WorldPlayRunPodManager,
)

__all__ = [
    # Manager
    "PodPort",
    "PodStatus",
    "RunPodAPIError",
    "RunPodAuthError",
    "RunPodConfig",
    "RunPodError",
    "RunPodManager",
    "TunnelInfo",
    "WorkerPool",
    # Gen3R
    "Gen3REndpoint",
    "Gen3RPodConfig",
    "Gen3RRunPodManager",
    # Nitrogen
    "NitroGenEndpoint",
    "NitroGenPodConfig",
    "NitroGenRunPodManager",
    # Realm
    "RealmEndpoint",
    "RealmPodConfig",
    "RealmRunPodManager",
    # WorldPlay
    "WorldPlayEndpoint",
    "WorldPlayPodConfig",
    "WorldPlayRunPodManager",
]
