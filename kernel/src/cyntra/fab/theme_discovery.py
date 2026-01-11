"""
Theme Discovery System

Extracts theme specifications from:
- Moodboard image collections
- Existing asset renders
- Reference URLs

Produces editable theme.yaml files with human-refinement hooks.

Usage:
    discovery = ThemeDiscovery()

    # Extract theme from images
    theme = discovery.extract_from_images(image_paths, name_hint="forest")
    yaml_str = discovery.to_yaml(theme)

    # Discover clusters in asset library
    themes = discovery.discover_clusters(asset_renders, n_clusters=5)
"""

from __future__ import annotations

import logging
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    pass

logger = logging.getLogger(__name__)


@dataclass
class ExtractedPalette:
    """Palette extracted from images."""

    dominant: str  # hex color
    secondary: str
    accent: str
    danger: str
    neutral: str
    temperature: str  # warm, neutral, cool
    confidence: float  # 0-1, higher = more confident

    # Names inferred from color
    dominant_name: str = "Dominant"
    secondary_name: str = "Secondary"
    accent_name: str = "Accent"

    def to_dict(self) -> dict[str, Any]:
        """Convert to dict for serialization."""
        return {
            "dominant": {"hex": self.dominant, "name": self.dominant_name},
            "secondary": {"hex": self.secondary, "name": self.secondary_name},
            "accent": {"hex": self.accent, "name": self.accent_name},
            "danger": {"hex": self.danger, "name": "Danger"},
            "neutral": {"hex": self.neutral, "name": "Neutral"},
            "temperature": self.temperature,
        }


@dataclass
class ExtractedShapeLanguage:
    """Shape language inferred from images."""

    geometry_softness: float  # 0 = hard/angular, 1 = soft/organic
    ornamentation_level: float  # 0 = minimal, 1 = ornate
    symmetry_preference: float  # 0 = asymmetric, 1 = symmetric
    confidence: float

    def to_dict(self) -> dict[str, float]:
        """Convert to dict for serialization."""
        return {
            "geometry_softness": round(self.geometry_softness, 2),
            "ornamentation_level": round(self.ornamentation_level, 2),
            "symmetry_preference": round(self.symmetry_preference, 2),
        }


@dataclass
class ExtractedMaterials:
    """Materials inferred from images."""

    categories: list[str]  # e.g., ["metal", "wood", "fabric"]
    surface_qualities: list[str]  # e.g., ["matte", "reflective"]
    confidence: float

    def to_dict(self) -> list[dict[str, str]]:
        """Convert to dict for serialization."""
        return [
            {
                "id": cat.lower().replace(" ", "_"),
                "category": cat,
                "description": f"Auto-detected {cat} material",
            }
            for cat in self.categories
        ]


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

    # Embedding (for similarity comparisons)
    embedding: np.ndarray | None = None


