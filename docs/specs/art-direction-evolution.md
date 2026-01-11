# Art Direction Evolution Specification

**Status**: Proposed
**Author**: Cyntra Team
**Created**: 2025-01-11
**Depends On**: Art Direction MVP (Phases 1-5 complete)

---

## Executive Summary

Building on the completed Art Direction MVP, this specification defines five phases of evolution that transform static theme definitions into a dynamic, AI-assisted creative pipeline. The goal is to enable real-time theme visualization, generative exploration, cross-asset consistency validation, automated theme discovery, and intelligent prompt engineering.

## Prerequisites

The following Art Direction MVP components are assumed complete:
- `kernel/src/cyntra/fab/theme.py` - ThemeConfig, ThemeLoader
- `kernel/src/cyntra/fab/moodboard.py` - MoodboardManager, CLIPEmbedder
- `kernel/src/cyntra/fab/critics/palette.py` - PaletteCritic
- `kernel/src/cyntra/fab/critics/theme_material.py` - ThemeMaterialCritic
- `kernel/src/cyntra/fab/critics/silhouette.py` - SilhouetteCritic
- `kernel/src/cyntra/fab/critics/lighting_mood.py` - LightingMoodCritic
- `kernel/src/cyntra/fab/theme_inheritance.py` - Theme inheritance system
- `kernel/src/cyntra/fab/ab_testing.py` - A/B render testing
- `kernel/src/cyntra/fab/theme_analytics.py` - Analytics aggregation
- `apps/desktop/src/features/art-direction/` - UI components

---

## Phase 1: Real-Time Theme Preview Pipeline

### Problem Statement

Themes are defined as static YAML files. Designers must run full render pipelines to see how themes affect 3D assets. This creates long iteration cycles (minutes to hours) that impede creative exploration.

### Goals

1. Theme changes reflect in 3D preview within 1 second
2. No re-export of GLB files required for palette/material changes
3. Desktop app shows live preview alongside theme editor

### Architecture

```
┌────────────────────────────────────────────────────────────────┐
│  Desktop App                                                    │
│  ┌──────────────┐    ┌──────────────┐    ┌─────────────────┐  │
│  │ Theme Editor │───▶│ Theme State  │───▶│ Godot Viewport  │  │
│  │ (React)      │    │ (Zustand)    │    │ (WebSocket)     │  │
│  └──────────────┘    └──────────────┘    └─────────────────┘  │
└────────────────────────────────────────────────────────────────┘
                              │
                              │ WebSocket: theme_update
                              ▼
┌────────────────────────────────────────────────────────────────┐
│  Godot Headless Renderer                                        │
│  ┌──────────────┐    ┌──────────────┐    ┌─────────────────┐  │
│  │ Theme Shader │◀───│ Uniform Bus  │◀───│ WS Listener     │  │
│  │ (per-mat)    │    │ (singleton)  │    │ (autoload)      │  │
│  └──────────────┘    └──────────────┘    └─────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

### Deliverables

#### 1.1 Godot Theme Shader System

**File**: `fab/vault/godot/shaders/theme_dynamic.gdshader`

```gdshader
shader_type spatial;

// Theme uniforms - set by ThemeUniformBus
uniform vec3 dominant_color : source_color = vec3(1.0);
uniform vec3 secondary_color : source_color = vec3(0.5);
uniform vec3 accent_color : source_color = vec3(0.0, 0.5, 1.0);
uniform float geometry_softness : hint_range(0.0, 1.0) = 0.5;
uniform float ornamentation : hint_range(0.0, 1.0) = 0.3;

// Original material properties
uniform sampler2D albedo_tex : source_color;
uniform float roughness = 0.5;
uniform float metallic = 0.0;

void fragment() {
    vec4 albedo = texture(albedo_tex, UV);

    // Apply theme color influence based on material slot
    float luminance = dot(albedo.rgb, vec3(0.299, 0.587, 0.114));
    vec3 themed_color = mix(albedo.rgb, dominant_color * luminance, 0.3);

    ALBEDO = themed_color;
    ROUGHNESS = roughness;
    METALLIC = metallic;
}
```

**File**: `fab/vault/godot/scripts/ThemeUniformBus.gd`

```gdscript
extends Node
class_name ThemeUniformBus

signal theme_updated(theme_data: Dictionary)

var current_theme: Dictionary = {}
var material_cache: Dictionary = {}

func apply_theme(theme_data: Dictionary) -> void:
    current_theme = theme_data
    _update_all_materials()
    theme_updated.emit(theme_data)

func _update_all_materials() -> void:
    for material in material_cache.values():
        _apply_to_material(material)

func _apply_to_material(mat: ShaderMaterial) -> void:
    if not current_theme.has("palette"):
        return
    var palette = current_theme.palette
    mat.set_shader_parameter("dominant_color", _hex_to_color(palette.dominant.hex))
    mat.set_shader_parameter("secondary_color", _hex_to_color(palette.secondary.hex))
    mat.set_shader_parameter("accent_color", _hex_to_color(palette.accent.hex))

    if current_theme.has("shape_language"):
        var sl = current_theme.shape_language
        mat.set_shader_parameter("geometry_softness", sl.geometry_softness)
        mat.set_shader_parameter("ornamentation", sl.ornamentation_level)

func _hex_to_color(hex: String) -> Color:
    return Color.from_string(hex, Color.WHITE)

func register_material(mat: ShaderMaterial, slot: String) -> void:
    material_cache[slot] = mat
    if current_theme.size() > 0:
        _apply_to_material(mat)
```

#### 1.2 WebSocket Theme Listener

**File**: `fab/vault/godot/scripts/ThemeWSListener.gd`

```gdscript
extends Node

var ws: WebSocketPeer = WebSocketPeer.new()
var theme_bus: ThemeUniformBus

@export var server_url: String = "ws://localhost:9876/theme"

func _ready() -> void:
    theme_bus = get_node("/root/ThemeUniformBus")
    _connect_to_server()

func _connect_to_server() -> void:
    var err = ws.connect_to_url(server_url)
    if err != OK:
        push_warning("Theme WS connection failed: ", err)

func _process(_delta: float) -> void:
    ws.poll()
    var state = ws.get_ready_state()

    if state == WebSocketPeer.STATE_OPEN:
        while ws.get_available_packet_count():
            var packet = ws.get_packet()
            _handle_message(packet.get_string_from_utf8())
    elif state == WebSocketPeer.STATE_CLOSED:
        call_deferred("_connect_to_server")

func _handle_message(json_str: String) -> void:
    var parsed = JSON.parse_string(json_str)
    if parsed == null:
        return

    match parsed.type:
        "theme_update":
            theme_bus.apply_theme(parsed.theme)
        "theme_select":
            # Request full theme from server
            ws.send_text(JSON.stringify({"type": "get_theme", "id": parsed.id}))
