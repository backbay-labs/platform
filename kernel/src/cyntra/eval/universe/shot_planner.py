"""
Shot Planner - LLM-powered production script and shot breakdown.

Pipeline:
1. Story prompt → LLM generates production script (JSON blueprint)
2. Blueprint → Shot breakdown with camera/character/action details
3. Each shot → Initial frame (I2I) → Video generation (I2V)

Camera LoRAs from LTX-2:
- dolly_in, dolly_out
- dolly_left, dolly_right
- jib_up, jib_down
- static (no movement)
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import httpx
import structlog

from .bible import UniverseBible, Character, Location

logger = structlog.get_logger()


class CameraMovement(str, Enum):
    """Available camera LoRAs for LTX-2."""

    STATIC = "static"
    DOLLY_IN = "dolly_in"
    DOLLY_OUT = "dolly_out"
    DOLLY_LEFT = "dolly_left"
    DOLLY_RIGHT = "dolly_right"
    JIB_UP = "jib_up"
    JIB_DOWN = "jib_down"


class ShotType(str, Enum):
    """Standard cinematography shot types."""

    EXTREME_WIDE = "extreme_wide"
    WIDE = "wide"
    FULL = "full"
    MEDIUM = "medium"
    MEDIUM_CLOSE = "medium_close"
    CLOSE_UP = "close_up"
    EXTREME_CLOSE_UP = "extreme_close_up"
    OVER_SHOULDER = "over_shoulder"
    POV = "pov"


@dataclass
class Shot:
    """A single shot in a scene."""

    shot_id: str
    duration: float  # seconds
    description: str

    # Visual elements
    characters: list[str] = field(default_factory=list)  # Character IDs
    location_id: str = ""
    time_of_day: str = ""
    weather: str = ""

    # Camera
    shot_type: ShotType = ShotType.MEDIUM
    camera_movement: CameraMovement = CameraMovement.STATIC
    camera_notes: str = ""

    # Action and dialogue
    action: str = ""
    dialogue: str = ""
    emotion: str = ""

    # Audio
    music_cue: str = ""
    sfx: list[str] = field(default_factory=list)

    # Generation hints
    prompt_override: str = ""  # Optional full prompt override
    negative_prompt: str = ""

    def to_video_prompt(self, bible: UniverseBible) -> str:
        """Generate video generation prompt for this shot."""
        parts = []

        # Add character descriptions
        for char_id in self.characters:
            char = bible.get_character(char_id)
            if char:
                parts.append(char.to_full_prompt())

        # Add location
        if self.location_id:
            loc = bible.get_location(self.location_id)
            if loc:
                parts.append(loc.to_prompt())

        # Add time/weather overrides
        if self.time_of_day:
            parts.append(self.time_of_day)
        if self.weather:
            parts.append(self.weather)

        # Add action
        if self.action:
            parts.append(self.action)

        # Add shot type
        shot_descriptions = {
            ShotType.EXTREME_WIDE: "extreme wide shot, vast landscape",
            ShotType.WIDE: "wide shot, establishing",
            ShotType.FULL: "full body shot",
            ShotType.MEDIUM: "medium shot, waist up",
            ShotType.MEDIUM_CLOSE: "medium close-up, chest up",
            ShotType.CLOSE_UP: "close-up shot, face",
            ShotType.EXTREME_CLOSE_UP: "extreme close-up, eyes or detail",
            ShotType.OVER_SHOULDER: "over the shoulder shot",
            ShotType.POV: "point of view shot, first person",
        }
        parts.append(shot_descriptions.get(self.shot_type, ""))

        # Add emotion if specified
        if self.emotion:
            parts.append(f"{self.emotion} mood")

        # Add style suffix
        parts.append(bible.style.to_prompt_suffix())

        return ", ".join(filter(None, parts))

    def get_camera_lora(self) -> str | None:
        """Get the camera LoRA path for this shot's movement."""
        if self.camera_movement == CameraMovement.STATIC:
            return None

        # LTX-2 camera LoRA naming convention
        lora_map = {
            CameraMovement.DOLLY_IN: "camera_dolly_in",
            CameraMovement.DOLLY_OUT: "camera_dolly_out",
            CameraMovement.DOLLY_LEFT: "camera_dolly_left",
            CameraMovement.DOLLY_RIGHT: "camera_dolly_right",
            CameraMovement.JIB_UP: "camera_jib_up",
            CameraMovement.JIB_DOWN: "camera_jib_down",
        }
        return lora_map.get(self.camera_movement)


