"""
Brush pack loading and stamp application.

Handles loading brush stamps, applying falloff curves, and blending
with terrain heightmaps.
"""

import hashlib
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .config import BrushConfig


@dataclass
class BrushPack:
    """Loaded brush pack with stamp data."""
    config: BrushConfig
    stamp_data: np.ndarray | None = None
    mask_data: np.ndarray | None = None
    variants: list[np.ndarray] = field(default_factory=list)
    content_hash: str = ""

    def __post_init__(self):
        """Compute content hash after initialization."""
        if not self.content_hash:
            self.content_hash = self._compute_hash()

    def _compute_hash(self) -> str:
        """Compute SHA256 hash of brush content for determinism tracking."""
        hasher = hashlib.sha256()

        # Hash stamp data
        if self.stamp_data is not None:
            hasher.update(self.stamp_data.tobytes())

        # Hash mask data
        if self.mask_data is not None:
            hasher.update(self.mask_data.tobytes())

        # Hash variants
        for variant in self.variants:
            hasher.update(variant.tobytes())

        # Hash config version
        hasher.update(self.config.version.encode())

        return f"sha256:{hasher.hexdigest()}"

    def get_stamp_at_scale(
        self,
        target_size_px: tuple[int, int],
        rotation_deg: float = 0.0,
        flip_x: bool = False,
        flip_y: bool = False,
        variant_idx: int | None = None,
    ) -> np.ndarray:
        """
        Get stamp data scaled and transformed.

        Args:
            target_size_px: Target size in pixels (width, height)
            rotation_deg: Rotation in degrees
            flip_x: Flip horizontally
            flip_y: Flip vertically
            variant_idx: Optional variant index to use

        Returns:
            Transformed stamp data as float32 array
        """
        # Select source data
        if variant_idx is not None and 0 <= variant_idx < len(self.variants):
            source = self.variants[variant_idx]
        elif self.stamp_data is not None:
            source = self.stamp_data
        else:
            # Return flat stamp if no data
            return np.zeros(target_size_px[::-1], dtype=np.float32)

        # Convert to float32 for processing
        stamp = source.astype(np.float32)

        # Normalize to 0-1 range based on bit depth
        if self.config.stamp.bit_depth == 16:
            if self.config.stamp.signed:
                stamp = (stamp + 32768) / 65535.0
            else:
                stamp = stamp / 65535.0
        elif self.config.stamp.bit_depth == 8:
            stamp = stamp / 255.0

        # Apply flips
        if flip_x:
            stamp = np.flip(stamp, axis=1)
        if flip_y:
            stamp = np.flip(stamp, axis=0)

        # Apply rotation using scipy if needed
        if abs(rotation_deg) > 0.01:
            stamp = _rotate_array(stamp, rotation_deg)

        # Resize to target
        if stamp.shape != (target_size_px[1], target_size_px[0]):
            stamp = _resize_array(stamp, target_size_px)

        return stamp

    def get_mask_at_scale(
        self,
        target_size_px: tuple[int, int],
        rotation_deg: float = 0.0,
        flip_x: bool = False,
        flip_y: bool = False,
    ) -> np.ndarray:
        """Get mask data scaled and transformed."""
        if self.mask_data is None:
            # Return full mask if no mask
            return np.ones((target_size_px[1], target_size_px[0]), dtype=np.float32)

        mask = self.mask_data.astype(np.float32) / 255.0

        # Apply flips
        if flip_x:
            mask = np.flip(mask, axis=1)
        if flip_y:
            mask = np.flip(mask, axis=0)

        # Apply rotation
        if abs(rotation_deg) > 0.01:
            mask = _rotate_array(mask, rotation_deg)

        # Resize to target
        if mask.shape != (target_size_px[1], target_size_px[0]):
            mask = _resize_array(mask, target_size_px)

        return mask


