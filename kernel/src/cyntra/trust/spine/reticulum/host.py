"""Reticulum host abstraction.

Reticulum is not a mandatory dependency of this repo. This module provides:
- An in-process host (used for tests and demos)
- A placeholder for an RNS-backed host (when Reticulum is installed)
"""

from __future__ import annotations

import asyncio
import logging
import secrets
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Optional, Protocol

logger = logging.getLogger(__name__)


class ReticulumHost(Protocol):
    @property
    def is_available(self) -> bool: ...

    @property
    def address(self) -> str: ...

    async def start(self) -> None: ...
    async def stop(self) -> None: ...

    async def send(self, to: str, payload: bytes) -> None: ...

    def on_message(self, handler: Callable[[bytes, str], Awaitable[None]]) -> None: ...


@dataclass
class ReticulumHostConfig:
    """Transport config (v0.1).

    `mode`:
    - "inproc": in-process simulation (tests/demos)
    - "reticulum": real Reticulum via `RNS` (not implemented in this repo yet)
    """

    mode: str = "inproc"
    address: str | None = None
    peers: list[str] = field(default_factory=list)


class InProcessReticulumBus:
    """A simple in-process router keyed by `address`."""

    def __init__(self) -> None:
        self._hosts: dict[str, "InProcessReticulumHost"] = {}
        self._lock = asyncio.Lock()

    async def register(self, host: "InProcessReticulumHost") -> None:
        async with self._lock:
            self._hosts[host.address] = host

    async def unregister(self, host: "InProcessReticulumHost") -> None:
        async with self._lock:
            self._hosts.pop(host.address, None)

    async def deliver(self, sender: str, to: str, payload: bytes) -> None:
        async with self._lock:
            recipient = self._hosts.get(to)
        if recipient is None:
            logger.debug("Inproc drop: unknown peer %s", to)
            return
        await recipient._deliver(payload=payload, sender=sender)


_INPROC_BUS = InProcessReticulumBus()


class InProcessReticulumHost:
    def __init__(self, config: ReticulumHostConfig):
        self.config = config
        self._address = config.address or f"inproc_{secrets.token_hex(8)}"
        self._handler: Optional[Callable[[bytes, str], Awaitable[None]]] = None
        self._running = False

    @property
    def is_available(self) -> bool:
        return True

    @property
    def address(self) -> str:
        return self._address

    def on_message(self, handler: Callable[[bytes, str], Awaitable[None]]) -> None:
        self._handler = handler

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        await _INPROC_BUS.register(self)

    async def stop(self) -> None:
        if not self._running:
            return
        self._running = False
        await _INPROC_BUS.unregister(self)

    async def send(self, to: str, payload: bytes) -> None:
        await _INPROC_BUS.deliver(sender=self.address, to=to, payload=payload)

    async def _deliver(self, payload: bytes, sender: str) -> None:
        if not self._handler:
            return
        await self._handler(payload, sender)


class RNSDataPlaneHost:
    """Placeholder for a real Reticulum-backed host.

    The Reticulum dependency is not shipped in this repo. When `RNS` is installed,
    we still prefer to keep transport details isolated behind this abstraction.
    """

    def __init__(self, config: ReticulumHostConfig):
        self.config = config
        self._handler: Optional[Callable[[bytes, str], Awaitable[None]]] = None
        self._running = False
        self._address = config.address or "reticulum_unconfigured"

    @property
    def is_available(self) -> bool:
        try:
            import RNS  # noqa: F401
            return True
        except Exception:
            return False

    @property
    def address(self) -> str:
        return self._address

    def on_message(self, handler: Callable[[bytes, str], Awaitable[None]]) -> None:
        self._handler = handler

    async def start(self) -> None:
        raise RuntimeError(
            "Reticulum (RNS) transport is not implemented in this repo yet. "
            "Install Reticulum and implement RNSDataPlaneHost, or run with --mode inproc."
        )

    async def stop(self) -> None:
        self._running = False

    async def send(self, to: str, payload: bytes) -> None:
        raise RuntimeError("RNS transport not implemented")


def create_host(config: ReticulumHostConfig) -> ReticulumHost:
    if config.mode == "inproc":
        return InProcessReticulumHost(config)
    if config.mode == "reticulum":
        return RNSDataPlaneHost(config)
    raise ValueError(f"Unknown reticulum host mode: {config.mode}")