@dataclass
class Scene:
    """A scene containing multiple shots."""

    scene_id: str
    title: str
    description: str
    location_id: str
    shots: list[Shot] = field(default_factory=list)

    # Temporal bridging
    bridge_from_previous: bool = True  # Use last frame of previous scene

    def total_duration(self) -> float:
        """Get total scene duration in seconds."""
        return sum(shot.duration for shot in self.shots)


@dataclass
class ProductionScript:
    """Complete production script for an episode/video."""

    title: str
    logline: str  # One-sentence summary
    scenes: list[Scene] = field(default_factory=list)

    # Metadata
    target_duration: float = 0.0  # Target total duration in seconds
    style_notes: str = ""

    def total_duration(self) -> float:
        """Get total script duration."""
        return sum(scene.total_duration() for scene in self.scenes)

    def all_characters(self) -> set[str]:
        """Get all character IDs used in the script."""
        chars = set()
        for scene in self.scenes:
            for shot in scene.shots:
                chars.update(shot.characters)
        return chars

    def all_locations(self) -> set[str]:
        """Get all location IDs used in the script."""
        locs = set()
        for scene in self.scenes:
            locs.add(scene.location_id)
        return locs


SCRIPT_GENERATION_PROMPT = """You are a professional screenwriter and director creating a production script.

Given a story prompt and universe bible, generate a detailed production script in JSON format.

Universe: {universe_name}
Style: {style_description}

Available Characters:
{characters}

Available Locations:
{locations}

Story Prompt: {story_prompt}

Target Duration: {target_duration} seconds

Generate a JSON production script with this exact structure:
{{
    "title": "Episode Title",
    "logline": "One sentence summary",
    "style_notes": "Visual/mood notes for this episode",
    "scenes": [
        {{
            "scene_id": "scene_01",
            "title": "Scene Title",
            "description": "What happens in this scene",
            "location_id": "location_id_from_bible",
            "shots": [
                {{
                    "shot_id": "scene_01_shot_01",
                    "duration": 3.0,
                    "description": "Visual description",
                    "characters": ["character_id"],
                    "shot_type": "medium",
                    "camera_movement": "static",
                    "action": "What the character is doing",
                    "dialogue": "Optional dialogue",
                    "emotion": "mood/emotion",
                    "music_cue": "Music description",
                    "sfx": ["sound effect"]
                }}
            ]
        }}
    ]
}}

Shot types: extreme_wide, wide, full, medium, medium_close, close_up, extreme_close_up, over_shoulder, pov
Camera movements: static, dolly_in, dolly_out, dolly_left, dolly_right, jib_up, jib_down

Guidelines:
- Each shot should be 2-5 seconds for video generation
- Use establishing shots at the start of scenes
- Vary shot types for visual interest
- Use camera movement sparingly for dramatic effect
- Include emotional beats and pacing
- Ensure character consistency by referencing their IDs

Return ONLY valid JSON, no markdown or explanation."""


