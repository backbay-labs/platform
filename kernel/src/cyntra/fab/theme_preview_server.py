"""
Real-time Theme Preview WebSocket Server

Bridges desktop app theme changes to Godot renderer for instant preview.
Supports theme selection, partial updates (patches), and multi-client broadcast.

Usage:
    # Start server
    python -m cyntra.fab.theme_preview_server

    # Or programmatically
    from cyntra.fab.theme_preview_server import ThemePreviewServer
    server = ThemePreviewServer(themes_dir)
    await server.run()

Protocol:
    Client -> Server:
        {"type": "get_theme", "id": "theme_id"}  - Request specific theme
        {"type": "select_theme", "id": "theme_id"}  - Select and broadcast theme
        {"type": "patch_theme", "patch": {...}}  - Apply partial update

    Server -> Client:
        {"type": "theme_update", "theme": {...}}  - Full theme data
        {"type": "theme_list", "themes": [...]}  - Available themes
        {"type": "error", "message": "..."}  - Error message
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import TYPE_CHECKING, Any

logger = logging.getLogger(__name__)

if TYPE_CHECKING:
    from websockets.server import WebSocketServerProtocol


class ThemePreviewServer:
    """WebSocket server for real-time theme preview."""

    def __init__(
        self,
        themes_dir: Path | None = None,
        host: str = "localhost",
        port: int = 9876,
    ) -> None:
        """
        Initialize the theme preview server.

        Args:
            themes_dir: Directory containing theme folders
            host: Server host address
            port: Server port
        """
        if themes_dir is None:
            themes_dir = Path(__file__).parent.parent.parent.parent.parent / "fab" / "themes"
        self.themes_dir = themes_dir
        self.host = host
        self.port = port

        # Connected clients
        self.clients: set[WebSocketServerProtocol] = set()

        # Current state
        self.current_theme_id: str | None = None
        self.current_theme_data: dict | None = None

        # Theme cache
        self._theme_cache: dict[str, dict] = {}

    async def handler(self, websocket: WebSocketServerProtocol) -> None:
        """Handle WebSocket connection."""
        self.clients.add(websocket)
        client_id = id(websocket)
        logger.info(f"Client {client_id} connected. Total: {len(self.clients)}")

        try:
            # Send current theme on connect if one is selected
            if self.current_theme_data:
                await self._send(websocket, {
                    "type": "theme_update",
                    "theme": self.current_theme_data,
                })

            # Send available themes list
            themes = self._list_themes()
            await self._send(websocket, {
                "type": "theme_list",
                "themes": themes,
            })

            # Handle incoming messages
            async for message in websocket:
                await self._handle_message(websocket, message)

        except Exception as e:
            logger.error(f"Client {client_id} error: {e}")
        finally:
            self.clients.discard(websocket)
            logger.info(f"Client {client_id} disconnected. Total: {len(self.clients)}")

    async def _handle_message(
        self,
        websocket: WebSocketServerProtocol,
        message: str,
    ) -> None:
        """Process incoming message from client."""
        try:
            data = json.loads(message)
        except json.JSONDecodeError:
            await self._send(websocket, {
                "type": "error",
                "message": "Invalid JSON",
            })
            return

        msg_type = data.get("type", "")

        if msg_type == "get_theme":
            theme_id = data.get("id")
            if theme_id:
                theme_data = self._load_theme(theme_id)
                if theme_data:
                    await self._send(websocket, {
                        "type": "theme_update",
                        "theme": theme_data,
                    })
                else:
                    await self._send(websocket, {
                        "type": "error",
                        "message": f"Theme not found: {theme_id}",
                    })
            elif self.current_theme_data:
                # Return current theme
                await self._send(websocket, {
                    "type": "theme_update",
                    "theme": self.current_theme_data,
                })

        elif msg_type == "select_theme":
            theme_id = data.get("id")
            if theme_id:
                await self.broadcast_theme(theme_id)

        elif msg_type == "patch_theme":
            patch = data.get("patch", {})
            if patch and self.current_theme_data:
                self._apply_patch(patch)
                await self._broadcast({
                    "type": "theme_update",
                    "theme": self.current_theme_data,
                })

        elif msg_type == "list_themes":
            themes = self._list_themes()
            await self._send(websocket, {
                "type": "theme_list",
                "themes": themes,
            })

    def _list_themes(self) -> list[dict[str, str]]:
        """List available themes."""
        themes = []

        if not self.themes_dir.exists():
            return themes

        for theme_dir in self.themes_dir.iterdir():
            if not theme_dir.is_dir():
                continue

            theme_yaml = theme_dir / "theme.yaml"
            if theme_yaml.exists():
                themes.append({
                    "id": theme_dir.name,
                    "name": theme_dir.name.replace("_", " ").title(),
                })

        return themes

    def _load_theme(self, theme_id: str) -> dict | None:
        """Load theme data with inheritance resolution."""
        # Check cache
        if theme_id in self._theme_cache:
            return self._theme_cache[theme_id]

        try:
            from .theme_inheritance import resolve_theme_config

            config = resolve_theme_config(theme_id, self.themes_dir)

            # Convert to JSON-serializable dict
            theme_data = self._theme_config_to_dict(config, theme_id)

            # Cache it
            self._theme_cache[theme_id] = theme_data
            return theme_data

        except FileNotFoundError:
            logger.warning(f"Theme not found: {theme_id}")
            return None
        except Exception as e:
            logger.error(f"Failed to load theme {theme_id}: {e}")
            # Try loading raw YAML as fallback
            return self._load_raw_theme(theme_id)

    def _load_raw_theme(self, theme_id: str) -> dict | None:
        """Load raw theme YAML without inheritance."""
        import yaml

        theme_path = self.themes_dir / theme_id / "theme.yaml"
        if not theme_path.exists():
            return None

        try:
            with open(theme_path) as f:
                data = yaml.safe_load(f)
            data["theme_id"] = theme_id
            return data
        except Exception as e:
            logger.error(f"Failed to load raw theme {theme_id}: {e}")
            return None

    def _theme_config_to_dict(self, config: dict | Any, theme_id: str) -> dict:
        """Convert theme config to JSON-serializable dict."""
        # If already a dict (from resolve_theme_config), use it directly
        if isinstance(config, dict):
            config["theme_id"] = theme_id
            return config

        # Otherwise, it's a ThemeConfig dataclass
        try:
            return {
                "theme_id": config.theme_id,
                "name": config.name,
                "tagline": getattr(config, "tagline", ""),
                "palette": {
                    "dominant": {
                        "hex": config.palette.dominant.hex,
                        "name": config.palette.dominant.name,
                    },
                    "secondary": {
                        "hex": config.palette.secondary.hex,
                        "name": config.palette.secondary.name,
                    },
                    "accent": {
                        "hex": config.palette.accent.hex,
                        "name": config.palette.accent.name,
                    },
                    "danger": {
                        "hex": config.palette.danger.hex,
                        "name": config.palette.danger.name,
                    },
                    "neutral": {
                        "hex": config.palette.neutral.hex,
                        "name": config.palette.neutral.name,
                    },
                    "temperature": config.palette.temperature,
                },
                "shape_language": {
                    "geometry_softness": config.shape_language.geometry_softness,
                    "ornamentation_level": config.shape_language.ornamentation_level,
                    "symmetry_preference": config.shape_language.symmetry_preference,
                },
            }
        except AttributeError as e:
            logger.warning(f"Theme config attribute error: {e}")
            return {"theme_id": theme_id, "error": str(e)}

    def _apply_patch(self, patch: dict) -> None:
        """Apply partial update to current theme."""
        if not self.current_theme_data:
            return

        def deep_merge(base: dict, overlay: dict) -> None:
            for key, value in overlay.items():
                if key in base and isinstance(base[key], dict) and isinstance(value, dict):
                    deep_merge(base[key], value)
                else:
                    base[key] = value

        deep_merge(self.current_theme_data, patch)

        # Invalidate cache for this theme
        if self.current_theme_id:
            self._theme_cache.pop(self.current_theme_id, None)

    async def broadcast_theme(self, theme_id: str) -> None:
        """Load and broadcast theme to all clients."""
        theme_data = self._load_theme(theme_id)
        if theme_data:
            self.current_theme_id = theme_id
            self.current_theme_data = theme_data
            await self._broadcast({
                "type": "theme_update",
                "theme": theme_data,
            })
            logger.info(f"Broadcasted theme: {theme_id}")

    async def _broadcast(self, message: dict) -> None:
        """Send message to all connected clients."""
        if not self.clients:
            return

        msg_str = json.dumps(message)
        await asyncio.gather(
            *[self._send_raw(client, msg_str) for client in self.clients],
            return_exceptions=True,
        )

    async def _send(self, websocket: WebSocketServerProtocol, message: dict) -> None:
        """Send message to a specific client."""
        try:
            await websocket.send(json.dumps(message))
        except Exception as e:
            logger.warning(f"Failed to send message: {e}")

    async def _send_raw(self, websocket: WebSocketServerProtocol, message: str) -> None:
        """Send raw string to a specific client."""
        try:
            await websocket.send(message)
        except Exception as e:
            logger.warning(f"Failed to send message: {e}")

    def clear_cache(self) -> None:
        """Clear the theme cache."""
        self._theme_cache.clear()

    async def run(self) -> None:
        """Start the WebSocket server."""
        try:
            from websockets import serve
        except ImportError:
            logger.error("websockets package not installed. Run: pip install websockets")
            return

        async with serve(self.handler, self.host, self.port):
            logger.info(f"Theme preview server running on ws://{self.host}:{self.port}")
            print(f"Theme preview server running on ws://{self.host}:{self.port}")
            print("Press Ctrl+C to stop")
            await asyncio.Future()  # Run forever


async def run_preview_server(
    themes_dir: Path | None = None,
    host: str = "localhost",
    port: int = 9876,
) -> None:
    """Convenience function to run the server."""
    server = ThemePreviewServer(themes_dir, host, port)
    await server.run()


def main() -> None:
    """CLI entry point."""
    import argparse

    parser = argparse.ArgumentParser(description="Theme Preview WebSocket Server")
    parser.add_argument(
        "--themes-dir",
        type=Path,
        default=None,
        help="Directory containing theme folders",
    )
    parser.add_argument(
        "--host",
        default="localhost",
        help="Server host (default: localhost)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=9876,
        help="Server port (default: 9876)",
    )
    parser.add_argument(
        "--debug",
        action="store_true",
        help="Enable debug logging",
    )

    args = parser.parse_args()

    # Configure logging
    log_level = logging.DEBUG if args.debug else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    # Run server
    try:
        asyncio.run(run_preview_server(args.themes_dir, args.host, args.port))
    except KeyboardInterrupt:
        print("\nServer stopped")


if __name__ == "__main__":
    main()
