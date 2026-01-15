"""
Cyntra HTTP API - REST + WebSocket interface for multi-surface orchestration.

This module provides an HTTP API layer that wraps the Cyntra kernel,
enabling orchestration from Claude Code, ChatGPT, Codex CLI, and other surfaces.

Features:
- REST API for issues CRUD and dispatch
- Real-time streaming via SSE and WebSocket
- API key authentication
- CORS support for browser clients
"""

from cyntra.infra.api.server import create_app

__all__ = ["create_app"]
