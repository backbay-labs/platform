"""
Metrics WebSocket Server - Real-time playtest metrics streaming.

Provides a WebSocket server for the desktop app to:
- Stream live loop metrics (coverage, training loss, episode count)
- Control the loop (start, stop, pause, resume)
- Browse collected episodes

Protocol:
    Client → Server:
        {"type": "subscribe", "channel": "metrics"}
        {"type": "command", "action": "pause" | "resume" | "stop"}
        {"type": "query", "what": "episodes" | "config"}

    Server → Client:
        {"type": "metrics", "data": {...}}
        {"type": "state_change", "state": "collecting" | "training" | ...}
        {"type": "episode", "data": {...}}
        {"type": "response", "to": "query", "data": {...}}
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

import structlog

if TYPE_CHECKING:
    from cyntra.eval.playtest.autonomous_loop import AutonomousPlaytestLoop

logger = structlog.get_logger(__name__)

# Suppress noisy websockets handshake errors (e.g., from health checks, nc probes)
# These are expected when non-WebSocket clients connect briefly
logging.getLogger("websockets.server").setLevel(logging.ERROR)


@dataclass
class MetricsSubscription:
    """Subscription to metrics updates."""

    client_id: str
    channels: set[str] = field(default_factory=set)
    connected_at: float = field(default_factory=time.time)
    last_activity: float = field(default_factory=time.time)


class MetricsWebSocketServer:
    """WebSocket server for real-time playtest metrics."""

    def __init__(
        self,
        host: str = "127.0.0.1",
        port: int = 8765,
        loop_ref: AutonomousPlaytestLoop | None = None,
    ):
        """
        Initialize metrics server.

        Args:
            host: Host to bind to
            port: Port to listen on
            loop_ref: Reference to the playtest loop (can be set later)
        """
        self.host = host
        self.port = port
        self.loop_ref = loop_ref

        self._clients: dict[str, MetricsSubscription] = {}
        self._websockets: dict[str, Any] = {}  # websocket connections
        self._running = False
        self._server = None
        self._client_counter = 0

        # Callbacks for loop control
        self._on_pause: Callable[[], None] | None = None
        self._on_resume: Callable[[], None] | None = None
        self._on_stop: Callable[[], None] | None = None

    def set_loop(self, loop: AutonomousPlaytestLoop) -> None:
        """Set the loop reference."""
        self.loop_ref = loop

    def set_callbacks(
        self,
        on_pause: Callable[[], None] | None = None,
        on_resume: Callable[[], None] | None = None,
        on_stop: Callable[[], None] | None = None,
    ) -> None:
        """Set control callbacks."""
        self._on_pause = on_pause
        self._on_resume = on_resume
        self._on_stop = on_stop

    async def start(self) -> None:
        """Start the WebSocket server."""
        try:
            import websockets
        except ImportError:
            logger.warning("websockets package not installed, metrics server disabled")
            return

        self._running = True

        self._server = await websockets.serve(
            self._handle_client,
            self.host,
            self.port,
        )

        logger.info(
            "Metrics WebSocket server started",
            host=self.host,
            port=self.port,
        )

    async def stop(self) -> None:
        """Stop the server."""
        self._running = False

        if self._server:
            self._server.close()
            await self._server.wait_closed()
            self._server = None

        # Close all client connections
        for ws in list(self._websockets.values()):
            await ws.close()

        self._clients.clear()
        self._websockets.clear()

        logger.info("Metrics WebSocket server stopped")

    async def _handle_client(self, websocket, path: str) -> None:
        """Handle a client connection."""
        self._client_counter += 1
        client_id = f"client_{self._client_counter}"

        self._clients[client_id] = MetricsSubscription(client_id=client_id)
        self._websockets[client_id] = websocket

        logger.info("Client connected", client_id=client_id)

        try:
            async for message in websocket:
                await self._handle_message(client_id, message)
        except Exception as e:
            logger.warning("Client disconnected", client_id=client_id, error=str(e))
        finally:
            self._clients.pop(client_id, None)
            self._websockets.pop(client_id, None)
            logger.info("Client removed", client_id=client_id)

    async def _handle_message(self, client_id: str, message: str) -> None:
        """Handle a message from a client."""
        try:
            data = json.loads(message)
        except json.JSONDecodeError:
            await self._send_error(client_id, "Invalid JSON")
            return

        msg_type = data.get("type")
        subscription = self._clients.get(client_id)

        if subscription:
            subscription.last_activity = time.time()

        if msg_type == "subscribe":
            await self._handle_subscribe(client_id, data)
        elif msg_type == "unsubscribe":
            await self._handle_unsubscribe(client_id, data)
        elif msg_type == "command":
            await self._handle_command(client_id, data)
        elif msg_type == "query":
            await self._handle_query(client_id, data)
        elif msg_type == "ping":
            await self._send(client_id, {"type": "pong"})
        else:
            await self._send_error(client_id, f"Unknown message type: {msg_type}")

    async def _handle_subscribe(self, client_id: str, data: dict) -> None:
        """Handle subscription request."""
        channel = data.get("channel", "metrics")
        subscription = self._clients.get(client_id)

        if subscription:
            subscription.channels.add(channel)
            await self._send(
                client_id,
                {
                    "type": "subscribed",
                    "channel": channel,
                },
            )

            # Send current state immediately
            if channel == "metrics" and self.loop_ref:
                await self._send_metrics(client_id)
            elif channel == "state" and self.loop_ref:
                await self._send_state(client_id)

    async def _handle_unsubscribe(self, client_id: str, data: dict) -> None:
        """Handle unsubscription request."""
        channel = data.get("channel")
        subscription = self._clients.get(client_id)

        if subscription and channel in subscription.channels:
            subscription.channels.remove(channel)
            await self._send(
                client_id,
                {
                    "type": "unsubscribed",
                    "channel": channel,
                },
            )

    async def _handle_command(self, client_id: str, data: dict) -> None:
        """Handle control command."""
        action = data.get("action")

        if action == "pause":
            if self._on_pause:
                self._on_pause()
            await self._send(client_id, {"type": "command_ack", "action": "pause"})
        elif action == "resume":
            if self._on_resume:
                self._on_resume()
            await self._send(client_id, {"type": "command_ack", "action": "resume"})
        elif action == "stop":
            if self._on_stop:
                self._on_stop()
            await self._send(client_id, {"type": "command_ack", "action": "stop"})
        else:
            await self._send_error(client_id, f"Unknown action: {action}")

    async def _handle_query(self, client_id: str, data: dict) -> None:
        """Handle query request."""
        what = data.get("what")

        if what == "episodes":
            await self._send_episodes_list(client_id)
        elif what == "config":
            await self._send_config(client_id)
        elif what == "metrics":
            await self._send_metrics(client_id)
        elif what == "coverage_map":
            await self._send_coverage_map(client_id)
        else:
            await self._send_error(client_id, f"Unknown query: {what}")

    async def _send(self, client_id: str, data: dict) -> None:
        """Send message to a client."""
        ws = self._websockets.get(client_id)
        if ws:
            try:
                await ws.send(json.dumps(data))
            except Exception as e:
                logger.warning("Failed to send to client", client_id=client_id, error=str(e))

    async def _send_error(self, client_id: str, error: str) -> None:
        """Send error message to a client."""
        await self._send(client_id, {"type": "error", "message": error})

    async def _send_metrics(self, client_id: str) -> None:
        """Send current metrics to a client."""
        if not self.loop_ref:
            await self._send(client_id, {"type": "metrics", "data": None})
            return

        metrics = self.loop_ref.metrics.to_dict()
        await self._send(client_id, {"type": "metrics", "data": metrics})

    async def _send_state(self, client_id: str) -> None:
        """Send current state to a client."""
        if not self.loop_ref:
            await self._send(client_id, {"type": "state", "state": "disconnected"})
            return

        await self._send(
            client_id,
            {
                "type": "state",
                "state": self.loop_ref.state.value,
            },
        )

    async def _send_episodes_list(self, client_id: str) -> None:
        """Send list of collected episodes."""
        if not self.loop_ref or not self.loop_ref.config.datasets_dir:
            await self._send(client_id, {"type": "response", "to": "episodes", "data": []})
            return

        episodes_dir = self.loop_ref.config.world_dir / ".cyntra" / "playtest" / "episodes"
        episodes = []

        if episodes_dir.exists():
            for ep_dir in sorted(episodes_dir.iterdir(), reverse=True)[:50]:  # Last 50
                if ep_dir.is_dir():
                    metadata_path = ep_dir / "metadata.json"
                    if metadata_path.exists():
                        try:
                            with open(metadata_path) as f:
                                metadata = json.load(f)
                            episodes.append(
                                {
                                    "id": ep_dir.name,
                                    "path": str(ep_dir),
                                    **metadata,
                                }
                            )
                        except Exception:
                            episodes.append(
                                {
                                    "id": ep_dir.name,
                                    "path": str(ep_dir),
                                }
                            )

        await self._send(client_id, {"type": "response", "to": "episodes", "data": episodes})

    async def _send_config(self, client_id: str) -> None:
        """Send current loop configuration."""
        if not self.loop_ref:
            await self._send(client_id, {"type": "response", "to": "config", "data": None})
            return

        config = self.loop_ref.config
        await self._send(
            client_id,
            {
                "type": "response",
                "to": "config",
                "data": {
                    "world_dir": str(config.world_dir),
                    "episodes_per_batch": config.episodes_per_batch,
                    "episode_duration_s": config.episode_duration_s,
                    "train_after_episodes": config.train_after_episodes,
                    "max_cycles": config.max_cycles,
                    "capture_fps": config.capture_fps,
                    "capture_resolution": config.capture_resolution,
                },
            },
        )

    async def _send_coverage_map(self, client_id: str) -> None:
        """Send coverage map data."""
        if not self.loop_ref:
            await self._send(client_id, {"type": "response", "to": "coverage_map", "data": None})
            return

        # Get coverage from packager if available
        coverage_data = {}
        if hasattr(self.loop_ref, "_packager") and self.loop_ref._packager:
            tracker = self.loop_ref._packager.coverage_tracker
            coverage_data = tracker.to_dict()

        await self._send(
            client_id,
            {
                "type": "response",
                "to": "coverage_map",
                "data": coverage_data,
            },
        )

    async def broadcast_metrics(self) -> None:
        """Broadcast metrics to all subscribed clients."""
        if not self.loop_ref:
            return

        metrics = self.loop_ref.metrics.to_dict()
        message = {"type": "metrics", "data": metrics}

        for client_id, subscription in list(self._clients.items()):
            if "metrics" in subscription.channels:
                await self._send(client_id, message)

    async def broadcast_state_change(self, new_state: str) -> None:
        """Broadcast state change to all subscribed clients."""
        message = {"type": "state_change", "state": new_state}

        for client_id, subscription in list(self._clients.items()):
            if "state" in subscription.channels:
                await self._send(client_id, message)

    async def broadcast_episode_complete(self, episode_data: dict) -> None:
        """Broadcast episode completion to subscribed clients."""
        message = {"type": "episode_complete", "data": episode_data}

        for client_id, subscription in list(self._clients.items()):
            if "episodes" in subscription.channels:
                await self._send(client_id, message)

    @property
    def client_count(self) -> int:
        """Number of connected clients."""
        return len(self._clients)

    @property
    def is_running(self) -> bool:
        """Whether the server is running."""
        return self._running


class MetricsBroadcaster:
    """Helper class for periodic metrics broadcasting."""

    def __init__(
        self,
        server: MetricsWebSocketServer,
        interval_s: float = 1.0,
    ):
        """
        Initialize broadcaster.

        Args:
            server: The WebSocket server
            interval_s: Broadcast interval in seconds
        """
        self.server = server
        self.interval_s = interval_s
        self._task: asyncio.Task | None = None
        self._running = False

    async def start(self) -> None:
        """Start periodic broadcasting."""
        self._running = True
        self._task = asyncio.create_task(self._broadcast_loop())

    async def stop(self) -> None:
        """Stop broadcasting."""
        self._running = False
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None

    async def _broadcast_loop(self) -> None:
        """Main broadcast loop."""
        while self._running:
            try:
                await self.server.broadcast_metrics()
                await asyncio.sleep(self.interval_s)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.warning("Broadcast error", error=str(e))
                await asyncio.sleep(self.interval_s)


# Convenience function for integration
def create_metrics_server(
    loop: AutonomousPlaytestLoop | None = None,
    host: str = "127.0.0.1",
    port: int = 8765,
) -> tuple[MetricsWebSocketServer, MetricsBroadcaster]:
    """
    Create metrics server with broadcaster.

    Args:
        loop: Playtest loop to monitor
        host: Host to bind to
        port: Port to listen on

    Returns:
        Tuple of (server, broadcaster)
    """
    server = MetricsWebSocketServer(host=host, port=port, loop_ref=loop)
    broadcaster = MetricsBroadcaster(server)
    return server, broadcaster
