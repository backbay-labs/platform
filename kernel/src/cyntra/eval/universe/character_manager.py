"""
Character Manager - Consistent character generation and management.

Key insight from research (arXiv:2512.16954):
- Visual anchors are ESSENTIAL for character consistency
- Removing I2I seed frame drops consistency from 7.99 → 0.55
- Need both: LoRA for style + reference image for anchor

Pipeline:
1. Generate character reference sheet (multi-view)
2. Train character LoRA (optional, improves consistency)
3. Use reference images as I2I anchors for video generation
"""

from __future__ import annotations

import asyncio
import base64
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
import structlog

from .bible import Character, UniverseBible

logger = structlog.get_logger()


@dataclass
class CharacterSheet:
    """Generated character reference sheet."""

    character_id: str
    front_view: Path | None = None
    side_view: Path | None = None
    three_quarter_view: Path | None = None
    expression_sheet: Path | None = None
    detail_closeups: list[Path] | None = None

    def all_images(self) -> list[Path]:
        """Get all generated images."""
        images = []
        if self.front_view:
            images.append(self.front_view)
        if self.side_view:
            images.append(self.side_view)
        if self.three_quarter_view:
            images.append(self.three_quarter_view)
        if self.expression_sheet:
            images.append(self.expression_sheet)
        if self.detail_closeups:
            images.extend(self.detail_closeups)
        return images


@dataclass
class LoRATrainingConfig:
    """Configuration for LoRA training."""

    base_model: str = "ltx-2-19b-dev"
    output_name: str = ""
    training_data: list[Path] | None = None
    lora_rank: int = 64
    learning_rate: float = 1e-4
    num_steps: int = 1000
    trigger_word: str = ""
    resolution: int = 512


class CharacterManager:
    """
    Manage character consistency for video generation.

    Handles:
    - Character sheet generation (DALL-E or other image gen)
    - LoRA training for character consistency
    - Reference image management
    """

    def __init__(
        self,
        bible: UniverseBible,
        openai_api_key: str | None = None,
        output_dir: Path | None = None,
    ):
        self.bible = bible
        self.openai_api_key = openai_api_key or os.environ.get("OPENAI_API_KEY")
        self.output_dir = output_dir or (bible.universe_dir / "assets" if bible.universe_dir else Path("assets"))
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

    async def generate_character_sheet(
        self,
        character: Character,
        views: list[str] | None = None,
    ) -> CharacterSheet:
        """
        Generate multi-view character reference sheet.

        Views:
        - front: Front view, full body, neutral pose
        - side: Side profile, full body
        - three_quarter: 3/4 view, dynamic pose
        - expression: Expression sheet with multiple faces
        """
        views = views or ["front", "side", "three_quarter", "expression"]

        char_dir = self.output_dir / "characters" / character.id
        char_dir.mkdir(parents=True, exist_ok=True)

        sheet = CharacterSheet(character_id=character.id)
        base_prompt = self._build_character_prompt(character)
        style_suffix = self.bible.style.to_prompt_suffix()

        view_prompts = {
            "front": f"{base_prompt}, front view, full body, neutral standing pose, character design sheet, {style_suffix}",
            "side": f"{base_prompt}, side profile view, full body, character design sheet, {style_suffix}",
            "three_quarter": f"{base_prompt}, three-quarter view, dynamic action pose, character design, {style_suffix}",
            "expression": f"{base_prompt}, expression sheet, 6 facial expressions in a grid, portrait, {style_suffix}",
        }

        tasks = []
        for view in views:
            if view in view_prompts:
                output_path = char_dir / f"reference_{view}.png"
                tasks.append(self._generate_image(view_prompts[view], output_path))

        results = await asyncio.gather(*tasks, return_exceptions=True)

        for i, view in enumerate(views):
            result = results[i]
            if isinstance(result, Exception):
                logger.error("Failed to generate view", view=view, error=str(result))
                continue

            output_path = char_dir / f"reference_{view}.png"
            if view == "front":
                sheet.front_view = output_path
            elif view == "side":
                sheet.side_view = output_path
            elif view == "three_quarter":
                sheet.three_quarter_view = output_path
            elif view == "expression":
                sheet.expression_sheet = output_path

        logger.info(
            "Generated character sheet",
            character=character.name,
            images=len(sheet.all_images()),
        )

        return sheet

    def _build_character_prompt(self, character: Character) -> str:
        """Build detailed character prompt."""
        parts = [character.name]

        # Physical description
        phys = character.physical
        if phys.height:
            parts.append(phys.height)
        if phys.build:
            parts.append(phys.build)
        if phys.hair:
            parts.append(f"{phys.hair} hair")
        if phys.eyes:
            parts.append(f"{phys.eyes} eyes")
        if phys.skin:
            parts.append(phys.skin)
        if phys.distinguishing_features:
            parts.append(phys.distinguishing_features)
        if phys.clothing:
            parts.append(f"wearing {phys.clothing}")

        return ", ".join(parts)

    async def _generate_image(
        self,
        prompt: str,
        output_path: Path,
        size: str = "1792x1024",
        quality: str = "hd",
    ) -> Path:
        """Generate image using DALL-E 3."""
        if not self.openai_api_key:
            raise ValueError("OpenAI API key required for image generation")

        client = await self._ensure_client()

        response = await client.post(
            "https://api.openai.com/v1/images/generations",
            headers={
                "Authorization": f"Bearer {self.openai_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "dall-e-3",
                "prompt": prompt,
                "n": 1,
                "size": size,
                "quality": quality,
                "response_format": "url",
            },
        )

        response.raise_for_status()
        data = response.json()

        if "error" in data:
            raise RuntimeError(f"DALL-E error: {data['error']}")

        image_url = data["data"][0]["url"]

        # Download image
        img_response = await client.get(image_url)
        img_response.raise_for_status()

        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(img_response.content)

        logger.debug("Generated image", path=str(output_path))
        return output_path

    async def ensure_character_assets(
        self,
        character_id: str,
        generate_missing: bool = True,
    ) -> Character:
        """
        Ensure character has required assets for consistent generation.

        Creates:
        - Reference images if missing
        - Updates character object with paths
        """
        character = self.bible.get_character(character_id)
        if character is None:
            raise ValueError(f"Character not found: {character_id}")

        # Check if reference images exist
        has_references = bool(character.reference_images)
        if has_references:
            # Verify files exist
            for ref_path in character.reference_images:
                full_path = self.bible.resolve_path(ref_path)
                if not full_path.exists():
                    has_references = False
                    break

        if not has_references and generate_missing:
            logger.info("Generating character sheet", character=character.name)
            sheet = await self.generate_character_sheet(character)

            # Update character with new reference paths
            new_refs = []
            for img_path in sheet.all_images():
                if self.bible.universe_dir:
                    rel_path = img_path.relative_to(self.bible.universe_dir)
                    new_refs.append(str(rel_path))
                else:
                    new_refs.append(str(img_path))

            character.reference_images = new_refs

        return character

    def get_reference_images(self, character_id: str) -> list[Path]:
        """Get resolved paths to character reference images."""
        character = self.bible.get_character(character_id)
        if character is None:
            return []

        paths = []
        for ref_path in character.reference_images:
            if self.bible.universe_dir:
                full_path = self.bible.universe_dir / ref_path
            else:
                full_path = Path(ref_path)

            if full_path.exists():
                paths.append(full_path)

        return paths

    def get_best_reference(self, character_id: str) -> Path | None:
        """Get the best reference image for a character (prefer front view)."""
        refs = self.get_reference_images(character_id)
        if not refs:
            return None

        # Prefer front view
        for ref in refs:
            if "front" in ref.name.lower():
                return ref

        # Fall back to first available
        return refs[0]