class ThemeDiscovery:
    """Discovers themes from image collections."""

    # Color name mappings for common colors
    COLOR_NAMES = {
        "red": [(180, 50, 50), (255, 100, 100)],
        "orange": [(220, 130, 50), (255, 180, 100)],
        "yellow": [(220, 200, 50), (255, 255, 150)],
        "green": [(50, 150, 50), (100, 220, 100)],
        "teal": [(50, 150, 150), (100, 200, 200)],
        "blue": [(50, 100, 180), (100, 150, 255)],
        "purple": [(120, 50, 150), (180, 100, 220)],
        "pink": [(200, 100, 150), (255, 180, 200)],
        "brown": [(100, 70, 50), (170, 120, 80)],
        "gray": [(100, 100, 100), (180, 180, 180)],
        "black": [(0, 0, 0), (50, 50, 50)],
        "white": [(230, 230, 230), (255, 255, 255)],
    }

    def __init__(
        self,
        clip_embedder: Any | None = None,
    ) -> None:
        """
        Initialize theme discovery.

        Args:
            clip_embedder: Optional CLIP embedder for semantic analysis
        """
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

        # Filter to existing files
        valid_paths = [p for p in image_paths if p.exists()]
        if not valid_paths:
            raise ValueError("No valid image files found")

        logger.info(f"Extracting theme from {len(valid_paths)} images")

        # Extract palette from all images
        palette = self._extract_palette(valid_paths)

        # Infer shape language from edge analysis
        shape_language = self._infer_shape_language(valid_paths)

        # Infer materials from texture analysis
        materials = self._infer_materials(valid_paths)

        # Generate name and tagline
        name, tagline = self._generate_name_tagline(
            palette, shape_language, materials, name_hint
        )

        # Compute embedding if CLIP available
        embedding = None
        if self.clip and valid_paths:
            try:
                embeddings = [self.clip.embed_image(p) for p in valid_paths[:5]]
                embedding = np.mean(embeddings, axis=0)
            except Exception as e:
                logger.warning(f"Failed to compute embedding: {e}")

        # Compute overall confidence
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
            source_images=valid_paths,
            overall_confidence=confidence,
            embedding=embedding,
        )

    def _extract_palette(self, image_paths: list[Path]) -> ExtractedPalette:
        """Extract color palette from images."""

        all_colors: list[tuple[int, int, int]] = []

        for path in image_paths:
            try:
                colors = self._get_image_colors(path, n=10)
                all_colors.extend(colors)
            except Exception as e:
                logger.warning(f"Failed to extract colors from {path}: {e}")

        if not all_colors:
            return self._default_palette()

        # Cluster colors to find dominant ones
        clusters = self._cluster_colors(all_colors, n_clusters=7)

        if not clusters:
            return self._default_palette()

        # Sort by frequency
        sorted_clusters = sorted(
            clusters,
            key=lambda c: c["frequency"],
            reverse=True,
        )

        # Determine temperature from dominant colors
        temperature = self._infer_temperature(sorted_clusters[:3])

        # Find accent (most saturated among top colors)
        accent_cluster = max(
            sorted_clusters[:5],
            key=lambda c: self._color_saturation(c["hex"]),
        )

        # Remove accent from candidates
        remaining = [c for c in sorted_clusters if c != accent_cluster]

        # Find danger color (reddish)
        danger_hex = self._find_danger_color(all_colors)

        # Find neutral color (low saturation)
        neutral_hex = self._find_neutral_color(remaining)

        # Get dominant and secondary
        dominant = remaining[0] if remaining else {"hex": "#666666", "rgb": (102, 102, 102)}
        secondary = remaining[1] if len(remaining) > 1 else {"hex": "#888888", "rgb": (136, 136, 136)}

        # Infer color names
        dominant_name = self._infer_color_name(dominant["rgb"])
        secondary_name = self._infer_color_name(secondary["rgb"])
        accent_name = self._infer_color_name(accent_cluster["rgb"])

        # Confidence based on number of images
        confidence = min(len(image_paths) / 5, 1.0)

        return ExtractedPalette(
            dominant=dominant["hex"],
            secondary=secondary["hex"],
            accent=accent_cluster["hex"],
            danger=danger_hex,
            neutral=neutral_hex,
            temperature=temperature,
            confidence=confidence,
            dominant_name=dominant_name,
            secondary_name=secondary_name,
            accent_name=accent_name,
        )

    def _get_image_colors(
        self,
        path: Path,
        n: int = 10,
    ) -> list[tuple[int, int, int]]:
        """Extract top N colors from image."""
        from PIL import Image

        img = Image.open(path).convert("RGB")
        img = img.resize((150, 150))  # Resize for speed

        pixels = np.array(img).reshape(-1, 3)

        # Quantize to reduce color count
        quantized = (pixels // 16) * 16 + 8
        counts = Counter(map(tuple, quantized))

        return [color for color, _ in counts.most_common(n)]

    def _cluster_colors(
        self,
        colors: list[tuple[int, int, int]],
        n_clusters: int = 5,
    ) -> list[dict[str, Any]]:
        """Cluster colors and return representatives."""
        if not colors:
            return []

        colors_arr = np.array(colors, dtype=float)
        n_samples = len(colors)

        if n_samples < n_clusters:
            n_clusters = n_samples

        # Initialize centroids randomly
        np.random.seed(42)
        indices = np.random.choice(n_samples, n_clusters, replace=False)
        centroids = colors_arr[indices].copy()

        # K-means iterations
        for _ in range(15):
            # Compute distances
            distances = np.sqrt(
                np.sum(
                    (colors_arr[:, None] - centroids[None, :]) ** 2,
                    axis=2,
                )
            )
            assignments = np.argmin(distances, axis=1)

            # Update centroids
            new_centroids = centroids.copy()
            for i in range(n_clusters):
                mask = assignments == i
                if np.any(mask):
                    new_centroids[i] = colors_arr[mask].mean(axis=0)

            # Check convergence
            if np.allclose(centroids, new_centroids):
                break
            centroids = new_centroids

        # Build result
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

        for cluster in clusters:
            r, g, b = cluster["rgb"]
            freq = cluster["frequency"]

            # Red/orange = warm, blue/green = cool
            if r > b:
                warm_score += freq * (r - b)
            else:
                cool_score += freq * (b - r)

        if warm_score > cool_score * 1.3:
            return "warm"
        elif cool_score > warm_score * 1.3:
            return "cool"
        return "neutral"

    def _color_saturation(self, hex_color: str) -> float:
        """Calculate saturation of a hex color (0-1)."""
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
        """Find a suitable danger/warning color (reddish)."""
        for r, g, b in colors:
            # Look for reds/oranges
            if r > 150 and r > g * 1.5 and r > b * 1.5:
                return f"#{r:02x}{g:02x}{b:02x}"

        return "#c0392b"  # Default red

    def _find_neutral_color(self, clusters: list[dict]) -> str:
        """Find a neutral/gray color."""
        for cluster in clusters:
            if self._color_saturation(cluster["hex"]) < 0.15:
                return cluster["hex"]

        return "#7f8c8d"  # Default gray

    def _infer_color_name(self, rgb: tuple[int, int, int]) -> str:
        """Infer a descriptive name for a color."""
        r, g, b = rgb

        best_name = "Unknown"
        best_dist = float("inf")

        for name, (low, high) in self.COLOR_NAMES.items():
            # Check if color is within range
            in_range = (
                low[0] <= r <= high[0]
                and low[1] <= g <= high[1]
                and low[2] <= b <= high[2]
            )
            if in_range:
                return name.title()

            # Otherwise find closest
            center = ((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2)
            dist = np.sqrt((r - center[0])**2 + (g - center[1])**2 + (b - center[2])**2)
            if dist < best_dist:
                best_dist = dist
                best_name = name.title()

        # Add modifiers based on brightness
        brightness = (r + g + b) / 3
        if brightness < 80:
            best_name = f"Dark {best_name}"
        elif brightness > 200:
            best_name = f"Light {best_name}"

        return best_name

    def _infer_shape_language(
        self,
        image_paths: list[Path],
    ) -> ExtractedShapeLanguage:
        """Infer shape language from edge analysis."""
        from PIL import Image

        softness_scores: list[float] = []
        symmetry_scores: list[float] = []

        for path in image_paths[:5]:  # Sample first 5 images
            try:
                img = Image.open(path).convert("L")
                arr = np.array(img, dtype=float)

                # Edge detection using Sobel-like filter
                # Horizontal edges
                kernel_h = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]])
                # Vertical edges
                kernel_v = np.array([[-1, -2, -1], [0, 0, 0], [1, 2, 1]])

                edges_h = self._convolve2d(arr, kernel_h)
                edges_v = self._convolve2d(arr, kernel_v)
                edges = np.sqrt(edges_h**2 + edges_v**2)

                # Softness: ratio of weak edges to strong edges
                threshold = np.percentile(edges, 75)
                weak = np.sum(edges < threshold)
                strong = np.sum(edges >= threshold)
                softness = weak / (weak + strong + 1)
                softness_scores.append(softness)

                # Symmetry: compare left/right halves
                mid = arr.shape[1] // 2
                left = arr[:, :mid]
                right = np.fliplr(arr[:, mid:mid*2])

                if left.shape == right.shape and left.size > 0:
                    diff = np.abs(left - right)
                    symmetry = 1.0 - (np.mean(diff) / 255)
                    symmetry_scores.append(symmetry)

            except Exception as e:
                logger.warning(f"Failed to analyze shape in {path}: {e}")

        return ExtractedShapeLanguage(
            geometry_softness=float(np.mean(softness_scores)) if softness_scores else 0.5,
            ornamentation_level=0.5,  # Hard to detect automatically
            symmetry_preference=float(np.mean(symmetry_scores)) if symmetry_scores else 0.5,
            confidence=min(len(image_paths) / 5, 0.7),  # Shape detection is less reliable
        )

    def _convolve2d(self, arr: np.ndarray, kernel: np.ndarray) -> np.ndarray:
        """Simple 2D convolution for edge detection."""
        from scipy import ndimage

        try:
            return ndimage.convolve(arr, kernel)
        except ImportError:
            # Fallback without scipy
            output = np.zeros_like(arr)
            k_h, k_w = kernel.shape
            pad_h, pad_w = k_h // 2, k_w // 2

            padded = np.pad(arr, ((pad_h, pad_h), (pad_w, pad_w)), mode="edge")

            for i in range(arr.shape[0]):
                for j in range(arr.shape[1]):
                    output[i, j] = np.sum(
                        padded[i:i+k_h, j:j+k_w] * kernel
                    )

            return output

    def _infer_materials(
        self,
        image_paths: list[Path],
    ) -> ExtractedMaterials:
        """Infer material properties from images."""
        from PIL import Image

        categories: list[str] = []
        surface_qualities: list[str] = []

        for path in image_paths[:5]:
            try:
                img = Image.open(path).convert("RGB")
                arr = np.array(img)

                # Analyze variance for surface quality
                variance = np.var(arr)
                if variance > 3000:
                    surface_qualities.append("reflective")
                else:
                    surface_qualities.append("matte")

                # Analyze color distribution for material type
                mean_color = np.mean(arr, axis=(0, 1))
                r, g, b = mean_color

                # Heuristic material detection
                if np.std(mean_color) < 20:
                    categories.append("metal")
                elif g > r and g > b:
                    categories.append("organic")
                elif r > 150 and g < 100 and b < 100:
                    categories.append("fabric")
                elif r > 100 and g > 80 and b < 80:
                    categories.append("wood")
                elif mean_color.mean() > 200:
                    categories.append("glass")
                else:
                    categories.append("stone")

            except Exception as e:
                logger.warning(f"Failed to analyze materials in {path}: {e}")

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

        # Generate tagline
        shape_term = "soft curves" if shape.geometry_softness > 0.5 else "geometric forms"
        tagline = f"A {palette.temperature} palette with {shape_term}"

        if materials.categories and materials.categories[0] != "mixed":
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
            dominant_name="Midnight",
            secondary_name="Slate",
            accent_name="Azure",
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
            # Fallback to color-based clustering
            return self._discover_clusters_by_color(asset_renders, n_clusters)

        # Embed all assets
        embeddings: list[np.ndarray] = []
        asset_ids: list[str] = []
        all_images: list[Path] = []

        for asset_id, renders in asset_renders.items():
            if not renders:
                continue
            try:
                emb = self.clip.embed_image(renders[0])
                embeddings.append(emb)
                asset_ids.append(asset_id)
                all_images.append(renders[0])
            except Exception as e:
                logger.warning(f"Failed to embed {asset_id}: {e}")

        if len(embeddings) < n_clusters:
            n_clusters = max(1, len(embeddings))

        if not embeddings:
            return []

        # K-means clustering
        embeddings_arr = np.array(embeddings)

        np.random.seed(42)
        indices = np.random.choice(len(embeddings), n_clusters, replace=False)
        centroids = embeddings_arr[indices].copy()

        for _ in range(20):
            distances = np.sqrt(
                np.sum(
                    (embeddings_arr[:, None] - centroids[None, :]) ** 2,
                    axis=2,
                )
            )
            assignments = np.argmin(distances, axis=1)

            for i in range(n_clusters):
                mask = assignments == i
                if np.any(mask):
                    centroids[i] = embeddings_arr[mask].mean(axis=0)

        # Extract theme per cluster
        themes: list[DiscoveredTheme] = []

        for cluster_id in range(n_clusters):
            mask = assignments == cluster_id
            cluster_indices = np.where(mask)[0]

            if len(cluster_indices) == 0:
                continue

            cluster_images = [all_images[i] for i in cluster_indices]

            try:
                theme = self.extract_from_images(
                    cluster_images,
                    name_hint=f"cluster_{cluster_id}",
                )
                theme.cluster_id = cluster_id
                theme.cluster_size = len(cluster_indices)
                theme.embedding = centroids[cluster_id]

                themes.append(theme)
            except Exception as e:
                logger.warning(f"Failed to extract theme for cluster {cluster_id}: {e}")

        return themes

    def _discover_clusters_by_color(
        self,
        asset_renders: dict[str, list[Path]],
        n_clusters: int,
    ) -> list[DiscoveredTheme]:
        """Fallback clustering by dominant color when CLIP unavailable."""
        # Extract dominant colors per asset
        asset_colors: list[tuple[str, list[Path], tuple[int, int, int]]] = []

        for asset_id, renders in asset_renders.items():
            if not renders or not renders[0].exists():
                continue

            try:
                colors = self._get_image_colors(renders[0], n=1)
                if colors:
                    asset_colors.append((asset_id, renders, colors[0]))
            except Exception:
                pass

        if len(asset_colors) < n_clusters:
            n_clusters = max(1, len(asset_colors))

        if not asset_colors:
            return []

        # Cluster by color
        colors_arr = np.array([c[2] for c in asset_colors], dtype=float)

        np.random.seed(42)
        indices = np.random.choice(len(colors_arr), n_clusters, replace=False)
        centroids = colors_arr[indices].copy()

        for _ in range(15):
            distances = np.sqrt(
                np.sum(
                    (colors_arr[:, None] - centroids[None, :]) ** 2,
                    axis=2,
                )
            )
            assignments = np.argmin(distances, axis=1)

            for i in range(n_clusters):
                mask = assignments == i
                if np.any(mask):
                    centroids[i] = colors_arr[mask].mean(axis=0)

        # Build themes
        themes: list[DiscoveredTheme] = []

        for cluster_id in range(n_clusters):
            mask = assignments == cluster_id
            cluster_indices = np.where(mask)[0]

            if len(cluster_indices) == 0:
                continue

            cluster_images = [asset_colors[i][1][0] for i in cluster_indices]

            try:
                theme = self.extract_from_images(
                    cluster_images,
                    name_hint=f"cluster_{cluster_id}",
                )
                theme.cluster_id = cluster_id
                theme.cluster_size = len(cluster_indices)

                themes.append(theme)
            except Exception as e:
                logger.warning(f"Failed to extract theme for cluster {cluster_id}: {e}")

        return themes

    def to_yaml(self, theme: DiscoveredTheme) -> str:
        """Convert discovered theme to YAML string."""
        import yaml

        data = {
            "theme_id": theme.suggested_name,
            "name": theme.suggested_name.replace("_", " ").title(),
            "tagline": theme.suggested_tagline,
            "version": "1.0.0",
            "palette": theme.palette.to_dict(),
            "shape_language": theme.shape_language.to_dict(),
            "materials": theme.materials.to_dict(),
            "_discovery": {
                "confidence": round(theme.overall_confidence, 2),
                "source_count": len(theme.source_images),
                "requires_review": theme.overall_confidence < 0.7,
                "cluster_id": theme.cluster_id if theme.cluster_id >= 0 else None,
                "cluster_size": theme.cluster_size if theme.cluster_id >= 0 else None,
            },
        }

        return yaml.dump(data, default_flow_style=False, sort_keys=False)

    def save_theme(self, theme: DiscoveredTheme, output_path: Path) -> None:
        """Save discovered theme to YAML file."""
        output_path.parent.mkdir(parents=True, exist_ok=True)
        yaml_content = self.to_yaml(theme)
        output_path.write_text(yaml_content)
        logger.info(f"Saved theme to {output_path}")

    def compare_themes(
        self,
        theme_a: DiscoveredTheme,
        theme_b: DiscoveredTheme,
    ) -> dict[str, float]:
        """
        Compare two discovered themes for similarity.

        Returns dict with similarity scores per aspect.
        """
        similarities = {}

        # Palette similarity (color distance)
        palette_dist = self._palette_distance(theme_a.palette, theme_b.palette)
        similarities["palette"] = 1.0 - min(palette_dist, 1.0)

        # Shape language similarity
        shape_dist = (
            abs(theme_a.shape_language.geometry_softness - theme_b.shape_language.geometry_softness)
            + abs(theme_a.shape_language.symmetry_preference - theme_b.shape_language.symmetry_preference)
        ) / 2
        similarities["shape"] = 1.0 - shape_dist

        # Material overlap
        mats_a = set(theme_a.materials.categories)
        mats_b = set(theme_b.materials.categories)
        if mats_a or mats_b:
            similarities["materials"] = len(mats_a & mats_b) / len(mats_a | mats_b)
        else:
            similarities["materials"] = 1.0

        # Embedding similarity (if available)
        if theme_a.embedding is not None and theme_b.embedding is not None:
            norm_a = np.linalg.norm(theme_a.embedding)
            norm_b = np.linalg.norm(theme_b.embedding)
            if norm_a > 0 and norm_b > 0:
                cosine = np.dot(theme_a.embedding, theme_b.embedding) / (norm_a * norm_b)
                similarities["embedding"] = float((cosine + 1) / 2)  # Map -1..1 to 0..1

        # Overall similarity
        weights = {"palette": 0.4, "shape": 0.3, "materials": 0.3}
        overall = sum(
            similarities.get(k, 0) * w
            for k, w in weights.items()
        )
        similarities["overall"] = overall

        return similarities

    def _palette_distance(
        self,
        palette_a: ExtractedPalette,
        palette_b: ExtractedPalette,
    ) -> float:
        """Compute normalized distance between two palettes."""
        def hex_to_rgb(h: str) -> tuple[int, int, int]:
            h = h.lstrip("#")
            return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

        colors_a = [
            hex_to_rgb(palette_a.dominant),
            hex_to_rgb(palette_a.secondary),
            hex_to_rgb(palette_a.accent),
        ]
        colors_b = [
            hex_to_rgb(palette_b.dominant),
            hex_to_rgb(palette_b.secondary),
            hex_to_rgb(palette_b.accent),
        ]

        total_dist = 0
        for ca, cb in zip(colors_a, colors_b, strict=True):
            dist = np.sqrt(sum((a - b) ** 2 for a, b in zip(ca, cb, strict=True)))
            total_dist += dist / 441.0  # Normalize by max distance

        return total_dist / 3