```

#### 1.3 Python WebSocket Server

**File**: `kernel/src/cyntra/fab/theme_preview_server.py`

```python
"""
Real-time theme preview WebSocket server.

Bridges desktop app theme changes to Godot renderer.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import TYPE_CHECKING

from websockets import serve
from websockets.server import WebSocketServerProtocol

from .theme import ThemeConfig, load_theme
from .theme_inheritance import resolve_theme_inheritance

if TYPE_CHECKING:
    from collections.abc import Set

logger = logging.getLogger(__name__)


class ThemePreviewServer:
    """WebSocket server for real-time theme preview."""

    def __init__(
        self,
        themes_dir: Path,
        host: str = "localhost",
        port: int = 9876,
    ) -> None:
        self.themes_dir = themes_dir
        self.host = host
        self.port = port
        self.clients: Set[WebSocketServerProtocol] = set()
        self.current_theme_id: str | None = None
        self.current_theme: ThemeConfig | None = None

    async def handler(self, websocket: WebSocketServerProtocol) -> None:
        """Handle WebSocket connection."""
        self.clients.add(websocket)
        logger.info(f"Client connected. Total: {len(self.clients)}")

        try:
            # Send current theme on connect
            if self.current_theme:
                await websocket.send(json.dumps({
                    "type": "theme_update",
                    "theme": self._theme_to_dict(self.current_theme),
                }))

            async for message in websocket:
                await self._handle_message(websocket, message)
        finally:
            self.clients.discard(websocket)
            logger.info(f"Client disconnected. Total: {len(self.clients)}")

    async def _handle_message(
        self,
        websocket: WebSocketServerProtocol,
        message: str,
    ) -> None:
        """Process incoming message."""
        try:
            data = json.loads(message)
        except json.JSONDecodeError:
            return

        msg_type = data.get("type")

        if msg_type == "get_theme":
            theme_id = data.get("id")
            theme = self._load_theme(theme_id)
            if theme:
                await websocket.send(json.dumps({
                    "type": "theme_update",
                    "theme": self._theme_to_dict(theme),
                }))

        elif msg_type == "select_theme":
            theme_id = data.get("id")
            await self.broadcast_theme(theme_id)

        elif msg_type == "patch_theme":
            # Apply partial update without reloading from disk
            patch = data.get("patch", {})
            if self.current_theme:
                self._apply_patch(patch)
                await self._broadcast({
                    "type": "theme_update",
                    "theme": self._theme_to_dict(self.current_theme),
                })

    def _load_theme(self, theme_id: str) -> ThemeConfig | None:
        """Load theme with inheritance resolution."""
        try:
            return resolve_theme_inheritance(theme_id, self.themes_dir)
        except Exception as e:
            logger.error(f"Failed to load theme {theme_id}: {e}")
            return None

    async def broadcast_theme(self, theme_id: str) -> None:
        """Load and broadcast theme to all clients."""
        theme = self._load_theme(theme_id)
        if theme:
            self.current_theme_id = theme_id
            self.current_theme = theme
            await self._broadcast({
                "type": "theme_update",
                "theme": self._theme_to_dict(theme),
            })

    async def _broadcast(self, message: dict) -> None:
        """Send message to all connected clients."""
        if not self.clients:
            return
        msg_str = json.dumps(message)
        await asyncio.gather(
            *[client.send(msg_str) for client in self.clients],
            return_exceptions=True,
        )

    def _apply_patch(self, patch: dict) -> None:
        """Apply partial update to current theme."""
        if not self.current_theme:
            return
        # Deep merge patch into theme
        # Implementation depends on ThemeConfig structure
        pass

    def _theme_to_dict(self, theme: ThemeConfig) -> dict:
        """Convert ThemeConfig to JSON-serializable dict."""
        return {
            "theme_id": theme.theme_id,
            "name": theme.name,
            "tagline": theme.tagline,
            "palette": {
                "dominant": {"hex": theme.palette.dominant.hex, "name": theme.palette.dominant.name},
                "secondary": {"hex": theme.palette.secondary.hex, "name": theme.palette.secondary.name},
                "accent": {"hex": theme.palette.accent.hex, "name": theme.palette.accent.name},
                "danger": {"hex": theme.palette.danger.hex, "name": theme.palette.danger.name},
                "neutral": {"hex": theme.palette.neutral.hex, "name": theme.palette.neutral.name},
                "temperature": theme.palette.temperature,
            },
            "shape_language": {
                "geometry_softness": theme.shape_language.geometry_softness,
                "ornamentation_level": theme.shape_language.ornamentation_level,
                "symmetry_preference": theme.shape_language.symmetry_preference,
            },
        }

    async def run(self) -> None:
        """Start the WebSocket server."""
        async with serve(self.handler, self.host, self.port):
            logger.info(f"Theme preview server running on ws://{self.host}:{self.port}")
            await asyncio.Future()  # Run forever


async def run_preview_server(
    themes_dir: Path,
    host: str = "localhost",
    port: int = 9876,
) -> None:
    """Convenience function to run the server."""
    server = ThemePreviewServer(themes_dir, host, port)
    await server.run()
```

#### 1.4 Desktop App Integration

**File**: `apps/desktop/src/hooks/useThemePreview.ts`

```typescript
import { useEffect, useRef, useCallback, useState } from "react";

interface ThemePreviewState {
  connected: boolean;
  currentThemeId: string | null;
}

interface UseThemePreviewOptions {
  serverUrl?: string;
  autoReconnect?: boolean;
  reconnectInterval?: number;
}

export function useThemePreview(options: UseThemePreviewOptions = {}) {
  const {
    serverUrl = "ws://localhost:9876/theme",
    autoReconnect = true,
    reconnectInterval = 3000,
  } = options;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const [state, setState] = useState<ThemePreviewState>({
    connected: false,
    currentThemeId: null,
  });

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const ws = new WebSocket(serverUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setState((s) => ({ ...s, connected: true }));
    };

    ws.onclose = () => {
      setState((s) => ({ ...s, connected: false }));
      if (autoReconnect) {
        reconnectTimeoutRef.current = window.setTimeout(
          connect,
          reconnectInterval
        );
      }
    };

    ws.onerror = (error) => {
      console.error("Theme preview WebSocket error:", error);
    };
  }, [serverUrl, autoReconnect, reconnectInterval]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    wsRef.current?.close();
    wsRef.current = null;
  }, []);

  const selectTheme = useCallback((themeId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "select_theme", id: themeId })
      );
      setState((s) => ({ ...s, currentThemeId: themeId }));
    }
  }, []);

  const patchTheme = useCallback((patch: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "patch_theme", patch })
      );
    }
  }, []);

  useEffect(() => {
    connect();
    return disconnect;
  }, [connect, disconnect]);

  return {
    ...state,
    selectTheme,
    patchTheme,
    connect,
    disconnect,
  };
}
```

**File**: `apps/desktop/src/features/art-direction/ThemeLivePreview.tsx`

```tsx
import React, { useEffect, useRef } from "react";
import { useThemePreview } from "../../hooks/useThemePreview";
import type { Theme } from "./ArtDirectionConsole";

interface ThemeLivePreviewProps {
  theme: Theme | null;
  assetPath: string | null;
  onPreviewReady?: () => void;
}

export function ThemeLivePreview({
  theme,
  assetPath,
  onPreviewReady,
}: ThemeLivePreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const { connected, selectTheme, patchTheme } = useThemePreview();

  // Sync theme selection
  useEffect(() => {
    if (theme && connected) {
      selectTheme(theme.theme_id);
    }
  }, [theme?.theme_id, connected, selectTheme]);

  // Live palette updates
  useEffect(() => {
    if (theme && connected) {
      patchTheme({
        palette: theme.palette,
        shape_language: theme.shape_language,
      });
    }
  }, [theme?.palette, theme?.shape_language, connected, patchTheme]);

  return (
    <div className="theme-live-preview">
      <div className="theme-live-preview__header">
        <h3 className="art-section-title">Live Preview</h3>
        <div className="theme-live-preview__status">
          <span
            className={`status-dot ${connected ? "status-dot--connected" : ""}`}
          />
          {connected ? "Connected" : "Disconnected"}
        </div>
      </div>
      <div className="theme-live-preview__viewport">
        {assetPath ? (
          <iframe
            ref={iframeRef}
            src={`godot://preview?asset=${encodeURIComponent(assetPath)}`}
            title="Theme Preview"
            onLoad={onPreviewReady}
          />
        ) : (
          <div className="theme-live-preview__placeholder">
            Select an asset to preview
          </div>
        )}
      </div>
    </div>
  );
}
```

### Success Criteria

- [ ] Theme palette changes reflect in Godot viewport within 1 second
- [ ] WebSocket server handles 10+ concurrent connections
- [ ] Godot renderer maintains 30+ FPS during theme updates
- [ ] Desktop app shows connection status indicator
- [ ] No GLB re-export required for color/material tweaks

---

## Phase 2: Generative Moodboard Synthesis

### Problem Statement

Moodboards require manual curation from external sources. The existing CLIP embedder can search similar images but cannot generate new reference images that match or contrast with existing style.

### Goals

1. Generate moodboard images from theme text descriptions
2. Generate style-consistent variations of existing moodboard images
3. Generate deliberate contrasts to explore alternative directions
4. Integrate with existing IP-Adapter workflow

### Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Moodboard Manager                                               │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────────────┐  │
│  │ MoodboardUI │───▶│ Generator    │───▶│ ComfyUI Workflow  │  │
│  │ (React)     │    │ Orchestrator │    │ (SDXL/Flux)       │  │
│  └─────────────┘    └──────────────┘    └───────────────────┘  │
│                            │                      │             │
│                            ▼                      ▼             │
│                     ┌──────────────┐    ┌───────────────────┐  │
│                     │ CLIP Embedder│    │ IP-Adapter        │  │
│                     │ (similarity) │    │ (style transfer)  │  │
│                     └──────────────┘    └───────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### Deliverables

#### 2.1 Generative Orchestrator

**File**: `kernel/src/cyntra/fab/moodboard_generator.py`

```python
"""
Moodboard Generation Orchestrator

