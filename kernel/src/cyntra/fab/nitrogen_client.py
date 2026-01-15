"""NitroGen Client - re-exports from canonical location."""

# Re-export socket for backward-compatible patching in tests
import socket  # noqa: F401

from cyntra.fab.adapters.nitrogen.client import (
    ConnectionMetrics,
    ConnectionState,
    GamepadAction,
    NitroGenClient,
    NitroGenConnectionError,
    NitroGenError,
    NitroGenServerError,
    NitroGenTimeoutError,
    PlaytestMetrics,
    RetryConfig,
    run_playtest,
)

__all__ = [
    "ConnectionMetrics",
    "ConnectionState",
    "GamepadAction",
    "NitroGenClient",
    "NitroGenConnectionError",
    "NitroGenError",
    "NitroGenServerError",
    "NitroGenTimeoutError",
    "PlaytestMetrics",
    "RetryConfig",
    "run_playtest",
]