def load_brushpack(path: Path) -> BrushPack:
    """
    Load a brush pack from disk.

    Args:
        path: Path to brush directory or brush.yaml

    Returns:
        Loaded BrushPack with stamp data
    """
    config = BrushConfig.load(path)

    # Load stamp data
    stamp_data = None
    stamp_path = config.get_stamp_path()
    if stamp_path.exists():
        stamp_data = _load_heightmap(stamp_path, config.stamp.bit_depth)

    # Load mask data
    mask_data = None
    mask_path = config.get_mask_path()
    if mask_path and mask_path.exists():
        mask_data = _load_mask(mask_path)

    # Load variants
    variants = []
    for variant in config.variants:
        variant_path = config.brush_dir / variant["file"]
        if variant_path.exists():
            variants.append(_load_heightmap(variant_path, config.stamp.bit_depth))

    return BrushPack(
        config=config,
        stamp_data=stamp_data,
        mask_data=mask_data,
        variants=variants,
    )


def _load_heightmap(path: Path, bit_depth: int = 16) -> np.ndarray:
    """Load heightmap from various formats."""
    suffix = path.suffix.lower()

    if suffix in (".r16", ".raw"):
        # Raw 16-bit heightmap
        data = np.fromfile(path, dtype=np.uint16)
        # Assume square if we can
        size = int(math.sqrt(len(data)))
        if size * size == len(data):
            return data.reshape((size, size))
        raise ValueError(f"Cannot determine dimensions for {path}")

    elif suffix in (".r32f", ".r32"):
        # Raw 32-bit float
        data = np.fromfile(path, dtype=np.float32)
        size = int(math.sqrt(len(data)))
        if size * size == len(data):
            return data.reshape((size, size))
        raise ValueError(f"Cannot determine dimensions for {path}")

    elif suffix in (".tif", ".tiff"):
        # TIFF format - try pillow first
        try:
            from PIL import Image
            img = Image.open(path)
            return np.array(img)
        except ImportError:
            pass

        # Fallback to tifffile if available
        try:
            import tifffile
            return tifffile.imread(path)
        except ImportError:
            raise ImportError("Install pillow or tifffile to load TIFF files")

    elif suffix == ".exr":
        # OpenEXR format
        try:
            import OpenEXR
            import Imath
            exr = OpenEXR.InputFile(str(path))
            header = exr.header()
            dw = header["dataWindow"]
            width = dw.max.x - dw.min.x + 1
            height = dw.max.y - dw.min.y + 1
            channel = exr.channel("R", Imath.PixelType(Imath.PixelType.FLOAT))
            return np.frombuffer(channel, dtype=np.float32).reshape((height, width))
        except ImportError:
            raise ImportError("Install OpenEXR to load EXR files")

    elif suffix == ".png":
        from PIL import Image
        img = Image.open(path)
        if img.mode == "I;16":
            return np.array(img, dtype=np.uint16)
        return np.array(img)

    else:
        raise ValueError(f"Unsupported heightmap format: {suffix}")


def _load_mask(path: Path) -> np.ndarray:
    """Load mask image as grayscale."""
    from PIL import Image
    img = Image.open(path).convert("L")
    return np.array(img, dtype=np.uint8)


def _resize_array(arr: np.ndarray, target_size: tuple[int, int]) -> np.ndarray:
    """Resize array to target size using bilinear interpolation."""
    try:
        from scipy.ndimage import zoom
        zoom_factors = (target_size[1] / arr.shape[0], target_size[0] / arr.shape[1])
        return zoom(arr, zoom_factors, order=1)
    except ImportError:
        # Fallback to PIL
        from PIL import Image
        img = Image.fromarray(arr)
        resized = img.resize(target_size, Image.BILINEAR)
        return np.array(resized, dtype=arr.dtype)


def _rotate_array(arr: np.ndarray, angle_deg: float) -> np.ndarray:
    """Rotate array by angle in degrees."""
    try:
        from scipy.ndimage import rotate
        return rotate(arr, angle_deg, reshape=False, order=1, mode="constant", cval=0)
    except ImportError:
        # Fallback to PIL
        from PIL import Image
        img = Image.fromarray(arr)
        rotated = img.rotate(angle_deg, resample=Image.BILINEAR, expand=False)
        return np.array(rotated, dtype=arr.dtype)