Generates reference images for moodboards using:
- Text-to-image (SDXL/Flux) for theme-based generation
- IP-Adapter for style-consistent variations
- CLIP for similarity filtering
"""

from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import TYPE_CHECKING

from .moodboard import CLIPEmbedder, MoodboardManager
from .reference_generation import generate_comfy_workflow
from .theme import ThemeConfig

if TYPE_CHECKING:
    import numpy as np

logger = logging.getLogger(__name__)


class GenerationMode(Enum):
    """Generation strategy."""

    FROM_TEXT = "from_text"  # Pure text-to-image from theme description
    SIMILAR = "similar"  # Style-consistent with reference image
    CONTRAST = "contrast"  # Deliberate style departure
    INTERPOLATE = "interpolate"  # Blend between two references


@dataclass
class GenerationRequest:
    """Request for moodboard image generation."""

    mode: GenerationMode
    theme: ThemeConfig
    role: str  # color, material, shape, lighting, mood
    count: int = 4
    reference_images: list[Path] = field(default_factory=list)
    strength: float = 0.7  # For IP-Adapter modes
    seed: int | None = None
    negative_prompt: str = ""


@dataclass
class GenerationResult:
    """Result of generation request."""

    request_id: str
    images: list[Path]
    embeddings: list[np.ndarray]
    similarity_scores: list[float]  # To existing moodboard
    metadata: dict


class MoodboardGenerator:
    """Orchestrates moodboard image generation."""

    def __init__(
        self,
        moodboard_manager: MoodboardManager,
        clip_embedder: CLIPEmbedder | None = None,
        comfy_endpoint: str = "http://localhost:8188",
        output_dir: Path | None = None,
    ) -> None:
        self.moodboard = moodboard_manager
        self.clip = clip_embedder or CLIPEmbedder()
        self.comfy_endpoint = comfy_endpoint
        self.output_dir = output_dir or Path(".cyntra/generated_refs")
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def generate(self, request: GenerationRequest) -> GenerationResult:
        """Generate moodboard images based on request."""
        request_id = str(uuid.uuid4())[:8]

        # Build prompt from theme
        prompt = self._build_prompt(request)

        # Select workflow based on mode
        workflow = self._create_workflow(request, prompt)

        # Execute generation
        images = self._execute_workflow(workflow, request.count, request_id)

        # Compute embeddings and filter
        embeddings = [self.clip.embed_image(img) for img in images]

        # Score against existing moodboard
        similarity_scores = self._score_against_moodboard(embeddings)

        # Filter based on mode
        if request.mode == GenerationMode.SIMILAR:
            # Keep highest similarity
            images, embeddings, similarity_scores = self._filter_by_similarity(
                images, embeddings, similarity_scores, keep_high=True
            )
        elif request.mode == GenerationMode.CONTRAST:
            # Keep lowest similarity (most different)
            images, embeddings, similarity_scores = self._filter_by_similarity(
                images, embeddings, similarity_scores, keep_high=False
            )

        return GenerationResult(
            request_id=request_id,
            images=images,
            embeddings=embeddings,
            similarity_scores=similarity_scores,
            metadata={
                "mode": request.mode.value,
                "theme_id": request.theme.theme_id,
                "role": request.role,
                "prompt": prompt,
            },
        )

    def _build_prompt(self, request: GenerationRequest) -> str:
        """Build generation prompt from theme and role."""
        theme = request.theme

        # Base prompt from theme
        base = f"{theme.name} style, {theme.tagline}"

        # Add role-specific terms
        role_terms = {
            "color": f"color palette study, {theme.palette.temperature} tones",
            "material": "material texture study, surface detail",
            "shape": f"form study, {'organic curves' if theme.shape_language.geometry_softness > 0.5 else 'geometric shapes'}",
            "lighting": f"lighting study, {theme.palette.temperature} light",
            "mood": f"atmospheric mood piece, {theme.tagline}",
        }

        role_part = role_terms.get(request.role, "")

        # Add palette colors
        colors = f"featuring {theme.palette.dominant.name} and {theme.palette.accent.name}"

        prompt = f"{base}, {role_part}, {colors}"

        # Quality terms
        prompt += ", high quality, professional, concept art, detailed"

        return prompt

    def _create_workflow(self, request: GenerationRequest, prompt: str) -> dict:
        """Create ComfyUI workflow for generation."""
        if request.mode == GenerationMode.FROM_TEXT:
            return self._text_to_image_workflow(prompt, request)
        elif request.mode in (GenerationMode.SIMILAR, GenerationMode.INTERPOLATE):
            return self._ip_adapter_workflow(prompt, request)
        elif request.mode == GenerationMode.CONTRAST:
            # Use negative IP-Adapter influence
            return self._contrast_workflow(prompt, request)
        else:
            raise ValueError(f"Unknown mode: {request.mode}")

    def _text_to_image_workflow(self, prompt: str, request: GenerationRequest) -> dict:
        """Create basic text-to-image workflow."""
        return {
            "workflow_type": "txt2img",
            "prompt": prompt,
            "negative_prompt": request.negative_prompt or "blurry, low quality, watermark",
            "width": 1024,
            "height": 1024,
            "steps": 30,
            "cfg_scale": 7.5,
            "seed": request.seed,
            "model": "sdxl_base",
        }

    def _ip_adapter_workflow(self, prompt: str, request: GenerationRequest) -> dict:
        """Create IP-Adapter workflow for style transfer."""
        if not request.reference_images:
            raise ValueError("IP-Adapter mode requires reference images")

        return {
            "workflow_type": "ip_adapter",
            "prompt": prompt,
            "negative_prompt": request.negative_prompt,
            "reference_images": [str(p) for p in request.reference_images],
            "ip_adapter_strength": request.strength,
            "width": 1024,
            "height": 1024,
            "steps": 30,
            "seed": request.seed,
        }

    def _contrast_workflow(self, prompt: str, request: GenerationRequest) -> dict:
        """Create workflow that generates contrasting styles."""
        # Use reference images as negative influence
        workflow = self._ip_adapter_workflow(prompt, request)
        workflow["ip_adapter_strength"] = -request.strength  # Negative influence
        return workflow

    def _execute_workflow(
        self,
        workflow: dict,
        count: int,
        request_id: str,
    ) -> list[Path]:
        """Execute workflow and save results."""
        import requests

        images = []

        for i in range(count):
            # Vary seed for each generation
            if workflow.get("seed") is not None:
                workflow["seed"] = workflow["seed"] + i

            # Call ComfyUI API
            try:
                response = requests.post(
                    f"{self.comfy_endpoint}/api/generate",
                    json=workflow,
                    timeout=120,
                )
                response.raise_for_status()

                # Save image
                image_path = self.output_dir / f"{request_id}_{i}.png"
                image_path.write_bytes(response.content)
                images.append(image_path)

            except Exception as e:
                logger.error(f"Generation failed for {request_id}_{i}: {e}")

        return images

    def _score_against_moodboard(
        self,
        embeddings: list[np.ndarray],
    ) -> list[float]:
        """Score embeddings against current moodboard."""
        if not self.moodboard.current or not self.moodboard.current.images:
            return [0.0] * len(embeddings)

        # Get moodboard embeddings
        moodboard_embeddings = []
        for img in self.moodboard.current.images:
            emb = self.clip.embed_image(Path(img.url))
            moodboard_embeddings.append(emb)

        import numpy as np

        # Average similarity to moodboard
        scores = []
        for emb in embeddings:
            sims = [
                float(np.dot(emb, mb_emb) / (np.linalg.norm(emb) * np.linalg.norm(mb_emb)))
                for mb_emb in moodboard_embeddings
            ]
            scores.append(sum(sims) / len(sims))

        return scores

    def _filter_by_similarity(
        self,
        images: list[Path],
        embeddings: list[np.ndarray],
        scores: list[float],
        keep_high: bool,
        top_k: int = 2,
    ) -> tuple[list[Path], list[np.ndarray], list[float]]:
        """Filter results by similarity score."""
        indexed = list(zip(images, embeddings, scores))
        indexed.sort(key=lambda x: x[2], reverse=keep_high)

        kept = indexed[:top_k]
        return (
            [x[0] for x in kept],
            [x[1] for x in kept],
            [x[2] for x in kept],
        )

    def generate_variations(
        self,
        source_image: Path,
        theme: ThemeConfig,
        count: int = 4,
    ) -> GenerationResult:
        """Generate style-consistent variations of an image."""
        return self.generate(GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="mood",
            count=count,
            reference_images=[source_image],
            strength=0.6,
        ))

    def explore_contrasts(
        self,
        theme: ThemeConfig,
        count: int = 4,
    ) -> GenerationResult:
        """Generate images that contrast with current moodboard."""
        # Use current moodboard images as negative reference
        refs = []
        if self.moodboard.current:
            refs = [Path(img.url) for img in self.moodboard.current.images[:3]]

        return self.generate(GenerationRequest(
            mode=GenerationMode.CONTRAST if refs else GenerationMode.FROM_TEXT,
            theme=theme,
            role="mood",
            count=count,
            reference_images=refs,
            strength=0.5,
        ))
```

#### 2.2 UI Components

**File**: `apps/desktop/src/features/art-direction/MoodboardGenerator.tsx`

```tsx
import React, { useState, useCallback } from "react";

interface GenerateOptions {
  mode: "from_text" | "similar" | "contrast";
  role: "color" | "material" | "shape" | "lighting" | "mood";
  count: number;
  referenceImages?: string[];
}

interface GeneratedImage {
  id: string;
  url: string;
  similarityScore: number;
}

interface MoodboardGeneratorProps {
  themeId: string;
  onImagesGenerated: (images: GeneratedImage[]) => void;
  onAddToMoodboard: (imageId: string, role: string) => void;
}

export function MoodboardGenerator({
  themeId,
  onImagesGenerated,
  onAddToMoodboard,
}: MoodboardGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [options, setOptions] = useState<GenerateOptions>({
    mode: "from_text",
    role: "mood",
    count: 4,
  });

  const handleGenerate = useCallback(async () => {
    setIsGenerating(true);
    try {
      const response = await fetch("/api/moodboard/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme_id: themeId,
          ...options,
        }),
      });

      if (!response.ok) throw new Error("Generation failed");

      const result = await response.json();
      setGeneratedImages(result.images);
      onImagesGenerated(result.images);
    } catch (error) {
      console.error("Generation error:", error);
    } finally {
      setIsGenerating(false);
    }
  }, [themeId, options, onImagesGenerated]);

  return (
    <div className="moodboard-generator">
      <div className="moodboard-generator__header">
        <h3 className="art-section-title">Generate References</h3>
      </div>

      <div className="moodboard-generator__options">
        <div className="art-form-group">
          <label>Mode</label>
          <select
            className="art-select"
            value={options.mode}
            onChange={(e) =>
              setOptions((o) => ({ ...o, mode: e.target.value as GenerateOptions["mode"] }))
            }
          >
            <option value="from_text">From Theme (Text)</option>
            <option value="similar">Similar to Moodboard</option>
            <option value="contrast">Explore Contrasts</option>
          </select>
        </div>

        <div className="art-form-group">
          <label>Role</label>
          <select
            className="art-select"
            value={options.role}
            onChange={(e) =>
              setOptions((o) => ({ ...o, role: e.target.value as GenerateOptions["role"] }))
            }
          >
            <option value="mood">Mood</option>
            <option value="color">Color</option>
            <option value="material">Material</option>
            <option value="shape">Shape</option>
            <option value="lighting">Lighting</option>
          </select>
        </div>

        <div className="art-form-group">
          <label>Count</label>
          <input
            type="number"
            className="art-input"
            min={1}
            max={8}
            value={options.count}
            onChange={(e) =>
              setOptions((o) => ({ ...o, count: parseInt(e.target.value, 10) }))
            }
          />
        </div>

        <button
          className="art-btn art-btn--primary"
          onClick={handleGenerate}
          disabled={isGenerating}
        >
          {isGenerating ? "Generating..." : "Generate"}
        </button>
      </div>

      {generatedImages.length > 0 && (
        <div className="moodboard-generator__results">
          <h4>Generated Images</h4>
          <div className="moodboard-generator__grid">
            {generatedImages.map((img) => (
              <div key={img.id} className="moodboard-generator__item">
                <img src={img.url} alt="Generated reference" />
                <div className="moodboard-generator__item-overlay">
                  <span className="similarity-badge">
                    {(img.similarityScore * 100).toFixed(0)}% match
                  </span>
                  <button
                    className="art-btn art-btn--small"
                    onClick={() => onAddToMoodboard(img.id, options.role)}
                  >
                    Add to Moodboard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

### Success Criteria

- [ ] Generate 4 images from theme description in < 60 seconds
- [ ] "Similar" mode produces images with > 0.7 CLIP similarity to moodboard
- [ ] "Contrast" mode produces images with < 0.3 CLIP similarity
- [ ] Generated images can be added to moodboard with one click
- [ ] Integration with existing ComfyUI workflow system

---

## Phase 3: Cross-Asset Style Consistency Gate

### Problem Statement

Individual assets pass quality gates, but when combined into a world, they may clash stylistically. There's no validation that a collection of assets forms a cohesive visual whole.

### Goals

1. Validate style consistency across multiple assets
2. Detect outlier assets that don't fit the theme
3. Measure palette coherence across the asset set
4. Integrate with existing world pipeline

### Architecture

```
┌────────────────────────────────────────────────────────────────┐
│  World Consistency Gate                                         │
│                                                                  │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │ Asset       │    │ Per-Asset    │    │ Cross-Asset      │  │
│  │ Renders     │───▶│ Critics      │───▶│ Consistency      │  │
│  │ (multi-view)│    │ (existing)   │    │ Analyzer         │  │
│  └─────────────┘    └──────────────┘    └──────────────────┘  │
│                                                   │             │
│                                                   ▼             │
│                                          ┌──────────────────┐  │
│                                          │ Outlier Report   │  │
│                                          │ (per-asset)      │  │
│                                          └──────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

### Deliverables

#### 3.1 World Consistency Analyzer

**File**: `kernel/src/cyntra/fab/critics/world_consistency.py`

```python
"""
World Consistency Critic

