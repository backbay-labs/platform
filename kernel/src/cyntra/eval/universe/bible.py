"""
Universe Bible - Core schema for consistent universe development.

A Universe Bible defines everything needed to generate consistent content:
- Characters with physical descriptions, personalities, and visual references
- Locations with atmosphere, visual style, and mood
- Overall style guide (colors, lighting, aesthetic)
- Lore and world rules

This enables:
- Consistent character generation across unlimited videos
- Coherent world-building with persistent environments
- Episodic content creation (mini-series, cinematics)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml


@dataclass
class StyleGuide:
    """Visual style configuration for the universe."""

    aesthetic: str  # e.g., "dark fantasy, gothic architecture, volumetric fog"
    color_palette: list[str] = field(default_factory=list)  # Hex colors
    lighting: str = ""  # e.g., "dramatic chiaroscuro, god rays"
    references: list[str] = field(default_factory=list)  # Reference works
    negative_prompts: list[str] = field(default_factory=list)  # What to avoid

    def to_prompt_suffix(self) -> str:
        """Generate prompt suffix from style guide."""
        parts = [self.aesthetic]
        if self.lighting:
            parts.append(self.lighting)
        return ", ".join(parts)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> StyleGuide:
        return cls(
            aesthetic=data.get("aesthetic", ""),
            color_palette=data.get("color_palette", []),
            lighting=data.get("lighting", ""),
            references=data.get("references", []),
            negative_prompts=data.get("negative_prompts", []),
        )


@dataclass
class CharacterPhysical:
    """Physical description of a character."""

    height: str = ""
    build: str = ""
    hair: str = ""
    eyes: str = ""
    skin: str = ""
    distinguishing_features: str = ""
    clothing: str = ""
    accessories: list[str] = field(default_factory=list)

    def to_prompt(self) -> str:
        """Generate character description for prompts."""
        parts = []
        if self.height:
            parts.append(self.height)
        if self.build:
            parts.append(self.build)
        if self.hair:
            parts.append(f"{self.hair} hair")
        if self.eyes:
            parts.append(f"{self.eyes} eyes")
        if self.skin:
            parts.append(f"{self.skin} skin")
        if self.distinguishing_features:
            parts.append(self.distinguishing_features)
        if self.clothing:
            parts.append(f"wearing {self.clothing}")
        return ", ".join(parts)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CharacterPhysical:
        return cls(
            height=data.get("height", ""),
            build=data.get("build", ""),
            hair=data.get("hair", ""),
            eyes=data.get("eyes", ""),
            skin=data.get("skin", ""),
            distinguishing_features=data.get("distinguishing_features", ""),
            clothing=data.get("clothing", ""),
            accessories=data.get("accessories", []),
        )


@dataclass
class Character:
    """A character in the universe."""

    id: str
    name: str
    role: str  # protagonist, antagonist, supporting, etc.
    physical: CharacterPhysical
    personality: str = ""
    backstory: str = ""
    arc: str = ""  # Character arc description
    voice: str = ""  # Voice description for audio
    trigger_word: str = ""  # LoRA trigger word

    # Asset paths (relative to universe dir)
    lora_path: str | None = None
    reference_images: list[str] = field(default_factory=list)

    def to_full_prompt(self) -> str:
        """Generate full character prompt for image/video generation."""
        parts = [self.name, self.physical.to_prompt()]
        if self.personality:
            parts.append(self.personality)
        return ", ".join(parts)

    def get_trigger(self) -> str:
        """Get LoRA trigger word."""
        if self.trigger_word:
            return self.trigger_word
        return self.name.lower().replace(" ", "_")

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Character:
        physical_data = data.get("physical", {})
        return cls(
            id=data.get("id", ""),
            name=data.get("name", ""),
            role=data.get("role", ""),
            physical=CharacterPhysical.from_dict(physical_data),
            personality=data.get("personality", ""),
            backstory=data.get("backstory", ""),
            arc=data.get("arc", ""),
            voice=data.get("voice", ""),
            trigger_word=data.get("trigger_word", ""),
            lora_path=data.get("lora_path"),
            reference_images=data.get("reference_images", []),
        )


@dataclass
class Location:
    """A location in the universe."""

    id: str
    name: str
    description: str
    visual_notes: str = ""  # Specific visual details
    mood: str = ""  # Emotional atmosphere
    time_of_day: str = ""  # Default time of day
    weather: str = ""  # Default weather

    # Asset paths
    lora_path: str | None = None
    reference_images: list[str] = field(default_factory=list)

    def to_prompt(self) -> str:
        """Generate location prompt for generation."""
        parts = [self.name, self.description]
        if self.visual_notes:
            parts.append(self.visual_notes)
        if self.mood:
            parts.append(f"{self.mood} atmosphere")
        if self.time_of_day:
            parts.append(self.time_of_day)
        if self.weather:
            parts.append(self.weather)
        return ", ".join(parts)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Location:
        return cls(
            id=data.get("id", ""),
            name=data.get("name", ""),
            description=data.get("description", ""),
            visual_notes=data.get("visual_notes", ""),
            mood=data.get("mood", ""),
            time_of_day=data.get("time_of_day", ""),
            weather=data.get("weather", ""),
            lora_path=data.get("lora_path"),
            reference_images=data.get("reference_images", []),
        )


@dataclass
class Lore:
    """World lore and rules."""

    history: str = ""
    factions: list[dict[str, Any]] = field(default_factory=list)
    magic_system: str = ""
    technology_level: str = ""
    rules: list[str] = field(default_factory=list)  # World rules/constraints

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Lore:
        return cls(
            history=data.get("history", ""),
            factions=data.get("factions", []),
            magic_system=data.get("magic_system", ""),
            technology_level=data.get("technology_level", ""),
            rules=data.get("rules", []),
        )


@dataclass
class AudioStyle:
    """Audio/music style for the universe."""

    music_style: str = ""
    signature_instruments: list[str] = field(default_factory=list)
    tempo: str = ""  # e.g., "slow, building to epic"
    vocal_style: str = ""  # e.g., "ethereal choir, whispered"

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioStyle:
        return cls(
            music_style=data.get("music_style", ""),
            signature_instruments=data.get("signature_instruments", []),
            tempo=data.get("tempo", ""),
            vocal_style=data.get("vocal_style", ""),
        )


@dataclass
class UniverseBible:
    """
    Complete Universe Bible for consistent content generation.

    Contains all canonical information about a universe:
    - Style guide for visual consistency
    - Characters with full descriptions
    - Locations with atmosphere
    - Lore and world rules
    - Audio style
    """

    name: str
    version: str
    description: str = ""

    style: StyleGuide = field(default_factory=lambda: StyleGuide(aesthetic=""))
    characters: list[Character] = field(default_factory=list)
    locations: list[Location] = field(default_factory=list)
    lore: Lore = field(default_factory=Lore)
    audio: AudioStyle = field(default_factory=AudioStyle)

    # Paths
    bible_path: Path | None = None
    universe_dir: Path | None = None

    def get_character(self, char_id: str) -> Character | None:
        """Get character by ID."""
        for char in self.characters:
            if char.id == char_id:
                return char
        return None

    def get_character_by_name(self, name: str) -> Character | None:
        """Get character by name (case-insensitive)."""
        name_lower = name.lower()
        for char in self.characters:
            if char.name.lower() == name_lower:
                return char
        return None

    def get_location(self, loc_id: str) -> Location | None:
        """Get location by ID."""
        for loc in self.locations:
            if loc.id == loc_id:
                return loc
        return None

    def get_location_by_name(self, name: str) -> Location | None:
        """Get location by name (case-insensitive)."""
        name_lower = name.lower()
        for loc in self.locations:
            if loc.name.lower() == name_lower:
                return loc
        return None

    def resolve_path(self, relative_path: str) -> Path:
        """Resolve a relative path against the universe directory."""
        if self.universe_dir is None:
            raise ValueError("Universe directory not set")
        return self.universe_dir / relative_path

    def character_ids(self) -> list[str]:
        """Get list of all character IDs."""
        return [c.id for c in self.characters]

    def location_ids(self) -> list[str]:
        """Get list of all location IDs."""
        return [l.id for l in self.locations]

    @classmethod
    def from_dict(cls, data: dict[str, Any], bible_path: Path | None = None) -> UniverseBible:
        """Create UniverseBible from dictionary."""
        style_data = data.get("style", {})
        lore_data = data.get("lore", {})
        audio_data = data.get("audio", {})

        characters = [
            Character.from_dict(c) for c in data.get("characters", [])
        ]
        locations = [
            Location.from_dict(l) for l in data.get("locations", [])
        ]

        universe_dir = bible_path.parent if bible_path else None

        return cls(
            name=data.get("name", ""),
            version=data.get("version", "1.0.0"),
            description=data.get("description", ""),
            style=StyleGuide.from_dict(style_data),
            characters=characters,
            locations=locations,
            lore=Lore.from_dict(lore_data),
            audio=AudioStyle.from_dict(audio_data),
            bible_path=bible_path,
            universe_dir=universe_dir,
        )

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dictionary."""
        return {
            "name": self.name,
            "version": self.version,
            "description": self.description,
            "style": {
                "aesthetic": self.style.aesthetic,
                "color_palette": self.style.color_palette,
                "lighting": self.style.lighting,
                "references": self.style.references,
                "negative_prompts": self.style.negative_prompts,
            },
            "characters": [
                {
                    "id": c.id,
                    "name": c.name,
                    "role": c.role,
                    "physical": {
                        "height": c.physical.height,
                        "build": c.physical.build,
                        "hair": c.physical.hair,
                        "eyes": c.physical.eyes,
                        "skin": c.physical.skin,
                        "distinguishing_features": c.physical.distinguishing_features,
                        "clothing": c.physical.clothing,
                        "accessories": c.physical.accessories,
                    },
                    "personality": c.personality,
                    "backstory": c.backstory,
                    "arc": c.arc,
                    "voice": c.voice,
                    "trigger_word": c.trigger_word,
                    "lora_path": c.lora_path,
                    "reference_images": c.reference_images,
                }
                for c in self.characters
            ],
            "locations": [
                {
                    "id": l.id,
                    "name": l.name,
                    "description": l.description,
                    "visual_notes": l.visual_notes,
                    "mood": l.mood,
                    "time_of_day": l.time_of_day,
                    "weather": l.weather,
                    "lora_path": l.lora_path,
                    "reference_images": l.reference_images,
                }
                for l in self.locations
            ],
            "lore": {
                "history": self.lore.history,
                "factions": self.lore.factions,
                "magic_system": self.lore.magic_system,
                "technology_level": self.lore.technology_level,
                "rules": self.lore.rules,
            },
            "audio": {
                "music_style": self.audio.music_style,
                "signature_instruments": self.audio.signature_instruments,
                "tempo": self.audio.tempo,
                "vocal_style": self.audio.vocal_style,
            },
        }


def load_bible(path: Path) -> UniverseBible:
    """Load a Universe Bible from YAML file."""
    if not path.exists():
        raise FileNotFoundError(f"Bible not found: {path}")

    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f)

    return UniverseBible.from_dict(data, bible_path=path)


def save_bible(bible: UniverseBible, path: Path) -> None:
    """Save a Universe Bible to YAML file."""
    with open(path, "w", encoding="utf-8") as f:
        yaml.dump(bible.to_dict(), f, default_flow_style=False, sort_keys=False)
