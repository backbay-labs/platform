"""GameVLA Bridge Server - re-exports from canonical location."""

from cyntra.fab.adapters.gamevla.bridge import (
    BridgeMetrics,
    BridgeState,
    GameVLABridge,
    GodotSession,
    MockPolicyState,
    main,
    run_bridge,
)

__all__ = [
    "BridgeMetrics",
    "BridgeState",
    "GameVLABridge",
    "GodotSession",
    "MockPolicyState",
    "main",
    "run_bridge",
]

if __name__ == "__main__":
    main()