def compute_falloff(
    size_px: tuple[int, int],
    falloff_type: str = "smoothstep",
    falloff_curve: list[float] | None = None,
) -> np.ndarray:
    """
    Compute falloff mask for brush application.

    Args:
        size_px: Size in pixels (width, height)
        falloff_type: Type of falloff curve
        falloff_curve: Optional custom curve LUT

    Returns:
        Falloff mask as float32 array (0-1 range)
    """
    width, height = size_px
    center_x, center_y = width / 2, height / 2
    max_dist = min(center_x, center_y)

    # Create distance field
    y, x = np.ogrid[:height, :width]
    dist = np.sqrt((x - center_x) ** 2 + (y - center_y) ** 2)
    normalized_dist = np.clip(dist / max_dist, 0, 1)

    # Apply falloff function
    if falloff_curve is not None:
        # Use custom LUT
        lut = np.array(falloff_curve, dtype=np.float32)
        indices = (normalized_dist * (len(lut) - 1)).astype(int)
        falloff = lut[indices]
    elif falloff_type == "smoothstep":
        # Smooth hermite interpolation
        t = 1 - normalized_dist
        falloff = t * t * (3 - 2 * t)
    elif falloff_type == "linear":
        falloff = 1 - normalized_dist
    elif falloff_type == "gaussian":
        sigma = 0.3
        falloff = np.exp(-0.5 * (normalized_dist / sigma) ** 2)
    elif falloff_type == "ridge":
        # Peak at certain distance
        peak_dist = 0.5
        falloff = np.exp(-((normalized_dist - peak_dist) ** 2) / 0.1)
    elif falloff_type == "constant":
        falloff = np.where(normalized_dist < 1, 1.0, 0.0)
    else:
        falloff = 1 - normalized_dist

    return falloff.astype(np.float32)


def blend_stamp(
    base: np.ndarray,
    stamp: np.ndarray,
    mask: np.ndarray,
    falloff: np.ndarray,
    blend_mode: str,
    strength: float,
    position: tuple[int, int],
) -> np.ndarray:
    """
    Blend stamp into base heightmap.

    Args:
        base: Base heightmap to modify (modified in place)
        stamp: Stamp heightmap (already scaled/rotated)
        mask: Stamp mask (0-1)
        falloff: Falloff mask (0-1)
        blend_mode: Blending mode
        strength: Blend strength
        position: Position in base map (x, y)

    Returns:
        Modified base heightmap
    """
    x, y = position
    sh, sw = stamp.shape
    bh, bw = base.shape

    # Calculate bounds
    x1 = max(0, x)
    y1 = max(0, y)
    x2 = min(bw, x + sw)
    y2 = min(bh, y + sh)

    # Calculate stamp region
    sx1 = x1 - x
    sy1 = y1 - y
    sx2 = sx1 + (x2 - x1)
    sy2 = sy1 + (y2 - y1)

    if x2 <= x1 or y2 <= y1:
        return base  # No overlap

    # Extract regions
    base_region = base[y1:y2, x1:x2]
    stamp_region = stamp[sy1:sy2, sx1:sx2]
    mask_region = mask[sy1:sy2, sx1:sx2]
    falloff_region = falloff[sy1:sy2, sx1:sx2]

    # Combined alpha
    alpha = mask_region * falloff_region * strength

    # Apply blend mode
    if blend_mode == "add":
        result = base_region + stamp_region * alpha
    elif blend_mode == "subtract":
        result = base_region - stamp_region * alpha
    elif blend_mode == "max":
        blended = np.maximum(base_region, stamp_region)
        result = base_region * (1 - alpha) + blended * alpha
    elif blend_mode == "min":
        blended = np.minimum(base_region, stamp_region)
        result = base_region * (1 - alpha) + blended * alpha
    elif blend_mode == "multiply":
        blended = base_region * stamp_region
        result = base_region * (1 - alpha) + blended * alpha
    elif blend_mode == "blend":
        result = base_region * (1 - alpha) + stamp_region * alpha
    else:
        result = base_region + stamp_region * alpha

    base[y1:y2, x1:x2] = result
    return base