class ShotPlanner:
    """
    Plan shots and generate production scripts using LLM.

    Handles:
    - Script generation from story prompts
    - Shot breakdown with camera/character details
    - Temporal bridging between scenes
    """

    def __init__(
        self,
        bible: UniverseBible,
        openai_api_key: str | None = None,
        model: str = "gpt-4o",
    ):
        self.bible = bible
        self.openai_api_key = openai_api_key or os.environ.get("OPENAI_API_KEY")
        self.model = model
        self._client: httpx.AsyncClient | None = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        """Ensure HTTP client exists."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=120.0)
        return self._client

    async def close(self) -> None:
        """Close HTTP client."""
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    async def generate_script(
        self,
        story_prompt: str,
        target_duration: float = 60.0,
    ) -> ProductionScript:
        """
        Generate a production script from a story prompt.

        Args:
            story_prompt: Natural language description of the story/episode
            target_duration: Target video duration in seconds

        Returns:
            ProductionScript with scenes and shots
        """
        if not self.openai_api_key:
            raise ValueError("OpenAI API key required for script generation")

        # Build character list
        characters_desc = "\n".join([
            f"- {c.id}: {c.name} ({c.role}) - {c.physical.to_prompt()}"
            for c in self.bible.characters
        ])

        # Build location list
        locations_desc = "\n".join([
            f"- {l.id}: {l.name} - {l.description}"
            for l in self.bible.locations
        ])

        prompt = SCRIPT_GENERATION_PROMPT.format(
            universe_name=self.bible.name,
            style_description=self.bible.style.aesthetic,
            characters=characters_desc or "No characters defined",
            locations=locations_desc or "No locations defined",
            story_prompt=story_prompt,
            target_duration=target_duration,
        )

        client = await self._ensure_client()

        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {self.openai_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": self.model,
                "messages": [
                    {"role": "system", "content": "You are a professional film director and screenwriter."},
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.7,
                "response_format": {"type": "json_object"},
            },
        )

        response.raise_for_status()
        data = response.json()

        script_json = json.loads(data["choices"][0]["message"]["content"])

        return self._parse_script(script_json)

    def _parse_script(self, data: dict[str, Any]) -> ProductionScript:
        """Parse JSON script data into ProductionScript."""
        scenes = []

        for scene_data in data.get("scenes", []):
            shots = []
            for shot_data in scene_data.get("shots", []):
                shot = Shot(
                    shot_id=shot_data.get("shot_id", ""),
                    duration=float(shot_data.get("duration", 3.0)),
                    description=shot_data.get("description", ""),
                    characters=shot_data.get("characters", []),
                    location_id=scene_data.get("location_id", ""),
                    shot_type=ShotType(shot_data.get("shot_type", "medium")),
                    camera_movement=CameraMovement(shot_data.get("camera_movement", "static")),
                    action=shot_data.get("action", ""),
                    dialogue=shot_data.get("dialogue", ""),
                    emotion=shot_data.get("emotion", ""),
                    music_cue=shot_data.get("music_cue", ""),
                    sfx=shot_data.get("sfx", []),
                )
                shots.append(shot)

            scene = Scene(
                scene_id=scene_data.get("scene_id", ""),
                title=scene_data.get("title", ""),
                description=scene_data.get("description", ""),
                location_id=scene_data.get("location_id", ""),
                shots=shots,
            )
            scenes.append(scene)

        return ProductionScript(
            title=data.get("title", "Untitled"),
            logline=data.get("logline", ""),
            scenes=scenes,
            style_notes=data.get("style_notes", ""),
        )

    def validate_script(self, script: ProductionScript) -> list[str]:
        """
        Validate a script against the universe bible.

        Returns list of warnings/errors.
        """
        issues = []

        # Check all referenced characters exist
        for char_id in script.all_characters():
            if self.bible.get_character(char_id) is None:
                issues.append(f"Unknown character ID: {char_id}")

        # Check all referenced locations exist
        for loc_id in script.all_locations():
            if self.bible.get_location(loc_id) is None:
                issues.append(f"Unknown location ID: {loc_id}")

        # Check shot durations
        for scene in script.scenes:
            for shot in scene.shots:
                if shot.duration < 1.0:
                    issues.append(f"Shot {shot.shot_id} too short ({shot.duration}s)")
                if shot.duration > 10.0:
                    issues.append(f"Shot {shot.shot_id} may be too long ({shot.duration}s)")

        return issues

    def estimate_generation_cost(
        self,
        script: ProductionScript,
        cost_per_second: float = 0.05,  # Rough estimate
    ) -> dict[str, float]:
        """
        Estimate video generation costs.

        Returns dict with cost breakdown.
        """
        total_duration = script.total_duration()
        num_shots = sum(len(scene.shots) for scene in script.scenes)

        # Video generation cost (RunPod A100 + LTX-2 inference time)
        video_cost = total_duration * cost_per_second

        # Initial frame generation (DALL-E or similar)
        frame_cost = num_shots * 0.04  # ~$0.04 per DALL-E image

        # LLM costs (script generation, ~$0.01 per 1k tokens)
        llm_cost = 0.05  # Rough estimate for script generation

        return {
            "video_generation": video_cost,
            "initial_frames": frame_cost,
            "llm_script": llm_cost,
            "total": video_cost + frame_cost + llm_cost,
            "duration_seconds": total_duration,
            "num_shots": num_shots,
        }


def save_script(script: ProductionScript, path: Path) -> None:
    """Save production script to JSON file."""
    data = {
        "title": script.title,
        "logline": script.logline,
        "style_notes": script.style_notes,
        "target_duration": script.target_duration,
        "scenes": [
            {
                "scene_id": scene.scene_id,
                "title": scene.title,
                "description": scene.description,
                "location_id": scene.location_id,
                "bridge_from_previous": scene.bridge_from_previous,
                "shots": [
                    {
                        "shot_id": shot.shot_id,
                        "duration": shot.duration,
                        "description": shot.description,
                        "characters": shot.characters,
                        "location_id": shot.location_id,
                        "time_of_day": shot.time_of_day,
                        "weather": shot.weather,
                        "shot_type": shot.shot_type.value,
                        "camera_movement": shot.camera_movement.value,
                        "camera_notes": shot.camera_notes,
                        "action": shot.action,
                        "dialogue": shot.dialogue,
                        "emotion": shot.emotion,
                        "music_cue": shot.music_cue,
                        "sfx": shot.sfx,
                        "prompt_override": shot.prompt_override,
                        "negative_prompt": shot.negative_prompt,
                    }
                    for shot in scene.shots
                ],
            }
            for scene in script.scenes
        ],
    }

    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def load_script(path: Path) -> ProductionScript:
    """Load production script from JSON file."""
    with open(path, encoding="utf-8") as f:
        data = json.load(f)

    scenes = []
    for scene_data in data.get("scenes", []):
        shots = []
        for shot_data in scene_data.get("shots", []):
            shot = Shot(
                shot_id=shot_data.get("shot_id", ""),
                duration=float(shot_data.get("duration", 3.0)),
                description=shot_data.get("description", ""),
                characters=shot_data.get("characters", []),
                location_id=shot_data.get("location_id", ""),
                time_of_day=shot_data.get("time_of_day", ""),
                weather=shot_data.get("weather", ""),
                shot_type=ShotType(shot_data.get("shot_type", "medium")),
                camera_movement=CameraMovement(shot_data.get("camera_movement", "static")),
                camera_notes=shot_data.get("camera_notes", ""),
                action=shot_data.get("action", ""),
                dialogue=shot_data.get("dialogue", ""),
                emotion=shot_data.get("emotion", ""),
                music_cue=shot_data.get("music_cue", ""),
                sfx=shot_data.get("sfx", []),
                prompt_override=shot_data.get("prompt_override", ""),
                negative_prompt=shot_data.get("negative_prompt", ""),
            )
            shots.append(shot)

        scene = Scene(
            scene_id=scene_data.get("scene_id", ""),
            title=scene_data.get("title", ""),
            description=scene_data.get("description", ""),
            location_id=scene_data.get("location_id", ""),
            shots=shots,
            bridge_from_previous=scene_data.get("bridge_from_previous", True),
        )
        scenes.append(scene)

    return ProductionScript(
        title=data.get("title", "Untitled"),
        logline=data.get("logline", ""),
        scenes=scenes,
        target_duration=data.get("target_duration", 0.0),
        style_notes=data.get("style_notes", ""),
    )
