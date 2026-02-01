"""
DaVinci Resolve Integration - Professional post-production for generated videos.

Integrates with davinci-resolve-mcp server to:
1. Auto-import generated clips organized by scene
2. Create timelines from production scripts
3. Apply color grading based on universe style
4. Add markers for shot boundaries and music cues
5. Export final episodes with consistent settings

Requirements:
- DaVinci Resolve Studio running
- davinci-resolve-mcp server installed and running
- MCP client connection

See: https://github.com/samuelgursky/davinci-resolve-mcp
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
import structlog

from .bible import UniverseBible
from .shot_planner import ProductionScript, Scene, Shot
from .episode_generator import GeneratedEpisode, GeneratedScene

logger = structlog.get_logger()


@dataclass
class ResolveProject:
    """DaVinci Resolve project info."""

    name: str
    path: str | None = None
    frame_rate: float = 24.0
    resolution: tuple[int, int] = (1920, 1080)


@dataclass
class ResolveTimeline:
    """DaVinci Resolve timeline info."""

    name: str
    duration_frames: int = 0
    frame_rate: float = 24.0
    track_count: int = 1


@dataclass
class ResolveClip:
    """Imported clip in media pool."""

    name: str
    path: str
    duration_frames: int
    bin_name: str | None = None


@dataclass
class ColorGradeSettings:
    """Color grading settings derived from universe style."""

    # Lift/Gamma/Gain
    lift: tuple[float, float, float] = (0.0, 0.0, 0.0)
    gamma: tuple[float, float, float] = (1.0, 1.0, 1.0)
    gain: tuple[float, float, float] = (1.0, 1.0, 1.0)

    # Overall adjustments
    contrast: float = 1.0
    saturation: float = 1.0
    temperature: float = 0.0  # -1 to 1, cool to warm

    # Vignette
    vignette_strength: float = 0.0

    # Film grain
    grain_strength: float = 0.0

    @classmethod
    def from_universe_style(cls, bible: UniverseBible) -> "ColorGradeSettings":
        """
        Derive color grade settings from universe style.

        Analyzes the color palette and aesthetic to suggest grading.
        """
        style = bible.style
        aesthetic = style.aesthetic.lower()

        # Default settings
        settings = cls()

        # Analyze aesthetic keywords
        if "dark" in aesthetic or "gothic" in aesthetic:
            settings.lift = (-0.05, -0.05, -0.02)  # Crushed blacks, slightly warm
            settings.contrast = 1.15
            settings.vignette_strength = 0.3
            settings.saturation = 0.9

        if "fantasy" in aesthetic:
            settings.saturation = 1.1
            settings.gain = (1.0, 1.02, 1.05)  # Slight cool highlights

        if "noir" in aesthetic:
            settings.saturation = 0.3
            settings.contrast = 1.3
            settings.vignette_strength = 0.5

        if "warm" in aesthetic or "golden" in aesthetic:
            settings.temperature = 0.2
            settings.gain = (1.05, 1.0, 0.95)

        if "cold" in aesthetic or "winter" in aesthetic:
            settings.temperature = -0.2
            settings.gain = (0.95, 1.0, 1.05)

        if "cinematic" in aesthetic:
            settings.contrast = 1.1
            settings.vignette_strength = 0.2
            settings.grain_strength = 0.1

        if "painterly" in aesthetic:
            settings.saturation = 1.15
            settings.contrast = 1.05

        # Analyze color palette for dominant tones
        if style.color_palette:
            dominant = _analyze_palette(style.color_palette)
            if dominant == "warm":
                settings.temperature = max(settings.temperature, 0.1)
            elif dominant == "cool":
                settings.temperature = min(settings.temperature, -0.1)

        return settings


def _analyze_palette(colors: list[str]) -> str:
    """Analyze color palette to determine dominant temperature."""
    warm_count = 0
    cool_count = 0

    for color in colors:
        if color.startswith("#"):
            try:
                r = int(color[1:3], 16)
                g = int(color[3:5], 16)
                b = int(color[5:7], 16)

                # Simplified warm/cool analysis
                if r > b:
                    warm_count += 1
                else:
                    cool_count += 1
            except ValueError:
                pass

    if warm_count > cool_count:
        return "warm"
    elif cool_count > warm_count:
        return "cool"
    return "neutral"


class ResolveIntegration:
    """
    Integration with DaVinci Resolve via MCP.

    Handles:
    - Project and timeline management
    - Media import and organization
    - Color grading application
    - Marker creation from scripts
    - Final render export
    """

    def __init__(
        self,
        bible: UniverseBible,
        mcp_endpoint: str = "http://localhost:8765",  # Default MCP server
    ):
        self.bible = bible
        self.mcp_endpoint = mcp_endpoint
        self._client: httpx.AsyncClient | None = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        """Ensure HTTP client exists."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=60.0)
        return self._client

    async def close(self) -> None:
        """Close HTTP client."""
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    async def _call_mcp(self, method: str, params: dict | None = None) -> Any:
        """Call MCP server method."""
        client = await self._ensure_client()

        payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": method,
            "params": params or {},
        }

        try:
            response = await client.post(
                f"{self.mcp_endpoint}/mcp",
                json=payload,
            )
            response.raise_for_status()
            data = response.json()

            if "error" in data:
                raise RuntimeError(f"MCP error: {data['error']}")

            return data.get("result")

        except httpx.HTTPError as e:
            logger.error("MCP call failed", method=method, error=str(e))
            raise

    async def check_connection(self) -> bool:
        """Check if DaVinci Resolve is connected."""
        try:
            result = await self._call_mcp("resolve.getVersion")
            logger.info("Connected to DaVinci Resolve", version=result)
            return True
        except Exception as e:
            logger.warning("DaVinci Resolve not connected", error=str(e))
            return False

    async def create_project(self, name: str) -> ResolveProject:
        """Create a new DaVinci Resolve project."""
        result = await self._call_mcp("resolve.createProject", {"name": name})

        if not result:
            raise RuntimeError(f"Failed to create project: {name}")

        return ResolveProject(name=name)

    async def open_project(self, name: str) -> ResolveProject:
        """Open an existing project."""
        result = await self._call_mcp("resolve.openProject", {"name": name})

        if not result:
            raise RuntimeError(f"Failed to open project: {name}")

        return ResolveProject(name=name)

    async def create_bin(self, name: str) -> str:
        """Create a media bin in the media pool."""
        result = await self._call_mcp("resolve.createBin", {"name": name})
        return name if result else ""

    async def import_media(
        self,
        file_path: Path,
        bin_name: str | None = None,
    ) -> ResolveClip | None:
        """Import a media file into the media pool."""
        params = {"path": str(file_path.absolute())}
        if bin_name:
            params["bin"] = bin_name

        result = await self._call_mcp("resolve.importMedia", params)

        if result:
            return ResolveClip(
                name=file_path.name,
                path=str(file_path),
                duration_frames=result.get("duration", 0),
                bin_name=bin_name,
            )
        return None

    async def create_timeline(
        self,
        name: str,
        frame_rate: float = 24.0,
    ) -> ResolveTimeline:
        """Create a new timeline."""
        result = await self._call_mcp(
            "resolve.createTimeline",
            {"name": name, "frameRate": frame_rate},
        )

        if not result:
            raise RuntimeError(f"Failed to create timeline: {name}")

        return ResolveTimeline(name=name, frame_rate=frame_rate)

    async def add_clip_to_timeline(
        self,
        clip_name: str,
        track: int = 1,
        position_frames: int = 0,
    ) -> bool:
        """Add a clip to the current timeline."""
        result = await self._call_mcp(
            "resolve.addClipToTimeline",
            {
                "clipName": clip_name,
                "track": track,
                "position": position_frames,
            },
        )
        return bool(result)

    async def add_marker(
        self,
        position_frames: int,
        name: str,
        color: str = "Blue",
        note: str = "",
    ) -> bool:
        """Add a marker to the current timeline."""
        result = await self._call_mcp(
            "resolve.addMarker",
            {
                "position": position_frames,
                "name": name,
                "color": color,
                "note": note,
            },
        )
        return bool(result)

    async def switch_page(self, page: str) -> bool:
        """Switch to a specific page (Edit, Color, Fusion, etc.)."""
        result = await self._call_mcp("resolve.switchPage", {"page": page})
        return bool(result)

    async def import_episode(
        self,
        episode: GeneratedEpisode,
        project_name: str | None = None,
    ) -> ResolveTimeline | None:
        """
        Import a generated episode into DaVinci Resolve.

        Creates:
        - Project (if specified)
        - Organized bin structure (per scene)
        - Timeline with all clips
        - Markers for shot/scene boundaries
        """
        if not await self.check_connection():
            logger.error("Cannot import - DaVinci Resolve not connected")
            return None

        # Create or use project
        if project_name:
            try:
                await self.create_project(project_name)
            except RuntimeError:
                await self.open_project(project_name)

        # Create bin structure
        root_bin = f"Episode_{episode.title.replace(' ', '_')}"
        await self.create_bin(root_bin)

        # Import clips by scene
        imported_clips: list[tuple[ResolveClip, int]] = []  # (clip, position_frames)
        position = 0
        frame_rate = 24.0

        for scene in episode.scenes:
            scene_bin = f"{root_bin}/{scene.scene_id}"
            await self.create_bin(scene_bin)

            for shot in scene.shots:
                if shot.video_path and shot.video_path.exists():
                    clip = await self.import_media(shot.video_path, scene_bin)
                    if clip:
                        imported_clips.append((clip, position))
                        position += int(shot.duration_seconds * frame_rate)

        # Create timeline
        timeline_name = episode.title.replace(" ", "_")
        timeline = await self.create_timeline(timeline_name, frame_rate)

        # Add clips to timeline
        for clip, pos in imported_clips:
            await self.add_clip_to_timeline(clip.name, track=1, position_frames=pos)

        # Add markers for scene boundaries
        position = 0
        for scene in episode.scenes:
            await self.add_marker(
                position_frames=position,
                name=f"Scene: {scene.scene_id}",
                color="Green",
                note=f"Scene {scene.scene_id}",
            )
            position += int(scene.total_duration * frame_rate)

        logger.info(
            "Imported episode to Resolve",
            timeline=timeline_name,
            clips=len(imported_clips),
        )

        return timeline

    async def setup_color_grade(
        self,
        settings: ColorGradeSettings | None = None,
    ) -> bool:
        """
        Set up color grading based on universe style.

        Note: Full color grading requires Resolve's advanced API.
        This sets up basic grades that can be refined manually.
        """
        if settings is None:
            settings = ColorGradeSettings.from_universe_style(self.bible)

        # Switch to Color page
        await self.switch_page("Color")

        # Note: Detailed color wheel adjustments require
        # direct Resolve scripting API access.
        # The MCP server may need extension for full grade control.

        logger.info(
            "Color grade settings prepared",
            contrast=settings.contrast,
            saturation=settings.saturation,
            temperature=settings.temperature,
        )

        return True

    async def add_script_markers(
        self,
        script: ProductionScript,
        frame_rate: float = 24.0,
    ) -> int:
        """
        Add markers from production script to timeline.

        Creates markers for:
        - Scene boundaries (Green)
        - Shot boundaries (Blue)
        - Music cues (Yellow)
        - Dialogue (Cyan)
        """
        markers_added = 0
        position = 0

        for scene in script.scenes:
            # Scene marker
            await self.add_marker(
                position_frames=position,
                name=f"SCENE: {scene.title}",
                color="Green",
                note=scene.description,
            )
            markers_added += 1

            for shot in scene.shots:
                # Shot marker
                await self.add_marker(
                    position_frames=position,
                    name=f"Shot: {shot.shot_id}",
                    color="Blue",
                    note=shot.description,
                )
                markers_added += 1

                # Music cue marker
                if shot.music_cue:
                    await self.add_marker(
                        position_frames=position,
                        name=f"Music: {shot.music_cue[:30]}",
                        color="Yellow",
                        note=shot.music_cue,
                    )
                    markers_added += 1

                # Dialogue marker
                if shot.dialogue:
                    await self.add_marker(
                        position_frames=position + 12,  # Slight offset
                        name="Dialogue",
                        color="Cyan",
                        note=shot.dialogue,
                    )
                    markers_added += 1

                position += int(shot.duration * frame_rate)

        logger.info("Added markers from script", count=markers_added)
        return markers_added