Evaluates style consistency across multiple assets in a world.
Detects outliers and measures palette/material coherence.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np
from PIL import Image

from .palette import PaletteCritic
from .lighting_mood import LightingMoodCritic

if TYPE_CHECKING:
    from ..moodboard import CLIPEmbedder
    from ..theme import ThemeConfig

logger = logging.getLogger(__name__)


@dataclass
class AssetAnalysis:
    """Analysis results for a single asset."""

    asset_id: str
    asset_path: Path
    render_paths: list[Path]
    embedding: np.ndarray
    dominant_colors: list[str]
    palette_score: float
    lighting_score: float

    # Consistency metrics (computed across assets)
    cluster_id: int = -1
    outlier_score: float = 0.0
    is_outlier: bool = False


@dataclass
class ConsistencyReport:
    """Report on world-wide style consistency."""

    world_id: str
    theme_id: str
    overall_score: float  # 0-1, higher is more consistent

    # Component scores
    embedding_variance: float  # Lower is more consistent
    palette_coherence: float  # Higher is more coherent
    lighting_consistency: float

    # Per-asset details
    assets: list[AssetAnalysis] = field(default_factory=list)
    outliers: list[str] = field(default_factory=list)  # Asset IDs

    # Recommendations
    recommendations: list[str] = field(default_factory=list)


