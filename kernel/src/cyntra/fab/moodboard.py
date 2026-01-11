"""
Moodboard Management System

Handles moodboard ingestion, embedding, and management for art direction.
Supports image upload, URL import, CLIP embedding, and zone annotations.

Usage:
    from cyntra.fab.moodboard import MoodboardManager

    manager = MoodboardManager(theme_dir)
    manager.add_image("reference.jpg", role="palette_dominant")
    similar = manager.find_similar("query.jpg", top_k=5)
"""

import hashlib
import json
import logging
import shutil
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

import yaml

logger = logging.getLogger(__name__)


# Valid roles for moodboard images
VALID_ROLES = [
    "palette_dominant",
    "palette_accent",
    "material_reference",
    "silhouette_reference",
    "lighting_mood",
    "architecture_style",
    "ornamentation",
    "camera_framing",
    "texture_detail",
    "atmosphere",
    "negative",  # What to avoid
]


@dataclass
class Zone:
    """A cropped region within an image for specific reference."""

    id: str
    bbox: tuple[float, float, float, float]  # x, y, width, height (0-1 normalized)
    role: str
    notes: str | None = None


@dataclass
class MoodboardImage:
    """A single image in the moodboard."""

    id: str
    filename: str
    role: str
    weight: float = 1.0
    source_url: str | None = None
    tags: list[str] = field(default_factory=list)
    notes: str | None = None
    zones: list[Zone] = field(default_factory=list)
    embedding: list[float] | None = None
    added_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for YAML serialization."""
        data = {
            "id": self.id,
            "file": self.filename,
            "role": self.role,
            "weight": self.weight,
        }
        if self.source_url:
            data["source_url"] = self.source_url
        if self.tags:
            data["tags"] = self.tags
        if self.notes:
            data["notes"] = self.notes
        if self.zones:
            data["zones"] = [
                {"id": z.id, "bbox": list(z.bbox), "role": z.role}
                for z in self.zones
            ]
        return data


@dataclass
class Moodboard:
    """Complete moodboard for a theme."""

    moodboard_id: str
    theme_id: str
    board_type: str
    status: str  # draft, locked, superseded
    images: list[MoodboardImage] = field(default_factory=list)
    created_at: str | None = None
    locked_at: str | None = None
    version: int = 1

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for YAML serialization."""
        return {
            "schema_version": "1.0",
            "moodboard_id": self.moodboard_id,
            "theme_id": self.theme_id,
            "board_type": self.board_type,
            "status": self.status,
            "created_at": self.created_at,
            "locked_at": self.locked_at,
            "version": self.version,
            "images": [img.to_dict() for img in self.images],
            "acceptance": {
                "min_images": 6,
                "max_images": 24,
                "required_roles": ["palette_dominant", "material_reference", "lighting_mood"],
            },
        }


class CLIPEmbedder:
    """CLIP-based image embedding for similarity search."""

    def __init__(self, model_name: str = "ViT-L/14"):
        self.model_name = model_name
        self._model = None
        self._preprocess = None
        self._device = None

    def _load_model(self):
        """Lazy load CLIP model."""
        if self._model is not None:
            return

        try:
            import clip
            import torch

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            self._model, self._preprocess = clip.load(self.model_name, device=self._device)
            logger.info(f"Loaded CLIP {self.model_name} on {self._device}")
        except ImportError:
            logger.warning("CLIP not available, embeddings will be disabled")
            self._model = None

    def embed_image(self, image_path: Path) -> list[float] | None:
        """Generate CLIP embedding for an image."""
        self._load_model()

        if self._model is None:
            return None

        try:
            import torch
            from PIL import Image

            image = Image.open(image_path).convert("RGB")
            image_input = self._preprocess(image).unsqueeze(0).to(self._device)

            with torch.no_grad():
                features = self._model.encode_image(image_input)
                features = features / features.norm(dim=-1, keepdim=True)

            return features.squeeze().cpu().numpy().tolist()

        except Exception as e:
            logger.error(f"Failed to embed {image_path}: {e}")
            return None

    def embed_text(self, text: str) -> list[float] | None:
        """Generate CLIP embedding for text query."""
        self._load_model()

        if self._model is None:
            return None

        try:
            import clip
            import torch

            text_tokens = clip.tokenize([text]).to(self._device)

            with torch.no_grad():
                features = self._model.encode_text(text_tokens)
                features = features / features.norm(dim=-1, keepdim=True)

            return features.squeeze().cpu().numpy().tolist()

        except Exception as e:
            logger.error(f"Failed to embed text: {e}")
            return None

    def similarity(self, embedding1: list[float], embedding2: list[float]) -> float:
        """Compute cosine similarity between embeddings."""
        import math

        dot = sum(a * b for a, b in zip(embedding1, embedding2))
        norm1 = math.sqrt(sum(a * a for a in embedding1))
        norm2 = math.sqrt(sum(b * b for b in embedding2))

        if norm1 == 0 or norm2 == 0:
            return 0.0

        return dot / (norm1 * norm2)


