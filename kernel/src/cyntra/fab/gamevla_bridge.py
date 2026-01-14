"""
GameVLA Bridge Server - Bridges Godot TCP/JSON to NitroGen ZMQ/Pickle.

This server runs locally (e.g., on your Mac) and:
1. Accepts TCP connections from Godot's FabPlaytest.gd (port 8765)
2. Translates requests to ZMQ format for NitroGen server (port 5555)
3. Converts action format between the two protocols

Architecture:
    Godot (TCP/JSON) → Bridge (local) → SSH Tunnel → NitroGen (ZMQ/Pickle on RunPod)

Usage:
    # With existing SSH tunnel to RunPod:
    python -m cyntra.fab.gamevla_bridge --nitrogen-host localhost --nitrogen-port 5555

    # Auto-spin-up RunPod pod:
    python -m cyntra.fab.gamevla_bridge --auto-runpod

    # Mock mode for testing without GPU:
    python -m cyntra.fab.gamevla_bridge --mock
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import struct
import time
import zlib
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any

import numpy as np
import structlog

logger = structlog.get_logger(__name__)


class BridgeState(Enum):
    """Bridge connection state."""
    STARTING = "starting"
    CONNECTING_NITROGEN = "connecting_nitrogen"
    READY = "ready"
    DEGRADED = "degraded"
    SHUTDOWN = "shutdown"


@dataclass
class BridgeMetrics:
    """Metrics for monitoring."""
    godot_connections: int = 0
    frames_received: int = 0
    frames_forwarded: int = 0
    actions_returned: int = 0
    errors: int = 0
    total_latency_ms: float = 0.0
    start_time: float = field(default_factory=time.time)

    @property
    def avg_latency_ms(self) -> float:
        if self.actions_returned == 0:
            return 0.0
        return self.total_latency_ms / self.actions_returned

    @property
    def uptime_seconds(self) -> float:
        return time.time() - self.start_time


@dataclass
class GodotSession:
    """Active Godot client session."""
    reader: asyncio.StreamReader
    writer: asyncio.StreamWriter
    episode_id: str = ""
    goal: str = ""
    frame_count: int = 0
    connected_at: datetime = field(default_factory=datetime.now)
    last_frame_at: float = field(default_factory=time.time)
    mock_state: "MockPolicyState | None" = None


@dataclass
class MockPolicyState:
    """State for the built-in mock policy (no NitroGen required)."""

    rng: np.random.Generator
    last_player_pos: np.ndarray | None = None
    stuck_steps: int = 0
    unstuck_steps: int = 0
    turn_sign: float = 1.0
    strafe_sign: float = 1.0


class GameVLABridge:
    """
    Bridge server between Godot and NitroGen.

    Handles protocol translation:
    - Godot sends: [4B header_len][JSON header][4B image_len][PNG bytes]
    - NitroGen expects: pickle({type: "predict", image: PIL.Image})
    - NitroGen returns: pickle({status: "ok", pred: {j_left, j_right, buttons}})
    - Bridge returns to Godot: [4B len][JSON {type: "action", action: {...}}]
    """

    def __init__(
        self,
        godot_host: str = "0.0.0.0",
        godot_port: int = 8765,
        nitrogen_host: str = "localhost",
        nitrogen_port: int = 5555,
        mock_mode: bool = False,
        action_chunk_size: int = 4,
    ):
        self.godot_host = godot_host
        self.godot_port = godot_port
        self.nitrogen_host = nitrogen_host
        self.nitrogen_port = nitrogen_port
        self.mock_mode = mock_mode
        self.action_chunk_size = action_chunk_size

        self.state = BridgeState.STARTING
        self.metrics = BridgeMetrics()

        self._server: asyncio.Server | None = None
        self._sessions: dict[str, GodotSession] = {}
        self._nitrogen_client: Any = None
        self._shutdown_event = asyncio.Event()

    async def start(self) -> None:
        """Start the bridge server."""
        logger.info(
            "Starting GameVLA Bridge",
            godot_port=self.godot_port,
            nitrogen=f"{self.nitrogen_host}:{self.nitrogen_port}",
            mock_mode=self.mock_mode,
        )

        # Connect to NitroGen (unless mock mode)
        if not self.mock_mode:
            self.state = BridgeState.CONNECTING_NITROGEN
            await self._connect_nitrogen()
        else:
            logger.info("Running in MOCK mode - no NitroGen connection")

        # Start TCP server for Godot
        self._server = await asyncio.start_server(
            self._handle_godot_connection,
            self.godot_host,
            self.godot_port,
        )

        self.state = BridgeState.READY

        addrs = ", ".join(str(sock.getsockname()) for sock in self._server.sockets)
        logger.info(f"Bridge ready, listening on {addrs}")
        print()
        print("=" * 60)
        print(f"GameVLA Bridge Server")
        print(f"  Godot clients: {self.godot_host}:{self.godot_port}")
        print(f"  NitroGen:      {self.nitrogen_host}:{self.nitrogen_port}")
        print(f"  Mode:          {'MOCK' if self.mock_mode else 'LIVE'}")
        print("=" * 60)
        print()

    async def serve_forever(self) -> None:
        """Run until shutdown."""
        if self._server is None:
            await self.start()

        async with self._server:
            await self._server.serve_forever()

    async def shutdown(self) -> None:
        """Graceful shutdown."""
        logger.info("Shutting down bridge...")
        self.state = BridgeState.SHUTDOWN
        self._shutdown_event.set()

        if self._server:
            self._server.close()
            await self._server.wait_closed()

        # Close all Godot sessions
        for session in list(self._sessions.values()):
            session.writer.close()
            await session.writer.wait_closed()

        # Close NitroGen client
        if self._nitrogen_client:
            self._nitrogen_client.close()

        logger.info("Bridge shutdown complete")

    async def _connect_nitrogen(self) -> None:
        """Connect to NitroGen server."""
        from cyntra.fab.nitrogen_client import NitroGenClient, NitroGenConnectionError

        logger.info("Connecting to NitroGen server...")

        max_retries = 5
        for attempt in range(max_retries):
            try:
                self._nitrogen_client = NitroGenClient(
                    host=self.nitrogen_host,
                    port=self.nitrogen_port,
                    timeout_ms=30000,
                )
                # Test connection
                info = self._nitrogen_client.info()
                logger.info("Connected to NitroGen", info=info)
                return

            except NitroGenConnectionError as e:
                logger.warning(
                    "NitroGen connection failed",
                    attempt=attempt + 1,
                    max_retries=max_retries,
                    error=str(e),
                )
                if attempt < max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
                else:
                    logger.error("Failed to connect to NitroGen after retries")
                    # Fall back to mock mode
                    self.mock_mode = True
                    logger.warning("Falling back to MOCK mode")

    async def _handle_godot_connection(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
    ) -> None:
        """Handle a new Godot client connection."""
        addr = writer.get_extra_info("peername")
        session_id = f"{addr[0]}:{addr[1]}"

        logger.info("Godot client connected", addr=session_id)
        self.metrics.godot_connections += 1

        session = GodotSession(reader=reader, writer=writer)
        self._sessions[session_id] = session

        try:
            while not self._shutdown_event.is_set():
                try:
                    await self._handle_godot_message(session)
                except asyncio.IncompleteReadError:
                    logger.info("Godot client disconnected", addr=session_id)
                    break
                except ConnectionResetError:
                    logger.info("Godot connection reset", addr=session_id)
                    break
                except Exception as e:
                    logger.error("Error handling message", error=str(e))
                    self.metrics.errors += 1
                    # Send error response
                    await self._send_error(session, str(e))
                    break

        finally:
            del self._sessions[session_id]
            writer.close()
            await writer.wait_closed()
            logger.info(
                "Godot session ended",
                addr=session_id,
                frames=session.frame_count,
            )

    async def _handle_godot_message(self, session: GodotSession) -> None:
        """Handle a single message from Godot."""
        # Read header length (4 bytes). Godot's PackedByteArray.encode_u32 uses
        # little-endian, so the bridge must match.
        header_len_bytes = await session.reader.readexactly(4)
        header_len = struct.unpack("<I", header_len_bytes)[0]

        # Read header JSON
        header_bytes = await session.reader.readexactly(header_len)
        header = json.loads(header_bytes.decode("utf-8"))

        msg_type = header.get("type", "")

        if msg_type == "handshake":
            await self._handle_handshake(session, header)

        elif msg_type == "inference":
            # Read image length and data
            image_len_bytes = await session.reader.readexactly(4)
            image_len = struct.unpack("<I", image_len_bytes)[0]
            image_bytes = await session.reader.readexactly(image_len)

            await self._handle_inference(session, header, image_bytes)

        else:
            await self._send_error(session, f"Unknown message type: {msg_type}")

    async def _handle_handshake(self, session: GodotSession, header: dict) -> None:
        """Handle handshake from Godot."""
        session.episode_id = header.get("episode_id", "")
        session.goal = header.get("goal", "")
        capture_size = header.get("capture_size", [224, 224])

        logger.info(
            "Godot handshake",
            episode_id=session.episode_id,
            goal=session.goal,
            capture_size=capture_size,
        )

        # Reset NitroGen session
        if self._nitrogen_client and not self.mock_mode:
            try:
                self._nitrogen_client.reset()
            except Exception as e:
                logger.warning("Failed to reset NitroGen session", error=str(e))
        else:
            # Initialize per-session mock state so playtests are reproducible.
            seed_source = session.episode_id or f"{time.time_ns()}"
            seed = zlib.crc32(seed_source.encode("utf-8")) & 0xFFFFFFFF
            session.mock_state = MockPolicyState(rng=np.random.default_rng(seed))

        # Send acknowledgment
        response = {
            "type": "handshake_ack",
            "version": "1.0.0",
            "server": "gamevla_bridge",
            "nitrogen_connected": self._nitrogen_client is not None and not self.mock_mode,
            "mock_mode": self.mock_mode,
        }
        await self._send_json(session, response)

    async def _handle_inference(
        self,
        session: GodotSession,
        header: dict,
        image_bytes: bytes,
    ) -> None:
        """Handle inference request from Godot."""
        start_time = time.perf_counter()

        self.metrics.frames_received += 1
        session.frame_count += 1
        session.last_frame_at = time.time()

        frame_index = header.get("frame_index", 0)
        game_state = header.get("game_state", {})

        # Decode PNG to PIL Image
        from PIL import Image
        image = Image.open(io.BytesIO(image_bytes))

        # Get prediction
        if self.mock_mode:
            pred = self._mock_predict(session, frame_index, game_state)
        else:
            try:
                pred = self._nitrogen_client.predict(image)
                self.metrics.frames_forwarded += 1
            except Exception as e:
                logger.error("NitroGen prediction failed", error=str(e))
                self.metrics.errors += 1
                # Use mock prediction as fallback
                pred = self._mock_predict(session, frame_index, game_state)

        # Convert NitroGen output to simplified action format
        action, chunk = self._decode_action(pred)

        # Calculate latency
        latency_ms = (time.perf_counter() - start_time) * 1000
        self.metrics.total_latency_ms += latency_ms
        self.metrics.actions_returned += 1

        # Send response
        response = {
            "type": "action",
            "action": action,
            "chunk": chunk if len(chunk) > 1 else [],
            "confidence": action.get("confidence", 1.0),
            "latency_ms": latency_ms,
        }
        await self._send_json(session, response)

        # Log periodically
        if session.frame_count % 100 == 0:
            logger.info(
                "Processing frames",
                frame=session.frame_count,
                avg_latency_ms=self.metrics.avg_latency_ms,
            )

    def _decode_action(self, pred: dict) -> tuple[dict, list[dict]]:
        """
        Convert NitroGen prediction to simplified action format.

        NitroGen output:
            j_left: (T, 2) - left joystick [-1, 1]
            j_right: (T, 2) - right joystick [-1, 1]
            buttons: (T, 21) - button probabilities

        Simplified output:
            move_x, move_y: movement
            look_x, look_y: camera
            jump, interact, sprint, etc.
        """
        j_left = np.array(pred.get("j_left", [[0, 0]]))
        j_right = np.array(pred.get("j_right", [[0, 0]]))
        buttons = np.array(pred.get("buttons", [[0] * 21]))

        # Ensure arrays have proper shape
        if j_left.ndim == 1:
            j_left = j_left.reshape(1, -1)
        if j_right.ndim == 1:
            j_right = j_right.reshape(1, -1)
        if buttons.ndim == 1:
            buttons = buttons.reshape(1, -1)

        # Build action chunk
        chunk = []
        T = min(len(j_left), self.action_chunk_size)

        for t in range(T):
            action = {
                "move_x": float(j_left[t, 0]) if j_left.shape[1] > 0 else 0.0,
                "move_y": float(j_left[t, 1]) if j_left.shape[1] > 1 else 0.0,
                "look_x": float(j_right[t, 0]) if j_right.shape[1] > 0 else 0.0,
                "look_y": float(j_right[t, 1]) if j_right.shape[1] > 1 else 0.0,
                "jump": bool(buttons[t, 0] > 0.5) if buttons.shape[1] > 0 else False,
                "interact": bool(buttons[t, 2] > 0.5) if buttons.shape[1] > 2 else False,
                "use": bool(buttons[t, 3] > 0.5) if buttons.shape[1] > 3 else False,
                "attack": bool(buttons[t, 5] > 0.5) if buttons.shape[1] > 5 else False,
                "sprint": bool(buttons[t, 8] > 0.5) if buttons.shape[1] > 8 else False,
                "crouch": bool(buttons[t, 9] > 0.5) if buttons.shape[1] > 9 else False,
                "confidence": 1.0,
            }
            chunk.append(action)

        # First action is primary
        primary_action = chunk[0] if chunk else self._null_action()

        return primary_action, chunk

    def _mock_predict(self, session: GodotSession, frame_index: int, game_state: dict) -> dict:
        """Generate mock prediction for testing without GPU.

        This is a simple exploration policy with an "unstuck" heuristic driven
        by `game_state.player_position` to keep playtests moving in environments
        with obstacles.
        """

        mock_state = session.mock_state
        if mock_state is None:
            seed_source = session.episode_id or f"{time.time_ns()}"
            seed = zlib.crc32(seed_source.encode("utf-8")) & 0xFFFFFFFF
            mock_state = MockPolicyState(rng=np.random.default_rng(seed))
            session.mock_state = mock_state

        player_pos = game_state.get("player_position")
        player_vel = game_state.get("velocity")
        pos = None
        vel_mag = 0.0
        if isinstance(player_pos, (list, tuple)) and len(player_pos) >= 3:
            try:
                pos = np.array(player_pos[:3], dtype=np.float32)
            except Exception:
                pos = None
        if isinstance(player_vel, (list, tuple)) and len(player_vel) >= 3:
            try:
                vel = np.array(player_vel[:3], dtype=np.float32)
                vel_mag = float(np.linalg.norm(vel))
            except Exception:
                vel_mag = 0.0

        if pos is not None and mock_state.last_player_pos is not None:
            dist = float(np.linalg.norm(pos - mock_state.last_player_pos))
            # Consider "stuck" when commanded movement yields almost no translation.
            if dist < 0.02 and vel_mag < 0.1:
                mock_state.stuck_steps += 1
            else:
                mock_state.stuck_steps = 0
        elif pos is not None:
            mock_state.stuck_steps = 0

        if pos is not None:
            mock_state.last_player_pos = pos

        # Trigger an unstuck maneuver after ~1s of no progress.
        if mock_state.unstuck_steps <= 0 and mock_state.stuck_steps >= 8:
            mock_state.unstuck_steps = 24  # ~2-3 seconds depending on frame rate
            mock_state.turn_sign = float(mock_state.rng.choice([-1.0, 1.0]))
            mock_state.strafe_sign = float(mock_state.rng.choice([-1.0, 1.0]))
            mock_state.stuck_steps = 0

        T = self.action_chunk_size
        j_left: list[list[float]] = []
        j_right: list[list[float]] = []
        buttons: list[list[float]] = []

        if mock_state.unstuck_steps > 0:
            for i in range(T):
                # Back up + strafe + hard turn to get out of corners.
                j_left.append([mock_state.strafe_sign * 0.7, -0.9])
                j_right.append([mock_state.turn_sign * 0.75, 0.0])
                btn = [0.0] * 21
                if i == 0:
                    btn[0] = 1.0  # jump once (help pop over small lips)
                buttons.append(btn)
            mock_state.unstuck_steps = max(0, mock_state.unstuck_steps - T)
        else:
            # Baseline exploration: gentle forward motion + slow yaw sweep.
            t = frame_index * 0.1
            for i in range(T):
                ti = t + i * 0.1
                j_left.append(
                    [
                        float(np.sin(ti * 0.35) * 0.35),
                        float(np.cos(ti * 0.18) * 0.75),
                    ]
                )
                j_right.append([float(np.sin(ti * 0.12) * 0.22), 0.0])
                btn = [0.0] * 21
                if int(ti * 10) % 70 == 0:
                    btn[0] = 1.0  # occasional jump
                nearby = game_state.get("nearby_objects")
                if nearby and isinstance(nearby, list):
                    try:
                        if nearby and float(nearby[0].get("distance", 999.0)) < 2.5:
                            btn[2] = 1.0  # interact
                    except Exception:
                        pass
                buttons.append(btn)

        return {"j_left": j_left, "j_right": j_right, "buttons": buttons}

    def _null_action(self) -> dict:
        """Return a null/idle action."""
        return {
            "move_x": 0.0,
            "move_y": 0.0,
            "look_x": 0.0,
            "look_y": 0.0,
            "jump": False,
            "interact": False,
            "use": False,
            "attack": False,
            "sprint": False,
            "crouch": False,
            "confidence": 0.0,
        }

    async def _send_json(self, session: GodotSession, data: dict) -> None:
        """Send JSON response to Godot."""
        json_bytes = json.dumps(data).encode("utf-8")
        length_bytes = struct.pack("<I", len(json_bytes))

        session.writer.write(length_bytes + json_bytes)
        await session.writer.drain()

    async def _send_error(self, session: GodotSession, message: str) -> None:
        """Send error response to Godot."""
        await self._send_json(session, {
            "type": "error",
            "message": message,
        })

    def get_status(self) -> dict[str, Any]:
        """Get current bridge status."""
        return {
            "state": self.state.value,
            "mock_mode": self.mock_mode,
            "godot_endpoint": f"{self.godot_host}:{self.godot_port}",
            "nitrogen_endpoint": f"{self.nitrogen_host}:{self.nitrogen_port}",
            "active_sessions": len(self._sessions),
            "metrics": {
                "godot_connections": self.metrics.godot_connections,
                "frames_received": self.metrics.frames_received,
                "frames_forwarded": self.metrics.frames_forwarded,
                "actions_returned": self.metrics.actions_returned,
                "errors": self.metrics.errors,
                "avg_latency_ms": self.metrics.avg_latency_ms,
                "uptime_seconds": self.metrics.uptime_seconds,
            },
        }


async def run_bridge(args: argparse.Namespace) -> None:
    """Run the bridge server."""
    bridge = GameVLABridge(
        godot_host=args.godot_host,
        godot_port=args.godot_port,
        nitrogen_host=args.nitrogen_host,
        nitrogen_port=args.nitrogen_port,
        mock_mode=args.mock,
        action_chunk_size=args.chunk_size,
    )

    # Handle auto-runpod mode
    if args.auto_runpod and not args.mock:
        from cyntra.fab.nitrogen_runpod import NitroGenRunPodManager

        logger.info("Auto-starting NitroGen pod on RunPod...")

        async with NitroGenRunPodManager() as manager:
            endpoint = await manager.ensure_nitrogen_server()
            bridge.nitrogen_host = endpoint.host
            bridge.nitrogen_port = endpoint.port

            logger.info(
                "RunPod endpoint ready",
                host=endpoint.host,
                port=endpoint.port,
                pod_id=endpoint.pod_id,
            )

            try:
                await bridge.serve_forever()
            finally:
                await manager.release()
    else:
        try:
            await bridge.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            await bridge.shutdown()


def main() -> None:
    """CLI entry point."""
    parser = argparse.ArgumentParser(
        description="GameVLA Bridge - Godot TCP/JSON to NitroGen ZMQ/Pickle",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Run with existing SSH tunnel to RunPod NitroGen:
    python -m cyntra.fab.gamevla_bridge

    # Auto-spin-up RunPod pod:
    python -m cyntra.fab.gamevla_bridge --auto-runpod

    # Mock mode for testing (no GPU needed):
    python -m cyntra.fab.gamevla_bridge --mock

    # Custom ports:
    python -m cyntra.fab.gamevla_bridge --godot-port 9000 --nitrogen-port 6666
""",
    )

    parser.add_argument(
        "--godot-host",
        type=str,
        default="0.0.0.0",
        help="Host to listen for Godot connections (default: 0.0.0.0)",
    )
    parser.add_argument(
        "--godot-port",
        type=int,
        default=8765,
        help="Port for Godot TCP connections (default: 8765)",
    )
    parser.add_argument(
        "--nitrogen-host",
        type=str,
        default="localhost",
        help="NitroGen server host (default: localhost, use with SSH tunnel)",
    )
    parser.add_argument(
        "--nitrogen-port",
        type=int,
        default=5555,
        help="NitroGen server port (default: 5555)",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Run in mock mode without NitroGen connection",
    )
    parser.add_argument(
        "--auto-runpod",
        action="store_true",
        help="Auto-start NitroGen pod on RunPod",
    )
    parser.add_argument(
        "--chunk-size",
        type=int,
        default=4,
        help="Action chunk size for temporal smoothing (default: 4)",
    )

    args = parser.parse_args()

    # Configure logging
    structlog.configure(
        processors=[
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.add_log_level,
            structlog.dev.ConsoleRenderer(),
        ],
    )

    asyncio.run(run_bridge(args))


if __name__ == "__main__":
    main()