class WorldConsistencyCritic:
    """Evaluates style consistency across a world's assets."""

    def __init__(
        self,
        theme: ThemeConfig,
        clip_embedder: "CLIPEmbedder | None" = None,
        outlier_threshold: float = 2.0,  # Standard deviations
    ) -> None:
        self.theme = theme
        self.clip = clip_embedder
        self.outlier_threshold = outlier_threshold

        # Initialize sub-critics
        self.palette_critic = PaletteCritic(theme)
        self.lighting_critic = LightingMoodCritic(theme)

    def evaluate_world(
        self,
        asset_renders: dict[str, list[Path]],
    ) -> ConsistencyReport:
        """
        Evaluate consistency across all assets.

        Args:
            asset_renders: Dict mapping asset_id -> list of render paths

        Returns:
            ConsistencyReport with per-asset and aggregate metrics
        """
        if not asset_renders:
            return ConsistencyReport(
                world_id="",
                theme_id=self.theme.theme_id,
                overall_score=1.0,
                embedding_variance=0.0,
                palette_coherence=1.0,
                lighting_consistency=1.0,
            )

        # Analyze each asset
        analyses = []
        for asset_id, renders in asset_renders.items():
            analysis = self._analyze_asset(asset_id, renders)
            analyses.append(analysis)

        # Compute cross-asset metrics
        embedding_variance = self._compute_embedding_variance(analyses)
        palette_coherence = self._compute_palette_coherence(analyses)
        lighting_consistency = self._compute_lighting_consistency(analyses)

        # Detect outliers
        self._detect_outliers(analyses)
        outliers = [a.asset_id for a in analyses if a.is_outlier]

        # Compute overall score
        overall_score = self._compute_overall_score(
            embedding_variance,
            palette_coherence,
            lighting_consistency,
            len(outliers),
            len(analyses),
        )

        # Generate recommendations
        recommendations = self._generate_recommendations(
            analyses,
            embedding_variance,
            palette_coherence,
            lighting_consistency,
        )

        return ConsistencyReport(
            world_id=self.theme.theme_id + "_world",
            theme_id=self.theme.theme_id,
            overall_score=overall_score,
            embedding_variance=embedding_variance,
            palette_coherence=palette_coherence,
            lighting_consistency=lighting_consistency,
            assets=analyses,
            outliers=outliers,
            recommendations=recommendations,
        )

    def _analyze_asset(
        self,
        asset_id: str,
        render_paths: list[Path],
    ) -> AssetAnalysis:
        """Analyze a single asset."""
        # Get embedding (average across views)
        if self.clip and render_paths:
            embeddings = [self.clip.embed_image(p) for p in render_paths]
            embedding = np.mean(embeddings, axis=0)
        else:
            embedding = np.zeros(512)

        # Extract dominant colors
        dominant_colors = []
        for path in render_paths[:2]:  # Sample 2 views
            colors = self._extract_dominant_colors(path, n=3)
            dominant_colors.extend(colors)
        dominant_colors = list(set(dominant_colors))[:5]

        # Run palette critic on first render
        palette_score = 0.0
        if render_paths:
            palette_result = self.palette_critic.evaluate(render_paths[0])
            palette_score = palette_result.overall_score

        # Run lighting critic
        lighting_score = 0.0
        if render_paths:
            lighting_result = self.lighting_critic.evaluate(render_paths[0])
            lighting_score = lighting_result.overall_score

        return AssetAnalysis(
            asset_id=asset_id,
            asset_path=render_paths[0].parent if render_paths else Path("."),
            render_paths=render_paths,
            embedding=embedding,
            dominant_colors=dominant_colors,
            palette_score=palette_score,
            lighting_score=lighting_score,
        )

    def _extract_dominant_colors(self, image_path: Path, n: int = 5) -> list[str]:
        """Extract dominant colors from image as hex strings."""
        from PIL import Image

        img = Image.open(image_path).convert("RGB")
        img = img.resize((100, 100))  # Speed up

        pixels = np.array(img).reshape(-1, 3)

        # Simple k-means-like clustering
        from collections import Counter

        # Quantize to reduce colors
        quantized = (pixels // 32) * 32 + 16
        color_counts = Counter(map(tuple, quantized))

        top_colors = color_counts.most_common(n)

        return [
            f"#{r:02x}{g:02x}{b:02x}"
            for (r, g, b), _ in top_colors
        ]

    def _compute_embedding_variance(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute variance of CLIP embeddings across assets."""
        if len(analyses) < 2:
            return 0.0

        embeddings = np.array([a.embedding for a in analyses])

        # Compute pairwise cosine similarities
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        normalized = embeddings / (norms + 1e-8)
        similarities = normalized @ normalized.T

        # Variance of off-diagonal similarities
        n = len(analyses)
        off_diag = similarities[np.triu_indices(n, k=1)]

        # Return 1 - mean similarity (so higher variance = lower consistency)
        return 1.0 - float(np.mean(off_diag))

    def _compute_palette_coherence(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute color palette coherence across assets."""
        if len(analyses) < 2:
            return 1.0

        # Collect all dominant colors
        all_colors = []
        for a in analyses:
            all_colors.extend(a.dominant_colors)

        if not all_colors:
            return 1.0

        # Convert to RGB
        def hex_to_rgb(h: str) -> tuple[int, int, int]:
            h = h.lstrip("#")
            return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

        rgbs = np.array([hex_to_rgb(c) for c in all_colors])

        # Compute color histogram overlap with theme palette
        theme_colors = [
            self.theme.palette.dominant.hex,
            self.theme.palette.secondary.hex,
            self.theme.palette.accent.hex,
        ]
        theme_rgbs = np.array([hex_to_rgb(c) for c in theme_colors])

        # For each asset color, find distance to nearest theme color
        distances = []
        for rgb in rgbs:
            dists = np.sqrt(np.sum((theme_rgbs - rgb) ** 2, axis=1))
            distances.append(np.min(dists))

        # Normalize: 0 = perfect match, 441 = max distance (white to black)
        avg_distance = np.mean(distances)
        coherence = 1.0 - (avg_distance / 441.0)

        return float(coherence)

    def _compute_lighting_consistency(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute lighting score consistency across assets."""
        if len(analyses) < 2:
            return 1.0

        scores = [a.lighting_score for a in analyses]

        # Low variance in lighting scores = consistent lighting
        variance = np.var(scores)

        # Map variance to 0-1 scale (assume max reasonable variance is 0.25)
        consistency = 1.0 - min(variance / 0.25, 1.0)

        return float(consistency)

    def _detect_outliers(self, analyses: list[AssetAnalysis]) -> None:
        """Detect style outliers using embedding distance."""
        if len(analyses) < 3:
            return

        embeddings = np.array([a.embedding for a in analyses])

        # Compute mean embedding
        mean_embedding = np.mean(embeddings, axis=0)

        # Compute distances to mean
        distances = np.sqrt(np.sum((embeddings - mean_embedding) ** 2, axis=1))

        # Z-score for outlier detection
        mean_dist = np.mean(distances)
        std_dist = np.std(distances)

        if std_dist < 1e-6:
            return

        for i, analysis in enumerate(analyses):
            z_score = (distances[i] - mean_dist) / std_dist
            analysis.outlier_score = float(z_score)
            analysis.is_outlier = z_score > self.outlier_threshold

    def _compute_overall_score(
        self,
        embedding_variance: float,
        palette_coherence: float,
        lighting_consistency: float,
        num_outliers: int,
        num_assets: int,
    ) -> float:
        """Compute weighted overall consistency score."""
        # Weights for different factors
        weights = {
            "embedding": 0.4,
            "palette": 0.3,
            "lighting": 0.2,
            "outliers": 0.1,
        }

        # Convert variance to score (lower variance = higher score)
        embedding_score = 1.0 - embedding_variance

        # Outlier penalty
        outlier_score = 1.0 - (num_outliers / max(num_assets, 1))

        overall = (
            weights["embedding"] * embedding_score
            + weights["palette"] * palette_coherence
            + weights["lighting"] * lighting_consistency
            + weights["outliers"] * outlier_score
        )

        return float(np.clip(overall, 0.0, 1.0))

    def _generate_recommendations(
        self,
        analyses: list[AssetAnalysis],
        embedding_variance: float,
        palette_coherence: float,
        lighting_consistency: float,
    ) -> list[str]:
        """Generate actionable recommendations."""
        recs = []

        if embedding_variance > 0.3:
            recs.append(
                "High style variance detected. Consider reviewing assets for visual consistency."
            )

        if palette_coherence < 0.6:
            # Find worst offenders
            low_palette = [a for a in analyses if a.palette_score < 0.5]
            if low_palette:
                ids = ", ".join(a.asset_id for a in low_palette[:3])
                recs.append(
                    f"Palette coherence is low. Check colors in: {ids}"
                )

        if lighting_consistency < 0.7:
            recs.append(
                "Lighting varies significantly across assets. "
                "Consider standardizing light direction and intensity."
            )

        outliers = [a for a in analyses if a.is_outlier]
        if outliers:
            ids = ", ".join(a.asset_id for a in outliers)
            recs.append(
                f"Style outliers detected: {ids}. "
                "These assets may clash with the overall aesthetic."
            )

        return recs


def create_world_consistency_gate(
    theme: ThemeConfig,
    passing_threshold: float = 0.7,
) -> dict:
    """Create gate configuration for world consistency check."""
    return {
        "gate_id": f"world_consistency_{theme.theme_id}",
        "gate_type": "world_consistency",
        "theme_id": theme.theme_id,
        "passing_threshold": passing_threshold,
        "critics": [
            {"type": "world_consistency", "weight": 1.0},
        ],
    }
```

#### 3.2 Gate Configuration Schema

**File**: `kernel/schemas/fab/world-consistency-gate.schema.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "world-consistency-gate.schema.json",
  "title": "World Consistency Gate Configuration",
  "type": "object",
  "required": ["gate_id", "theme_id", "assets"],
  "properties": {
    "gate_id": {
      "type": "string",
      "pattern": "^[a-z][a-z0-9_]*$"
    },
    "theme_id": {
      "type": "string",
      "description": "Theme to evaluate against"
    },
    "passing_threshold": {
      "type": "number",
      "minimum": 0,
      "maximum": 1,
      "default": 0.7
    },
    "outlier_threshold": {
      "type": "number",
      "minimum": 0,
      "description": "Z-score threshold for outlier detection",
      "default": 2.0
    },
    "assets": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["asset_id", "renders"],
        "properties": {
          "asset_id": {
            "type": "string"
          },
          "renders": {
            "type": "array",
            "items": {
              "type": "string",
              "description": "Path to render image"
            },
            "minItems": 1
          }
        }
      },
      "minItems": 2
    },
    "weights": {
      "type": "object",
      "properties": {
        "embedding": {"type": "number", "default": 0.4},
        "palette": {"type": "number", "default": 0.3},
        "lighting": {"type": "number", "default": 0.2},
        "outliers": {"type": "number", "default": 0.1}
      }
    }
  }
}
```

### Success Criteria

- [ ] Detect 90% of manually-identified style outliers
- [ ] Process 50 assets in < 30 seconds
- [ ] Generate actionable recommendations for each outlier
- [ ] Integrate with existing fab world pipeline
- [ ] Support batch evaluation via CLI

---

## Phase 4: Procedural Theme Discovery

### Problem Statement

Creating themes from scratch requires significant manual effort. Designers often have reference images but no structured theme specification. Existing patterns in asset libraries go undiscovered.

### Goals

1. Extract theme specifications from image collections
2. Discover latent style clusters in existing assets
3. Generate editable theme.yaml from analysis
4. Identify commonly-used but undefined patterns

### Deliverables

#### 4.1 Theme Extractor

**File**: `kernel/src/cyntra/fab/theme_discovery.py`

```python
"""
Theme Discovery System

Extracts theme specifications from:
- Moodboard image collections
- Existing asset renders
- Reference URLs

Produces editable theme.yaml files with human-refinement hooks.
"""

from __future__ import annotations

import logging
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np
from PIL import Image

if TYPE_CHECKING:
    from .moodboard import CLIPEmbedder

logger = logging.getLogger(__name__)


@dataclass
class ExtractedPalette:
    """Palette extracted from images."""

    dominant: str  # hex
    secondary: str
    accent: str
    danger: str
    neutral: str
    temperature: str  # warm, neutral, cool
    confidence: float


@dataclass
class ExtractedShapeLanguage:
    """Shape language inferred from images."""

    geometry_softness: float
    ornamentation_level: float
    symmetry_preference: float
    confidence: float


@dataclass
class ExtractedMaterials:
    """Materials inferred from images."""

    categories: list[str]  # e.g., ["metal", "wood", "fabric"]
    surface_qualities: list[str]  # e.g., ["matte", "reflective"]
    confidence: float


@dataclass
class DiscoveredTheme:
    """Theme specification extracted from images."""

    suggested_name: str
    suggested_tagline: str
    palette: ExtractedPalette
    shape_language: ExtractedShapeLanguage
    materials: ExtractedMaterials
    source_images: list[Path]

    # For clustering
    cluster_id: int = -1
    cluster_size: int = 1

    # Confidence metrics
    overall_confidence: float = 0.0


class ThemeDiscovery:
    """Discovers themes from image collections."""

    def __init__(
        self,
        clip_embedder: "CLIPEmbedder | None" = None,
    ) -> None:
        self.clip = clip_embedder

    def extract_from_images(
        self,
        image_paths: list[Path],
        name_hint: str | None = None,
    ) -> DiscoveredTheme:
        """
        Extract a theme specification from a collection of images.

        Args:
            image_paths: Paths to reference images
            name_hint: Optional name suggestion

        Returns:
            DiscoveredTheme with extracted properties
        """
        if not image_paths:
            raise ValueError("Need at least one image")

        # Extract palette
        palette = self._extract_palette(image_paths)

        # Infer shape language
        shape_language = self._infer_shape_language(image_paths)

        # Infer materials
        materials = self._infer_materials(image_paths)

        # Generate name and tagline
        name, tagline = self._generate_name_tagline(
            palette, shape_language, materials, name_hint
        )

        # Compute confidence
        confidence = (
            palette.confidence * 0.4
            + shape_language.confidence * 0.3
            + materials.confidence * 0.3
        )

        return DiscoveredTheme(
            suggested_name=name,
            suggested_tagline=tagline,
            palette=palette,
            shape_language=shape_language,
            materials=materials,
            source_images=image_paths,
            overall_confidence=confidence,
        )

    def _extract_palette(self, image_paths: list[Path]) -> ExtractedPalette:
        """Extract color palette from images."""
        all_colors = []

        for path in image_paths:
            colors = self._get_image_colors(path, n=10)
            all_colors.extend(colors)

        if not all_colors:
            return self._default_palette()

        # Cluster colors
        clusters = self._cluster_colors(all_colors, n_clusters=5)

        # Assign roles based on frequency and position
        sorted_clusters = sorted(
            clusters,
            key=lambda c: c["frequency"],
            reverse=True,
        )

        # Determine temperature
        temperature = self._infer_temperature(sorted_clusters)

        # Find accent (most saturated of top colors)
        accent_cluster = max(
            sorted_clusters[:5],
            key=lambda c: self._color_saturation(c["hex"]),
        )

        # Remove accent from candidates
        remaining = [c for c in sorted_clusters if c != accent_cluster]

        return ExtractedPalette(
            dominant=remaining[0]["hex"] if remaining else "#666666",
            secondary=remaining[1]["hex"] if len(remaining) > 1 else "#888888",
            accent=accent_cluster["hex"],
            danger=self._find_danger_color(all_colors),
            neutral=self._find_neutral_color(remaining),
            temperature=temperature,
            confidence=min(len(image_paths) / 5, 1.0),  # More images = more confident
        )

    def _get_image_colors(self, path: Path, n: int = 10) -> list[tuple[int, int, int]]:
        """Extract top N colors from image."""
        img = Image.open(path).convert("RGB")
        img = img.resize((150, 150))

        pixels = np.array(img).reshape(-1, 3)

        # Quantize
        quantized = (pixels // 16) * 16 + 8
        counts = Counter(map(tuple, quantized))

        return [color for color, _ in counts.most_common(n)]

    def _cluster_colors(
        self,
        colors: list[tuple[int, int, int]],
        n_clusters: int = 5,
    ) -> list[dict]:
        """Cluster colors and return representatives."""
        if not colors:
            return []

        # Simple k-means-like clustering
        colors_arr = np.array(colors)

        # Initialize centroids
        np.random.seed(42)
        indices = np.random.choice(len(colors), min(n_clusters, len(colors)), replace=False)
        centroids = colors_arr[indices].astype(float)

        for _ in range(10):  # iterations
            # Assign points to nearest centroid
            distances = np.sqrt(
                np.sum(
                    (colors_arr[:, None] - centroids[None, :]) ** 2,
                    axis=2,
                )
            )
            assignments = np.argmin(distances, axis=1)

            # Update centroids
            for i in range(len(centroids)):
                mask = assignments == i
                if np.any(mask):
                    centroids[i] = colors_arr[mask].mean(axis=0)

        # Count frequencies
        result = []
        for i, centroid in enumerate(centroids):
            count = np.sum(assignments == i)
            r, g, b = centroid.astype(int)
            result.append({
                "hex": f"#{r:02x}{g:02x}{b:02x}",
                "rgb": (r, g, b),
                "frequency": int(count),
            })

        return result

    def _infer_temperature(self, clusters: list[dict]) -> str:
        """Infer color temperature from palette."""
        warm_score = 0
        cool_score = 0

        for cluster in clusters[:3]:
            r, g, b = cluster["rgb"]
            if r > b:
                warm_score += cluster["frequency"] * (r - b)
            else:
                cool_score += cluster["frequency"] * (b - r)

        if warm_score > cool_score * 1.3:
            return "warm"
        elif cool_score > warm_score * 1.3:
            return "cool"
        return "neutral"

    def _color_saturation(self, hex_color: str) -> float:
        """Calculate saturation of a hex color."""
        h = hex_color.lstrip("#")
        r, g, b = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]

        max_c = max(r, g, b)
        min_c = min(r, g, b)

        if max_c == 0:
            return 0.0

        return (max_c - min_c) / max_c

    def _find_danger_color(
        self,
        colors: list[tuple[int, int, int]],
    ) -> str:
        """Find a suitable danger/warning color."""
        # Look for reds/oranges
        for r, g, b in colors:
            if r > 150 and r > g * 1.5 and r > b * 1.5:
                return f"#{r:02x}{g:02x}{b:02x}"

        return "#c0392b"  # Default red

    def _find_neutral_color(self, clusters: list[dict]) -> str:
        """Find a neutral/gray color."""
        for cluster in clusters:
            r, g, b = cluster["rgb"]
            # Low saturation = neutral
            if self._color_saturation(cluster["hex"]) < 0.15:
                return cluster["hex"]

        return "#7f8c8d"  # Default gray

    def _infer_shape_language(
        self,
        image_paths: list[Path],
    ) -> ExtractedShapeLanguage:
        """Infer shape language from edge analysis."""
        softness_scores = []
        symmetry_scores = []

        for path in image_paths[:5]:  # Sample 5 images
            img = Image.open(path).convert("L")
            arr = np.array(img)

            # Edge detection
            from scipy import ndimage
            edges = ndimage.sobel(arr)

            # Softness: ratio of weak edges to strong edges
            threshold = np.percentile(np.abs(edges), 75)
            weak = np.sum(np.abs(edges) < threshold)
            strong = np.sum(np.abs(edges) >= threshold)
            softness = weak / (weak + strong + 1)
            softness_scores.append(softness)

            # Symmetry: compare left/right halves
            mid = arr.shape[1] // 2
            left = arr[:, :mid]
            right = np.fliplr(arr[:, mid:mid*2])

            if left.shape == right.shape:
                diff = np.abs(left.astype(float) - right.astype(float))
                symmetry = 1.0 - (np.mean(diff) / 255)
                symmetry_scores.append(symmetry)

        return ExtractedShapeLanguage(
            geometry_softness=float(np.mean(softness_scores)) if softness_scores else 0.5,
            ornamentation_level=0.5,  # Hard to detect automatically
            symmetry_preference=float(np.mean(symmetry_scores)) if symmetry_scores else 0.5,
            confidence=min(len(image_paths) / 5, 0.7),  # Shape detection is less reliable
        )

    def _infer_materials(
        self,
        image_paths: list[Path],
    ) -> ExtractedMaterials:
        """Infer material properties from images."""
        # This would ideally use CLIP for material classification
        # For now, use heuristics

        categories = []
        surface_qualities = []

        for path in image_paths[:5]:
            img = Image.open(path).convert("RGB")
            arr = np.array(img)

            # Check for metallic (high contrast, specific color ranges)
            variance = np.var(arr)
            if variance > 3000:
                surface_qualities.append("reflective")
            else:
                surface_qualities.append("matte")

            # Check for specific color ranges
            mean_color = np.mean(arr, axis=(0, 1))

            if mean_color[0] > 150 and mean_color[1] < 100:
                categories.append("fabric")
            elif np.std(mean_color) < 20:
                categories.append("metal")
            elif mean_color[1] > mean_color[0] and mean_color[1] > mean_color[2]:
                categories.append("organic")
            else:
                categories.append("mixed")

        return ExtractedMaterials(
            categories=list(set(categories)) or ["mixed"],
            surface_qualities=list(set(surface_qualities)) or ["matte"],
            confidence=0.5,  # Material detection is approximate
        )

    def _generate_name_tagline(
        self,
        palette: ExtractedPalette,
        shape: ExtractedShapeLanguage,
        materials: ExtractedMaterials,
        hint: str | None,
    ) -> tuple[str, str]:
        """Generate name and tagline suggestions."""
        if hint:
            name = hint.replace(" ", "_").lower()
        else:
            # Generate from properties
            temp_adj = {"warm": "Solar", "cool": "Frost", "neutral": "Stone"}
            shape_adj = "Soft" if shape.geometry_softness > 0.6 else "Sharp"
            name = f"{temp_adj[palette.temperature]}_{shape_adj}".lower()

        tagline = f"A {palette.temperature} palette with {shape_adj.lower()} forms"
        if materials.categories:
            tagline += f" featuring {materials.categories[0]} materials"

        return name, tagline

    def _default_palette(self) -> ExtractedPalette:
        """Return default palette when extraction fails."""
        return ExtractedPalette(
            dominant="#2c3e50",
            secondary="#34495e",
            accent="#3498db",
            danger="#c0392b",
            neutral="#7f8c8d",
            temperature="neutral",
            confidence=0.0,
        )

    def discover_clusters(
        self,
        asset_renders: dict[str, list[Path]],
        n_clusters: int = 5,
    ) -> list[DiscoveredTheme]:
        """
        Discover latent style clusters in an asset collection.

        Args:
            asset_renders: Dict mapping asset_id -> render paths
            n_clusters: Number of clusters to discover

        Returns:
            List of DiscoveredThemes, one per cluster
        """
        if not self.clip:
            raise ValueError("CLIP embedder required for clustering")

        # Embed all assets
        embeddings = []
        asset_ids = []
        all_images = []

        for asset_id, renders in asset_renders.items():
            if not renders:
                continue
            emb = self.clip.embed_image(renders[0])
            embeddings.append(emb)
            asset_ids.append(asset_id)
            all_images.append(renders[0])

        if len(embeddings) < n_clusters:
            n_clusters = len(embeddings)

        # K-means clustering
        embeddings_arr = np.array(embeddings)

        # Initialize
        np.random.seed(42)
        indices = np.random.choice(len(embeddings), n_clusters, replace=False)
        centroids = embeddings_arr[indices].copy()

        for _ in range(20):
            # Assign
            distances = np.sqrt(
                np.sum(
                    (embeddings_arr[:, None] - centroids[None, :]) ** 2,
                    axis=2,
                )
            )
            assignments = np.argmin(distances, axis=1)

            # Update
            for i in range(n_clusters):
                mask = assignments == i
                if np.any(mask):
                    centroids[i] = embeddings_arr[mask].mean(axis=0)

        # Extract theme per cluster
        themes = []
        for cluster_id in range(n_clusters):
            mask = assignments == cluster_id
            cluster_indices = np.where(mask)[0]

            if len(cluster_indices) == 0:
                continue

            cluster_images = [all_images[i] for i in cluster_indices]

            theme = self.extract_from_images(
                cluster_images,
                name_hint=f"cluster_{cluster_id}",
            )
            theme.cluster_id = cluster_id
            theme.cluster_size = len(cluster_indices)

            themes.append(theme)

        return themes

    def to_yaml(self, theme: DiscoveredTheme) -> str:
        """Convert discovered theme to YAML string."""
        import yaml

        data = {
            "theme_id": theme.suggested_name,
            "name": theme.suggested_name.replace("_", " ").title(),
            "tagline": theme.suggested_tagline,
            "version": "1.0.0",
            "palette": {
                "dominant": {"hex": theme.palette.dominant, "name": "Dominant"},
                "secondary": {"hex": theme.palette.secondary, "name": "Secondary"},
                "accent": {"hex": theme.palette.accent, "name": "Accent"},
                "danger": {"hex": theme.palette.danger, "name": "Danger"},
                "neutral": {"hex": theme.palette.neutral, "name": "Neutral"},
                "temperature": theme.palette.temperature,
            },
            "shape_language": {
                "geometry_softness": round(theme.shape_language.geometry_softness, 2),
                "ornamentation_level": round(theme.shape_language.ornamentation_level, 2),
                "symmetry_preference": round(theme.shape_language.symmetry_preference, 2),
            },
            "materials": [
                {"id": cat, "category": cat, "description": f"Auto-detected {cat} material"}
                for cat in theme.materials.categories
            ],
            "_discovery": {
                "confidence": round(theme.overall_confidence, 2),
                "source_count": len(theme.source_images),
                "requires_review": theme.overall_confidence < 0.7,
            },
        }

        return yaml.dump(data, default_flow_style=False, sort_keys=False)
```

### Success Criteria

- [ ] Extract palette with > 70% accuracy on test sets
- [ ] Discover distinct style clusters in asset libraries
- [ ] Generate valid, editable theme.yaml files
- [ ] Process 100 images in < 60 seconds
- [ ] Integrate with moodboard manager

---

## Phase 5: Theme-Aware Prompt Engineering

### Problem Statement

Asset generation prompts are constructed ad-hoc without systematic theme integration. Style laws are only enforced post-generation, leading to wasted render cycles. There's no connection between theme specifications and prompt construction.

### Goals

1. Inject theme properties into generation prompts automatically
2. Enforce style laws at prompt construction time
3. A/B test prompts with automatic metric collection
4. Learn optimal prompt patterns from gate results

### Deliverables

#### 5.1 Prompt Template System

**File**: `kernel/src/cyntra/fab/theme_prompts.py`

```python
"""
Theme-Aware Prompt Engineering

Systematically constructs generation prompts from theme specifications.
Enforces style laws at prompt time and learns from gate results.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .theme import ThemeConfig, StyleLaw

logger = logging.getLogger(__name__)


@dataclass
class PromptTemplate:
    """Template for generating prompts."""

    id: str
    base_prompt: str
    slots: dict[str, str] = field(default_factory=dict)
    negative_prompt: str = ""
    style_law_violations: list[str] = field(default_factory=list)


@dataclass
class PromptVariant:
    """A specific prompt instance with metadata."""

    id: str
    template_id: str
    prompt: str
    negative_prompt: str
    theme_id: str
    metadata: dict = field(default_factory=dict)


class ThemePromptEngine:
    """Constructs theme-aware prompts with style law enforcement."""

    # Slot patterns in templates
    SLOT_PATTERN = re.compile(r"\{(\w+)\}")

    # Default templates
    DEFAULT_TEMPLATES = {
        "asset_general": PromptTemplate(
            id="asset_general",
            base_prompt=(
                "{theme_style}, {asset_type}, "
                "{palette_description}, {shape_description}, "
                "high quality, detailed, professional 3D render"
            ),
            negative_prompt="blurry, low quality, watermark, text, artifacts",
        ),
        "material_study": PromptTemplate(
            id="material_study",
            base_prompt=(
                "{theme_style} material study, {material_type}, "
                "{surface_quality}, {palette_description}, "
                "texture detail, close-up, studio lighting"
            ),
            negative_prompt="distorted, stretched, tiled, repetitive",
        ),
        "environment": PromptTemplate(
            id="environment",
            base_prompt=(
                "{theme_style} environment, {environment_type}, "
                "{lighting_mood}, {palette_description}, {atmosphere}, "
                "concept art, matte painting, cinematic"
            ),
            negative_prompt="people, characters, watermark, frame",
        ),
        "character": PromptTemplate(
            id="character",
            base_prompt=(
                "{theme_style} character design, {character_type}, "
                "{palette_description}, {costume_style}, "
                "detailed, full body, concept art"
            ),
            negative_prompt="deformed, extra limbs, blurry face",
        ),
    }

    def __init__(
        self,
        theme: "ThemeConfig",
        custom_templates: dict[str, PromptTemplate] | None = None,
    ) -> None:
        self.theme = theme
        self.templates = {**self.DEFAULT_TEMPLATES}
        if custom_templates:
            self.templates.update(custom_templates)

    def build_prompt(
        self,
        template_id: str,
        slots: dict[str, str] | None = None,
        enforce_laws: bool = True,
    ) -> PromptVariant:
        """
        Build a prompt from template with theme injection.

        Args:
            template_id: Which template to use
            slots: Custom slot values
            enforce_laws: Whether to check style laws

        Returns:
            PromptVariant with filled prompt and metadata
        """
        template = self.templates.get(template_id)
        if not template:
            raise ValueError(f"Unknown template: {template_id}")

        # Collect slot values
        all_slots = self._get_theme_slots()
        if slots:
            all_slots.update(slots)

        # Fill template
        prompt = self._fill_template(template.base_prompt, all_slots)
        negative_prompt = template.negative_prompt

        # Apply style laws
        violations = []
        if enforce_laws:
            prompt, negative_prompt, violations = self._apply_style_laws(
                prompt, negative_prompt
            )

        # Generate variant ID
        import hashlib
        variant_id = hashlib.md5(
            f"{template_id}:{prompt}".encode()
        ).hexdigest()[:8]

        return PromptVariant(
            id=variant_id,
            template_id=template_id,
            prompt=prompt,
            negative_prompt=negative_prompt,
            theme_id=self.theme.theme_id,
            metadata={
                "slots": all_slots,
                "law_violations": violations,
                "laws_enforced": enforce_laws,
            },
        )

    def _get_theme_slots(self) -> dict[str, str]:
        """Extract slot values from theme."""
        theme = self.theme
        palette = theme.palette
        shape = theme.shape_language

        # Color descriptions
        palette_desc = (
            f"{palette.dominant.name} dominant, "
            f"{palette.secondary.name} secondary, "
            f"{palette.accent.name} accents, "
            f"{palette.temperature} tones"
        )

        # Shape descriptions
        geometry = "organic curves" if shape.geometry_softness > 0.5 else "geometric forms"
        ornamentation = (
            "ornate details"
            if shape.ornamentation_level > 0.6
            else "minimal decoration"
            if shape.ornamentation_level < 0.3
            else "moderate ornamentation"
        )
        symmetry = (
            "symmetrical"
            if shape.symmetry_preference > 0.7
            else "asymmetrical"
            if shape.symmetry_preference < 0.3
            else "balanced"
        )

        shape_desc = f"{geometry}, {ornamentation}, {symmetry}"

        # Material descriptions
        materials = ", ".join(
            m.category for m in theme.materials[:3]
        ) if theme.materials else "mixed materials"

        # Lighting mood
        lighting = (
            "warm lighting"
            if palette.temperature == "warm"
            else "cool lighting"
            if palette.temperature == "cool"
            else "neutral lighting"
        )

        return {
            "theme_style": f"{theme.name} style, {theme.tagline}",
            "palette_description": palette_desc,
            "shape_description": shape_desc,
            "materials": materials,
            "lighting_mood": lighting,
            "atmosphere": f"{theme.tagline} atmosphere",
            "dominant_color": palette.dominant.name,
            "accent_color": palette.accent.name,
            "temperature": palette.temperature,
        }

    def _fill_template(self, template: str, slots: dict[str, str]) -> str:
        """Fill template slots with values."""
        result = template

        for match in self.SLOT_PATTERN.finditer(template):
            slot_name = match.group(1)
            if slot_name in slots:
                result = result.replace(
                    f"{{{slot_name}}}",
                    slots[slot_name],
                )
            else:
                # Leave unfilled slots as empty
                result = result.replace(f"{{{slot_name}}}", "")

        # Clean up double spaces/commas
        result = re.sub(r"\s+", " ", result)
        result = re.sub(r",\s*,", ",", result)
        result = result.strip(" ,")

        return result

    def _apply_style_laws(
        self,
        prompt: str,
        negative_prompt: str,
    ) -> tuple[str, str, list[str]]:
        """
        Apply style laws to prompt.

        Returns:
            Tuple of (modified_prompt, modified_negative, violations)
        """
        violations = []

        for law in self.theme.style_laws:
            if law.type == "always":
                # Ensure term is in prompt
                if law.rule.lower() not in prompt.lower():
                    prompt = f"{prompt}, {law.rule}"

            elif law.type == "never":
                # Ensure term is NOT in prompt, add to negative
                if law.rule.lower() in prompt.lower():
                    violations.append(
                        f"Prompt contains forbidden term: {law.rule}"
                    )
                    # Remove from prompt
                    prompt = re.sub(
                        rf"\b{re.escape(law.rule)}\b",
                        "",
                        prompt,
                        flags=re.IGNORECASE,
                    )
                # Add to negative prompt
                if law.rule.lower() not in negative_prompt.lower():
                    negative_prompt = f"{negative_prompt}, {law.rule}"

            elif law.type == "prefer":
                # Boost term if not present
                if law.rule.lower() not in prompt.lower():
                    prompt = f"{prompt}, {law.rule}"

            elif law.type == "avoid":
                # Add to negative if in prompt
                if law.rule.lower() in prompt.lower():
                    violations.append(
                        f"Prompt contains discouraged term: {law.rule}"
                    )
                if law.rule.lower() not in negative_prompt.lower():
                    negative_prompt = f"{negative_prompt}, {law.rule}"

        return prompt, negative_prompt, violations

    def generate_variants(
        self,
        template_id: str,
        slot_variations: dict[str, list[str]],
        max_variants: int = 10,
    ) -> list[PromptVariant]:
        """
        Generate multiple prompt variants for A/B testing.

        Args:
            template_id: Base template
            slot_variations: Dict of slot -> list of possible values
            max_variants: Maximum variants to generate

        Returns:
            List of PromptVariants
        """
        import itertools

        # Get all combinations
        keys = list(slot_variations.keys())
        value_lists = [slot_variations[k] for k in keys]

        variants = []
        for combo in itertools.islice(
            itertools.product(*value_lists),
            max_variants,
        ):
            slots = dict(zip(keys, combo))
            variant = self.build_prompt(template_id, slots)
            variants.append(variant)

        return variants


@dataclass
class PromptExperiment:
    """A/B test for prompt variants."""

    id: str
    theme_id: str
    variants: list[PromptVariant]
    results: dict[str, dict] = field(default_factory=dict)  # variant_id -> metrics


class PromptExperimentTracker:
    """Tracks prompt experiments and learns optimal patterns."""

    def __init__(self, storage_path: Path) -> None:
        self.storage_path = storage_path
        self.storage_path.mkdir(parents=True, exist_ok=True)
        self.experiments: dict[str, PromptExperiment] = {}

    def create_experiment(
        self,
        theme_id: str,
        variants: list[PromptVariant],
    ) -> PromptExperiment:
        """Create a new prompt experiment."""
        import uuid

        experiment = PromptExperiment(
            id=str(uuid.uuid4())[:8],
            theme_id=theme_id,
            variants=variants,
        )

        self.experiments[experiment.id] = experiment
        self._save_experiment(experiment)

        return experiment

    def record_result(
        self,
        experiment_id: str,
        variant_id: str,
        metrics: dict,
    ) -> None:
        """Record metrics for a variant."""
        if experiment_id not in self.experiments:
            self._load_experiment(experiment_id)

        exp = self.experiments[experiment_id]
        exp.results[variant_id] = metrics
        self._save_experiment(exp)

    def get_best_variant(
        self,
        experiment_id: str,
        metric: str = "gate_score",
    ) -> PromptVariant | None:
        """Get best performing variant by metric."""
        if experiment_id not in self.experiments:
            return None

        exp = self.experiments[experiment_id]

        if not exp.results:
            return None

        best_id = max(
            exp.results.keys(),
            key=lambda vid: exp.results[vid].get(metric, 0),
        )

        return next(
            (v for v in exp.variants if v.id == best_id),
            None,
        )

    def get_patterns(self, theme_id: str) -> dict[str, float]:
        """
        Analyze experiments to find successful patterns.

        Returns slot values correlated with high gate scores.
        """
        patterns: dict[str, list[float]] = {}

        for exp in self.experiments.values():
            if exp.theme_id != theme_id:
                continue

            for variant in exp.variants:
                if variant.id not in exp.results:
                    continue

                score = exp.results[variant.id].get("gate_score", 0)
                slots = variant.metadata.get("slots", {})

                for slot, value in slots.items():
                    key = f"{slot}:{value}"
                    if key not in patterns:
                        patterns[key] = []
                    patterns[key].append(score)

        # Average scores per pattern
        return {
            k: sum(v) / len(v)
            for k, v in patterns.items()
            if len(v) >= 2  # Need multiple samples
        }

    def _save_experiment(self, exp: PromptExperiment) -> None:
        """Save experiment to disk."""
        path = self.storage_path / f"{exp.id}.json"
        with open(path, "w") as f:
            json.dump({
                "id": exp.id,
                "theme_id": exp.theme_id,
                "variants": [
                    {
                        "id": v.id,
                        "template_id": v.template_id,
                        "prompt": v.prompt,
                        "negative_prompt": v.negative_prompt,
                        "metadata": v.metadata,
                    }
                    for v in exp.variants
                ],
                "results": exp.results,
            }, f, indent=2)

    def _load_experiment(self, experiment_id: str) -> None:
        """Load experiment from disk."""
        path = self.storage_path / f"{experiment_id}.json"
        if not path.exists():
            return

        with open(path) as f:
            data = json.load(f)

        variants = [
            PromptVariant(
                id=v["id"],
                template_id=v["template_id"],
                prompt=v["prompt"],
                negative_prompt=v["negative_prompt"],
                theme_id=data["theme_id"],
                metadata=v.get("metadata", {}),
            )
            for v in data["variants"]
        ]

        exp = PromptExperiment(
            id=data["id"],
            theme_id=data["theme_id"],
            variants=variants,
            results=data.get("results", {}),
        )

        self.experiments[experiment_id] = exp
```

### Success Criteria

- [ ] 100% of style laws enforced at prompt time
- [ ] A/B testing produces statistically significant results
- [ ] Pattern learning improves gate pass rate by 10%+
- [ ] Prompt templates cover all major asset types
- [ ] Integration with ComfyUI workflow generation

---

## Implementation Order

### Recommended Sequence

1. **Phase 3: World Consistency Gate** - Builds on existing critics, high immediate value
2. **Phase 1: Real-Time Preview** - High designer productivity impact
3. **Phase 5: Prompt Engineering** - Reduces wasted render cycles
4. **Phase 4: Theme Discovery** - Enables new workflows
5. **Phase 2: Moodboard Generation** - Requires external diffusion service

### Dependencies

```
Phase 1 (Preview)     ──────────────────────────────▶ Phase 2 (Generation)
                                                            │
Phase 3 (Consistency) ──────────────────────────────────────┤
                                                            │
Phase 4 (Discovery)   ◀─────────────────────────────────────┤
                                                            │
Phase 5 (Prompts)     ──────────────────────────────────────┘
```

### Risk Mitigation

| Phase | Risk | Mitigation |
|-------|------|------------|
| 1 | Godot WebSocket stability | Fallback to polling |
| 2 | SDXL/Flux availability | Mock mode for development |
| 3 | CLIP accuracy on 3D renders | Fine-tune on asset dataset |
| 4 | Low extraction confidence | Mandatory human review step |
| 5 | Prompt pattern overfitting | Cross-validation on holdout set |

---

## Success Metrics (Overall)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Theme iteration time | < 5 seconds | Time from edit to preview |
| Gate pass rate | +15% | Before/after prompt engineering |
| Style outliers detected | 90% | Manual validation |
| Theme creation time | -50% | With discovery vs manual |
| Designer satisfaction | 4/5 | Survey post-implementation |

---

## Appendix: File Structure

```
kernel/src/cyntra/fab/
├── theme_preview_server.py    # Phase 1
├── moodboard_generator.py     # Phase 2
├── critics/
│   └── world_consistency.py   # Phase 3
├── theme_discovery.py         # Phase 4
└── theme_prompts.py           # Phase 5

fab/vault/godot/
├── shaders/
│   └── theme_dynamic.gdshader # Phase 1
└── scripts/
    ├── ThemeUniformBus.gd     # Phase 1
    └── ThemeWSListener.gd     # Phase 1

apps/desktop/src/
├── hooks/
│   └── useThemePreview.ts     # Phase 1
└── features/art-direction/
    ├── ThemeLivePreview.tsx   # Phase 1
    └── MoodboardGenerator.tsx # Phase 2

kernel/schemas/fab/
└── world-consistency-gate.schema.json  # Phase 3
```