class LocationManager:
    """Manage location assets for consistent environment generation."""

    def __init__(
        self,
        bible: UniverseBible,
        openai_api_key: str | None = None,
        output_dir: Path | None = None,
    ):
        self.bible = bible
        self.openai_api_key = openai_api_key or os.environ.get("OPENAI_API_KEY")
        self.output_dir = output_dir or (bible.universe_dir / "assets" if bible.universe_dir else Path("assets"))
        self._client: httpx.AsyncClient | None = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=120.0)
        return self._client

    async def generate_location_references(
        self,
        location_id: str,
        num_views: int = 3,
    ) -> list[Path]:
        """Generate reference images for a location."""
        from .bible import Location

        location = self.bible.get_location(location_id)
        if location is None:
            raise ValueError(f"Location not found: {location_id}")

        loc_dir = self.output_dir / "locations" / location_id
        loc_dir.mkdir(parents=True, exist_ok=True)

        prompt_base = location.to_prompt()
        style_suffix = self.bible.style.to_prompt_suffix()

        views = [
            f"{prompt_base}, wide establishing shot, cinematic, {style_suffix}",
            f"{prompt_base}, medium shot, detailed environment, {style_suffix}",
            f"{prompt_base}, dramatic angle, atmospheric, {style_suffix}",
        ]

        paths = []
        for i, prompt in enumerate(views[:num_views]):
            output_path = loc_dir / f"reference_{i:02d}.png"
            try:
                await self._generate_image(prompt, output_path)
                paths.append(output_path)
            except Exception as e:
                logger.error("Failed to generate location view", error=str(e))

        return paths

    async def _generate_image(self, prompt: str, output_path: Path) -> Path:
        """Generate image using DALL-E 3."""
        if not self.openai_api_key:
            raise ValueError("OpenAI API key required")

        client = await self._ensure_client()

        response = await client.post(
            "https://api.openai.com/v1/images/generations",
            headers={
                "Authorization": f"Bearer {self.openai_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "dall-e-3",
                "prompt": prompt,
                "n": 1,
                "size": "1792x1024",
                "quality": "hd",
            },
        )

        response.raise_for_status()
        data = response.json()
        image_url = data["data"][0]["url"]

        img_response = await client.get(image_url)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(img_response.content)

        return output_path