class MoodboardManager:
    """
    Manages moodboard images for a theme.

    Handles:
    - Image import (file copy, URL download)
    - CLIP embedding generation
    - Similarity search
    - Zone annotations
    - Moodboard locking
    """

    def __init__(
        self,
        theme_dir: Path | str,
        auto_embed: bool = True,
    ):
        """
        Initialize moodboard manager.

        Args:
            theme_dir: Path to theme directory
            auto_embed: Automatically generate CLIP embeddings
        """
        self.theme_dir = Path(theme_dir)
        self.moodboards_dir = self.theme_dir / "moodboards"
        self.images_dir = self.moodboards_dir / "images"
        self.embeddings_dir = self.moodboards_dir / "embeddings"

        # Create directories
        self.images_dir.mkdir(parents=True, exist_ok=True)
        self.embeddings_dir.mkdir(parents=True, exist_ok=True)

        self.auto_embed = auto_embed
        self._embedder = CLIPEmbedder() if auto_embed else None

        # Load or create master moodboard
        self.moodboard = self._load_or_create_moodboard()

    def _get_theme_id(self) -> str:
        """Get theme ID from theme.yaml."""
        theme_yaml = self.theme_dir / "theme.yaml"
        if theme_yaml.exists():
            with open(theme_yaml) as f:
                data = yaml.safe_load(f)
                return data.get("theme_id", self.theme_dir.name)
        return self.theme_dir.name

    def _load_or_create_moodboard(self) -> Moodboard:
        """Load existing moodboard or create new one."""
        moodboard_path = self.moodboards_dir / "moodboard.yaml"

        if moodboard_path.exists():
            return self._load_moodboard(moodboard_path)

        # Create new moodboard
        theme_id = self._get_theme_id()
        return Moodboard(
            moodboard_id=f"{theme_id}_master",
            theme_id=theme_id,
            board_type="master",
            status="draft",
            created_at=datetime.now(UTC).isoformat(),
        )

    def _load_moodboard(self, path: Path) -> Moodboard:
        """Load moodboard from YAML file."""
        with open(path) as f:
            data = yaml.safe_load(f)

        images = []
        for img_data in data.get("images", []):
            zones = [
                Zone(
                    id=z["id"],
                    bbox=tuple(z["bbox"]),
                    role=z["role"],
                    notes=z.get("notes"),
                )
                for z in img_data.get("zones", [])
            ]

            images.append(
                MoodboardImage(
                    id=img_data["id"],
                    filename=img_data["file"],
                    role=img_data["role"],
                    weight=img_data.get("weight", 1.0),
                    source_url=img_data.get("source_url"),
                    tags=img_data.get("tags", []),
                    notes=img_data.get("notes"),
                    zones=zones,
                )
            )

        # Load embeddings
        for img in images:
            embedding_path = self.embeddings_dir / f"{img.id}.json"
            if embedding_path.exists():
                with open(embedding_path) as f:
                    img.embedding = json.load(f)

        return Moodboard(
            moodboard_id=data["moodboard_id"],
            theme_id=data["theme_id"],
            board_type=data["board_type"],
            status=data["status"],
            images=images,
            created_at=data.get("created_at"),
            locked_at=data.get("locked_at"),
            version=data.get("version", 1),
        )

    def save(self):
        """Save moodboard to YAML file."""
        moodboard_path = self.moodboards_dir / "moodboard.yaml"

        with open(moodboard_path, "w") as f:
            yaml.dump(self.moodboard.to_dict(), f, sort_keys=False, allow_unicode=True)

        # Save embeddings separately
        for img in self.moodboard.images:
            if img.embedding:
                embedding_path = self.embeddings_dir / f"{img.id}.json"
                with open(embedding_path, "w") as f:
                    json.dump(img.embedding, f)

    def _generate_image_id(self, source: str) -> str:
        """Generate unique image ID from source."""
        hash_input = f"{source}-{datetime.now().isoformat()}"
        return hashlib.sha256(hash_input.encode()).hexdigest()[:12]

    def add_image(
        self,
        source: str | Path,
        role: str,
        weight: float = 1.0,
        tags: list[str] | None = None,
        notes: str | None = None,
    ) -> MoodboardImage:
        """
        Add an image to the moodboard.

        Args:
            source: File path or URL
            role: Image role (palette_dominant, material_reference, etc.)
            weight: Influence weight (0-1)
            tags: Optional tags for searchability
            notes: Optional notes about why this reference was chosen

        Returns:
            MoodboardImage instance
        """
        if self.moodboard.status == "locked":
            raise ValueError("Cannot add images to locked moodboard")

        if role not in VALID_ROLES:
            raise ValueError(f"Invalid role: {role}. Must be one of {VALID_ROLES}")

        source_str = str(source)
        source_url = None

        # Determine if URL or file
        if source_str.startswith(("http://", "https://")):
            # Download from URL
            image_path = self._download_image(source_str)
            source_url = source_str
        else:
            # Copy local file
            image_path = self._copy_image(Path(source_str))

        # Generate ID and create image record
        image_id = self._generate_image_id(source_str)

        image = MoodboardImage(
            id=image_id,
            filename=image_path.name,
            role=role,
            weight=weight,
            source_url=source_url,
            tags=tags or [],
            notes=notes,
            added_at=datetime.now(UTC).isoformat(),
        )

        # Generate embedding if enabled
        if self.auto_embed and self._embedder:
            full_path = self.images_dir / image_path.name
            image.embedding = self._embedder.embed_image(full_path)

        self.moodboard.images.append(image)
        self.save()

        logger.info(f"Added image {image_id} with role {role}")
        return image

    def _download_image(self, url: str) -> Path:
        """Download image from URL."""
        # Extract filename from URL or generate one
        url_path = url.split("?")[0]  # Remove query params
        ext = Path(url_path).suffix or ".jpg"
        filename = f"{hashlib.sha256(url.encode()).hexdigest()[:16]}{ext}"

        dest_path = self.images_dir / filename

        logger.info(f"Downloading {url} to {dest_path}")

        try:
            urllib.request.urlretrieve(url, dest_path)
        except Exception as e:
            raise ValueError(f"Failed to download {url}: {e}")

        return dest_path

    def _copy_image(self, source: Path) -> Path:
        """Copy local image to moodboard directory."""
        if not source.exists():
            raise FileNotFoundError(f"Image not found: {source}")

        # Use hash-based filename to avoid conflicts
        with open(source, "rb") as f:
            content_hash = hashlib.sha256(f.read()).hexdigest()[:16]

        filename = f"{content_hash}{source.suffix}"
        dest_path = self.images_dir / filename

        if not dest_path.exists():
            shutil.copy2(source, dest_path)

        return dest_path

    def remove_image(self, image_id: str) -> bool:
        """Remove an image from the moodboard."""
        if self.moodboard.status == "locked":
            raise ValueError("Cannot remove images from locked moodboard")

        for i, img in enumerate(self.moodboard.images):
            if img.id == image_id:
                # Remove embedding file
                embedding_path = self.embeddings_dir / f"{image_id}.json"
                if embedding_path.exists():
                    embedding_path.unlink()

                # Remove from list
                self.moodboard.images.pop(i)
                self.save()
                return True

        return False

    def add_zone(
        self,
        image_id: str,
        bbox: tuple[float, float, float, float],
        role: str,
        notes: str | None = None,
    ) -> Zone:
        """
        Add a zone annotation to an image.

        Args:
            image_id: Image to annotate
            bbox: Bounding box (x, y, width, height) in 0-1 normalized coords
            role: Zone role
            notes: Optional notes

        Returns:
            Zone instance
        """
        if self.moodboard.status == "locked":
            raise ValueError("Cannot add zones to locked moodboard")

        image = self.get_image(image_id)
        if not image:
            raise ValueError(f"Image not found: {image_id}")

        zone_id = f"zone_{len(image.zones) + 1}"
        zone = Zone(id=zone_id, bbox=bbox, role=role, notes=notes)

        image.zones.append(zone)
        self.save()

        return zone

    def get_image(self, image_id: str) -> MoodboardImage | None:
        """Get image by ID."""
        for img in self.moodboard.images:
            if img.id == image_id:
                return img
        return None

    def get_images_by_role(self, role: str) -> list[MoodboardImage]:
        """Get all images with a specific role."""
        return [img for img in self.moodboard.images if img.role == role]

    def find_similar(
        self,
        query: str | Path,
        top_k: int = 5,
        role_filter: str | None = None,
    ) -> list[tuple[MoodboardImage, float]]:
        """
        Find similar images using CLIP embeddings.

        Args:
            query: Image path or text query
            top_k: Number of results to return
            role_filter: Optional role to filter by

        Returns:
            List of (image, similarity) tuples
        """
        if not self._embedder:
            raise ValueError("Embeddings not enabled")

        # Generate query embedding
        if Path(query).exists():
            query_embedding = self._embedder.embed_image(Path(query))
        else:
            query_embedding = self._embedder.embed_text(str(query))

        if not query_embedding:
            return []

        # Score all images
        scored = []
        for img in self.moodboard.images:
            if role_filter and img.role != role_filter:
                continue
            if not img.embedding:
                continue

            similarity = self._embedder.similarity(query_embedding, img.embedding)
            scored.append((img, similarity))

        # Sort by similarity
        scored.sort(key=lambda x: x[1], reverse=True)

        return scored[:top_k]

    def regenerate_embeddings(self):
        """Regenerate CLIP embeddings for all images."""
        if not self._embedder:
            raise ValueError("Embeddings not enabled")

        for img in self.moodboard.images:
            image_path = self.images_dir / img.filename
            if image_path.exists():
                img.embedding = self._embedder.embed_image(image_path)
                logger.info(f"Regenerated embedding for {img.id}")

        self.save()

    def lock(self) -> str:
        """
        Lock the moodboard for production use.

        Creates a versioned snapshot that cannot be modified.

        Returns:
            Lock timestamp
        """
        if self.moodboard.status == "locked":
            raise ValueError("Moodboard is already locked")

        # Validate completeness
        required_roles = ["palette_dominant", "material_reference", "lighting_mood"]
        for role in required_roles:
            if not self.get_images_by_role(role):
                raise ValueError(f"Missing required role: {role}")

        if len(self.moodboard.images) < 6:
            raise ValueError("Moodboard must have at least 6 images")

        # Lock it
        lock_time = datetime.now(UTC).isoformat()
        self.moodboard.status = "locked"
        self.moodboard.locked_at = lock_time

        # Create versioned backup
        version = self.moodboard.version
        backup_path = self.moodboards_dir / f"moodboard_v{version:03d}.yaml"
        with open(backup_path, "w") as f:
            yaml.dump(self.moodboard.to_dict(), f, sort_keys=False, allow_unicode=True)

        self.save()

        logger.info(f"Locked moodboard at {lock_time}")
        return lock_time

    def unlock(self, create_new_version: bool = True) -> None:
        """
        Unlock moodboard for editing.

        Args:
            create_new_version: If True, increment version number
        """
        if self.moodboard.status != "locked":
            return

        if create_new_version:
            self.moodboard.version += 1

        self.moodboard.status = "draft"
        self.moodboard.locked_at = None
        self.save()

    def get_stats(self) -> dict[str, Any]:
        """Get moodboard statistics."""
        role_counts = {}
        for img in self.moodboard.images:
            role_counts[img.role] = role_counts.get(img.role, 0) + 1

        embedded_count = sum(1 for img in self.moodboard.images if img.embedding)

        return {
            "total_images": len(self.moodboard.images),
            "embedded_images": embedded_count,
            "status": self.moodboard.status,
            "version": self.moodboard.version,
            "role_distribution": role_counts,
            "has_required_roles": all(
                role in role_counts
                for role in ["palette_dominant", "material_reference", "lighting_mood"]
            ),
        }