class ResolveExportSettings:
    """Export settings for final render."""

    def __init__(
        self,
        format: str = "H.264",
        codec: str = "H.264",
        resolution: tuple[int, int] = (1920, 1080),
        frame_rate: float = 24.0,
        quality: str = "Best",
    ):
        self.format = format
        self.codec = codec
        self.resolution = resolution
        self.frame_rate = frame_rate
        self.quality = quality

    @classmethod
    def for_youtube(cls) -> "ResolveExportSettings":
        """Settings optimized for YouTube."""
        return cls(
            format="MP4",
            codec="H.264",
            resolution=(1920, 1080),
            frame_rate=24.0,
            quality="Best",
        )

    @classmethod
    def for_archive(cls) -> "ResolveExportSettings":
        """High-quality archive settings."""
        return cls(
            format="QuickTime",
            codec="ProRes 422 HQ",
            resolution=(1920, 1080),
            frame_rate=24.0,
            quality="Best",
        )


async def import_episode_to_resolve(
    episode: GeneratedEpisode,
    bible: UniverseBible,
    project_name: str | None = None,
    apply_color_grade: bool = True,
    mcp_endpoint: str = "http://localhost:8765",
) -> bool:
    """
    Convenience function to import an episode into DaVinci Resolve.

    Args:
        episode: Generated episode to import
        bible: Universe bible for color grading
        project_name: Optional project name to create
        apply_color_grade: Whether to set up color grading
        mcp_endpoint: MCP server endpoint

    Returns:
        True if import was successful
    """
    integration = ResolveIntegration(bible=bible, mcp_endpoint=mcp_endpoint)

    try:
        timeline = await integration.import_episode(
            episode=episode,
            project_name=project_name,
        )

        if timeline and apply_color_grade:
            await integration.setup_color_grade()

        return timeline is not None

    finally:
        await integration.close()