def create_moodboard_for_theme(theme_id: str, themes_dir: Path | None = None) -> MoodboardManager:
    """
    Create a moodboard manager for a theme.

    Args:
        theme_id: Theme identifier
        themes_dir: Optional themes directory override

    Returns:
        MoodboardManager instance
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    theme_dir = themes_dir / theme_id
    if not theme_dir.exists():
        raise FileNotFoundError(f"Theme not found: {theme_id}")

    return MoodboardManager(theme_dir)


# CLI interface
if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Moodboard management")
    parser.add_argument("theme_id", help="Theme ID")
    parser.add_argument("--add", help="Add image (path or URL)")
    parser.add_argument("--role", default="material_reference", help="Image role")
    parser.add_argument("--list", action="store_true", help="List images")
    parser.add_argument("--stats", action="store_true", help="Show stats")
    parser.add_argument("--lock", action="store_true", help="Lock moodboard")
    parser.add_argument("--search", help="Search query (text or image path)")

    args = parser.parse_args()

    manager = create_moodboard_for_theme(args.theme_id)

    if args.add:
        img = manager.add_image(args.add, role=args.role)
        print(f"Added: {img.id} ({img.filename})")

    elif args.list:
        for img in manager.moodboard.images:
            print(f"  {img.id}: {img.filename} [{img.role}] w={img.weight}")

    elif args.stats:
        stats = manager.get_stats()
        print(json.dumps(stats, indent=2))

    elif args.lock:
        lock_time = manager.lock()
        print(f"Locked at {lock_time}")

    elif args.search:
        results = manager.find_similar(args.search)
        print(f"Top matches for '{args.search}':")
        for img, score in results:
            print(f"  {score:.3f}: {img.filename} [{img.role}]")
