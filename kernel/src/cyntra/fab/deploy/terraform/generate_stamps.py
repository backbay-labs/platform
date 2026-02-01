#!/usr/bin/env python3
"""
Generate procedural stamp heightmaps for terraform brushpacks.

This script creates deterministic procedural stamps that can be used
as placeholders or production assets for terrain brushes.

Usage:
    python generate_stamps.py --brush cliffs_v1 --size 512 --output fab/terraform/brushpacks/cliffs_v1/
    python generate_stamps.py --all --size 512
"""

import argparse
import os
from pathlib import Path

import numpy as np
from PIL import Image


def generate_cliff_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate cliff-like height stamp with terraced features."""
    np.random.seed(seed)

    # Base noise
    noise = np.random.random((size, size)).astype(np.float32)

    # Smooth it
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 32)

    # Create terracing effect
    terraces = np.floor(noise * 8) / 8

    # Add some vertical features
    y = np.linspace(0, 1, size).reshape(-1, 1)
    vertical = (y ** 2) * 0.5

    # Combine
    stamp = terraces * 0.6 + vertical * 0.4 + noise * 0.2

    # Add cliff edge
    center = size // 2
    x, y = np.ogrid[:size, :size]
    dist = np.sqrt((x - center) ** 2 + (y - center) ** 2)
    edge_factor = np.clip(1 - dist / (center * 0.8), 0, 1)
    stamp = stamp * edge_factor

    # Normalize to 0-1
    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)

    return stamp


def generate_dune_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate dune-like height stamp with smooth curves."""
    np.random.seed(seed)

    x = np.linspace(0, 2 * np.pi, size)
    y = np.linspace(0, 2 * np.pi, size)
    xx, yy = np.meshgrid(x, y)

    # Sinusoidal base for dune ridges
    wave1 = np.sin(xx * 1.5 + np.random.random() * np.pi) * 0.5
    wave2 = np.sin(yy * 0.8 + xx * 0.3) * 0.3

    # Add some noise
    noise = np.random.random((size, size)).astype(np.float32) * 0.1

    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 64)

    stamp = wave1 + wave2 + noise

    # Circular falloff
    center = size // 2
    xi, yi = np.ogrid[:size, :size]
    dist = np.sqrt((xi - center) ** 2 + (yi - center) ** 2)
    falloff = np.clip(1 - dist / (center * 0.9), 0, 1) ** 2

    stamp = stamp * falloff

    # Normalize
    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)

    return stamp


def generate_rivercut_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate river channel height stamp (negative displacement)."""
    np.random.seed(seed)

    # Create channel shape
    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Channel runs through center
    channel_width = size // 6
    dist_from_center = np.abs(yy - center)

    # Smooth channel profile
    channel = np.exp(-(dist_from_center ** 2) / (2 * (channel_width / 2) ** 2))

    # Add some meandering
    meander = np.sin(xx / size * 4 * np.pi) * (size // 16)
    adjusted_dist = np.abs(yy - center - meander)
    channel = np.exp(-(adjusted_dist ** 2) / (2 * (channel_width / 2) ** 2))

    # Add bank erosion noise
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 32)

    stamp = channel * 0.8 + noise * channel * 0.2

    # Invert for cutting
    stamp = 1 - stamp

    # Normalize
    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)

    return stamp


def generate_building_pad_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate flat building pad stamp."""
    np.random.seed(seed)

    stamp = np.ones((size, size), dtype=np.float32) * 0.5

    # Rounded rectangle in center
    center = size // 2
    pad_size = int(size * 0.6)
    half_pad = pad_size // 2
    corner_radius = pad_size // 8

    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Distance to rectangle edges
    dx = np.maximum(np.abs(xx - center) - half_pad + corner_radius, 0)
    dy = np.maximum(np.abs(yy - center) - half_pad + corner_radius, 0)
    dist = np.sqrt(dx ** 2 + dy ** 2)

    # Smooth falloff at edges
    inside = dist < corner_radius
    falloff = np.clip(1 - (dist - corner_radius) / (size * 0.2), 0, 1)

    stamp = np.where(inside, 0.5, stamp)
    stamp = stamp * falloff + 0.5 * (1 - falloff)

    return stamp


def generate_road_cutfill_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate road profile stamp for cut/fill operations."""
    np.random.seed(seed)

    # Create road cross-section profile
    center = size // 2
    road_width = size // 4
    shoulder_width = size // 8

    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Distance from center line
    dist_from_center = np.abs(yy - center)

    # Road surface (flat)
    road_mask = dist_from_center < road_width

    # Shoulder slope
    shoulder_start = road_width
    shoulder_end = road_width + shoulder_width
    shoulder_mask = (dist_from_center >= shoulder_start) & (dist_from_center < shoulder_end)
    shoulder_t = (dist_from_center - shoulder_start) / shoulder_width

    # Create profile
    stamp = np.ones((size, size), dtype=np.float32) * 0.5
    stamp[road_mask] = 0.5
    stamp[shoulder_mask] = 0.5 + shoulder_t[shoulder_mask] * 0.3

    # Add slight crown to road
    crown = np.exp(-(dist_from_center ** 2) / (2 * (road_width * 0.8) ** 2)) * 0.05
    stamp = stamp - crown

    # Apply along road direction with some variation
    variation = np.sin(xx / size * 8 * np.pi) * 0.02
    stamp = stamp + variation

    # Normalize
    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)

    return stamp


def generate_mask(size: int, falloff_type: str = "circular") -> np.ndarray:
    """Generate alpha mask for stamp blending."""
    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    dist = np.sqrt((xx - center) ** 2 + (yy - center) ** 2)
    normalized = dist / center

    if falloff_type == "circular":
        mask = np.clip(1 - normalized, 0, 1)
    elif falloff_type == "smoothstep":
        t = np.clip(1 - normalized, 0, 1)
        mask = t * t * (3 - 2 * t)
    elif falloff_type == "gaussian":
        mask = np.exp(-(normalized ** 2) * 2)
    else:
        mask = np.ones((size, size))

    return (mask * 255).astype(np.uint8)


def save_stamp(stamp: np.ndarray, output_path: Path, bit_depth: int = 16) -> None:
    """Save stamp as TIFF file."""
    if bit_depth == 16:
        data = (stamp * 65535).astype(np.uint16)
    else:
        data = (stamp * 255).astype(np.uint8)

    try:
        import tifffile
        tifffile.imwrite(str(output_path), data)
    except ImportError:
        # Fallback to PIL for PNG
        output_path = output_path.with_suffix(".png")
        img = Image.fromarray(data)
        img.save(output_path)


def save_mask(mask: np.ndarray, output_path: Path) -> None:
    """Save mask as PNG file."""
    img = Image.fromarray(mask, mode="L")
    img.save(output_path)


def save_preview(stamp: np.ndarray, output_path: Path) -> None:
    """Save preview image."""
    # Normalize and convert to 8-bit
    preview = ((stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8) * 255).astype(np.uint8)

    # Apply colormap (terrain colors)
    from PIL import ImageOps
    img = Image.fromarray(preview, mode="L")
    img = ImageOps.colorize(img, black="darkgreen", white="brown", mid="yellow")

    img.save(output_path)


def generate_volcano_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate volcanic crater with raised rim and depressed center."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    dist = np.sqrt((xx - center) ** 2 + (yy - center) ** 2)
    normalized = dist / (center * 0.8)

    # Crater rim and bowl
    rim_radius = 0.6
    rim_width = 0.15
    rim = np.exp(-((normalized - rim_radius) ** 2) / (2 * rim_width ** 2))

    # Central depression
    bowl = np.clip(1 - normalized / 0.5, 0, 1) ** 2

    # Combine: rim up, center down
    stamp = rim * 0.8 - bowl * 0.5 + 0.5

    # Add irregular edges
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 16)
    stamp = stamp + noise * 0.15 * (1 - bowl)

    # Circular falloff
    falloff = np.clip(1 - normalized / 1.1, 0, 1)
    stamp = stamp * falloff

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_mesa_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate flat-topped mesa plateau."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Rounded rectangle distance
    half_size = size * 0.35
    dx = np.maximum(np.abs(xx - center) - half_size, 0)
    dy = np.maximum(np.abs(yy - center) - half_size, 0)
    dist = np.sqrt(dx ** 2 + dy ** 2)

    # Sharp cliff transition
    cliff_width = size * 0.05
    stamp = 1 - np.clip(dist / cliff_width, 0, 1)
    stamp = stamp ** 0.3  # Sharpen the edge

    # Add slight erosion texture to cliffs
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 32)

    edge_mask = (stamp > 0.1) & (stamp < 0.9)
    stamp = np.where(edge_mask, stamp + noise * 0.1, stamp)

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_ridgeline_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate sharp mountain ridgeline."""
    np.random.seed(seed)

    x = np.linspace(-2, 2, size)
    y = np.linspace(-1, 1, size)
    xx, yy = np.meshgrid(x, y)

    # Ridge profile - sharp peak
    ridge = np.exp(-yy ** 2 * 8)

    # Add peaks along ridge
    peaks = np.sin(xx * 3) * 0.3 + np.sin(xx * 7) * 0.1 + 0.7
    peaks = np.clip(peaks, 0.5, 1)

    stamp = ridge * peaks

    # Add erosion gullies
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 64)
    stamp = stamp - noise * 0.2 * (1 - ridge)

    # Rectangular falloff for elongated brush
    falloff_x = np.clip(1 - np.abs(xx) / 2.2, 0, 1)
    falloff_y = np.clip(1 - np.abs(yy) / 1.2, 0, 1)
    stamp = stamp * falloff_x * falloff_y

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_valley_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate U-shaped river valley."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Valley cross-section (U-shape)
    dist_from_center = np.abs(xx - center) / (center * 0.4)
    valley = 1 - np.exp(-dist_from_center ** 2)

    # Vary depth along length
    depth_variation = np.sin(yy / size * np.pi) * 0.3 + 0.7

    stamp = valley * depth_variation

    # Add terracing on slopes
    terraced = np.floor(stamp * 6) / 6
    stamp = stamp * 0.7 + terraced * 0.3

    # Length falloff
    falloff = np.sin(yy / size * np.pi)
    stamp = stamp * falloff + (1 - falloff) * 0.5

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_smooth_hills_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate gentle rolling hills."""
    np.random.seed(seed)

    x = np.linspace(0, 4 * np.pi, size)
    y = np.linspace(0, 4 * np.pi, size)
    xx, yy = np.meshgrid(x, y)

    # Layered sine waves
    hills = (
        np.sin(xx * 0.5 + np.random.random() * np.pi) * 0.3 +
        np.sin(yy * 0.7 + np.random.random() * np.pi) * 0.25 +
        np.sin(xx * 0.3 + yy * 0.4) * 0.2 +
        0.5
    )

    # Very smooth
    from scipy.ndimage import gaussian_filter
    stamp = gaussian_filter(hills, sigma=size / 16)

    # Circular falloff
    center = size // 2
    xi, yi = np.ogrid[:size, :size]
    dist = np.sqrt((xi - center) ** 2 + (yi - center) ** 2)
    falloff = np.clip(1 - dist / (center * 0.9), 0, 1) ** 2

    stamp = stamp * falloff

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_rocky_outcrop_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate jagged rocky outcrop."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    dist = np.sqrt((xx - center) ** 2 + (yy - center) ** 2)
    normalized = dist / center

    # Base cone
    cone = np.clip(1 - normalized * 1.2, 0, 1)

    # Add jagged features
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise_smooth = gaussian_filter(noise, sigma=size / 32)
    noise_detail = gaussian_filter(noise, sigma=size / 128)

    jagged = noise_smooth * 0.4 + noise_detail * 0.2

    stamp = cone * (0.6 + jagged * 0.8)

    # Sharp peaks
    peaks = np.random.random((size, size)) > 0.98
    from scipy.ndimage import binary_dilation
    peaks = binary_dilation(peaks, iterations=3).astype(np.float32)
    peaks = gaussian_filter(peaks, sigma=2)
    stamp = stamp + peaks * 0.3 * cone

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_impact_crater_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate meteor impact crater with central peak."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    dist = np.sqrt((xx - center) ** 2 + (yy - center) ** 2)
    normalized = dist / (center * 0.8)

    # Crater bowl
    bowl = np.clip(normalized, 0, 1) ** 0.5

    # Raised rim
    rim_radius = 0.85
    rim = np.exp(-((normalized - rim_radius) ** 2) * 30)

    # Central peak
    peak = np.exp(-normalized ** 2 * 25) * 0.4

    stamp = bowl * 0.6 + rim * 0.5 + peak - 0.3

    # Ejecta rays
    theta = np.arctan2(yy - center, xx - center)
    rays = (np.sin(theta * 8) + 1) * 0.1
    stamp = stamp + rays * (1 - np.clip(normalized, 0, 1))

    # Falloff
    falloff = np.clip(1 - normalized / 1.2, 0, 1)
    stamp = stamp * falloff

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_terrace_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate stepped agricultural terraces."""
    np.random.seed(seed)

    y = np.linspace(0, 1, size).reshape(-1, 1)
    x = np.linspace(-1, 1, size).reshape(1, -1)

    # Stepped profile
    num_steps = 6
    stepped = np.floor(y * num_steps) / num_steps

    # Add slight slope within each step
    step_slope = (y * num_steps - np.floor(y * num_steps)) * 0.02

    stamp = stepped + step_slope

    # Width taper
    width_factor = np.clip(1 - np.abs(x) * 1.5, 0, 1)

    stamp = stamp * width_factor

    # Add some irregularity
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 32)
    stamp = stamp + noise * 0.05

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_trail_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate worn hiking trail."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # Trail center line with slight meander
    meander = np.sin(yy / size * 6 * np.pi) * (size * 0.02)
    dist_from_trail = np.abs(xx - center - meander)

    # Trail profile - depressed center with raised edges
    trail_width = size * 0.06
    trail = np.exp(-(dist_from_trail ** 2) / (2 * (trail_width / 2) ** 2))

    # Worn edges slightly raised
    edge_width = trail_width * 1.5
    edges = np.exp(-(dist_from_trail ** 2) / (2 * (edge_width / 2) ** 2))
    edges = edges - trail

    stamp = 0.5 - trail * 0.15 + edges * 0.05

    # Length falloff
    falloff = np.sin(yy / size * np.pi)
    stamp = stamp * falloff + 0.5 * (1 - falloff)

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_coastal_erosion_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate eroded coastal cliff edge."""
    np.random.seed(seed)

    x = np.linspace(0, 1, size).reshape(1, -1)
    y = np.linspace(0, 1, size).reshape(-1, 1)

    # Cliff profile
    cliff_pos = 0.4
    cliff = np.clip((x - cliff_pos) * 5, 0, 1)

    # Erosion undercuts
    noise = np.random.random((size, size)).astype(np.float32)
    from scipy.ndimage import gaussian_filter
    noise = gaussian_filter(noise, sigma=size / 16)

    undercut = noise * 0.3 * (1 - cliff)

    stamp = cliff - undercut

    # Add sea stacks (isolated pillars)
    stacks = np.random.random((size, size)) > 0.995
    from scipy.ndimage import binary_dilation
    stacks = binary_dilation(stacks, iterations=5).astype(np.float32)
    stacks = gaussian_filter(stacks, sigma=3) * (x < cliff_pos)
    stamp = stamp + stacks * 0.4

    # Length falloff
    falloff = np.sin(y * np.pi)
    stamp = stamp * falloff

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_glacier_carved_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate wide U-shaped glacial valley."""
    np.random.seed(seed)

    center = size // 2
    x = np.arange(size)
    y = np.arange(size)
    xx, yy = np.meshgrid(x, y)

    # U-shaped valley profile
    dist_from_center = np.abs(xx - center) / (center * 0.6)
    u_shape = np.clip(dist_from_center ** 2, 0, 1)

    # Valley floor is flat
    floor_width = 0.3
    floor = dist_from_center < floor_width
    u_shape = np.where(floor, 0, u_shape)

    # Smooth transition to floor
    transition = np.clip((dist_from_center - floor_width) / 0.2, 0, 1)
    u_shape = u_shape * transition

    # Add hanging valleys on sides
    hangs = np.sin(yy / size * 4 * np.pi) * 0.1
    stamp = u_shape + hangs * (1 - u_shape)

    # Add moraines (ridges) on valley floor
    moraine = np.sin(yy / size * 8 * np.pi) * 0.05 * (1 - u_shape)
    stamp = stamp + moraine

    # Length falloff
    falloff = np.sin(yy / size * np.pi)
    stamp = stamp * falloff + (1 - falloff) * 0.5

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


def generate_canyon_wall_stamp(size: int, seed: int = 42) -> np.ndarray:
    """Generate sheer canyon wall with layered sediment."""
    np.random.seed(seed)

    x = np.linspace(0, 1, size).reshape(1, -1)
    y = np.linspace(0, 1, size).reshape(-1, 1)

    # Vertical cliff
    cliff_pos = 0.3
    cliff = np.clip((x - cliff_pos) * 8, 0, 1)

    # Layered sediment bands
    num_layers = 12
    layers = np.floor(y * num_layers) / num_layers
    layer_offset = layers * 0.05

    # Some layers erode more
    erosion = np.sin(y * num_layers * np.pi * 2) * 0.02
    layer_offset = layer_offset + erosion

    stamp = cliff + layer_offset * (1 - cliff)

    # Talus at base
    talus_height = 0.2
    talus = np.clip(1 - y / talus_height, 0, 1) * (x < cliff_pos + 0.1)
    talus = talus * 0.3

    stamp = stamp + talus

    # Length falloff
    falloff = np.sin(y * np.pi)
    stamp = stamp * falloff

    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    return stamp


BRUSH_GENERATORS = {
    "cliffs_v1": generate_cliff_stamp,
    "dunes_v1": generate_dune_stamp,
    "rivercut_v1": generate_rivercut_stamp,
    "building_pad_v1": generate_building_pad_stamp,
    "road_cutfill_v1": generate_road_cutfill_stamp,
    "volcano_v1": generate_volcano_stamp,
    "mesa_v1": generate_mesa_stamp,
    "ridgeline_v1": generate_ridgeline_stamp,
    "valley_v1": generate_valley_stamp,
    "smooth_hills_v1": generate_smooth_hills_stamp,
    "rocky_outcrop_v1": generate_rocky_outcrop_stamp,
    "impact_crater_v1": generate_impact_crater_stamp,
    "terrace_v1": generate_terrace_stamp,
    "trail_v1": generate_trail_stamp,
    "coastal_erosion_v1": generate_coastal_erosion_stamp,
    "glacier_carved_v1": generate_glacier_carved_stamp,
    "canyon_wall_v1": generate_canyon_wall_stamp,
}


def generate_brush_assets(brush_id: str, output_dir: Path, size: int = 512, seed: int = 42) -> None:
    """Generate all assets for a brush pack."""
    if brush_id not in BRUSH_GENERATORS:
        print(f"Unknown brush: {brush_id}")
        print(f"Available: {list(BRUSH_GENERATORS.keys())}")
        return

    output_dir.mkdir(parents=True, exist_ok=True)

    print(f"Generating {brush_id} at {size}x{size}...")

    # Generate stamp
    generator = BRUSH_GENERATORS[brush_id]
    stamp = generator(size, seed)

    # Save stamp
    stamp_path = output_dir / "stamp_height.tif"
    save_stamp(stamp, stamp_path)
    print(f"  Saved: {stamp_path}")

    # Generate and save mask
    mask = generate_mask(size, "smoothstep")
    mask_path = output_dir / "stamp_mask.png"
    save_mask(mask, mask_path)
    print(f"  Saved: {mask_path}")

    # Generate and save preview
    preview_path = output_dir / "preview.png"
    save_preview(stamp, preview_path)
    print(f"  Saved: {preview_path}")

    # Generate variants
    variants_dir = output_dir / "variants"
    variants_dir.mkdir(exist_ok=True)

    for i, variant_seed in enumerate([seed + 100, seed + 200, seed + 300]):
        variant = generator(size, variant_seed)
        variant_path = variants_dir / f"v{i+1:02d}.tif"
        save_stamp(variant, variant_path)
        print(f"  Saved variant: {variant_path}")


def main():
    parser = argparse.ArgumentParser(
        description="Generate procedural stamps for terraform brushpacks"
    )
    parser.add_argument(
        "--brush",
        choices=list(BRUSH_GENERATORS.keys()),
        help="Specific brush to generate",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Generate all brushes",
    )
    parser.add_argument(
        "--size",
        type=int,
        default=512,
        help="Stamp size in pixels (default: 512)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Random seed (default: 42)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        help="Output directory (default: auto-detect)",
    )

    args = parser.parse_args()

    if not args.brush and not args.all:
        parser.print_help()
        return 1

    # Find brushpacks directory
    script_dir = Path(__file__).parent
    brushpacks_dir = script_dir.parent / "brushpacks"

    if not brushpacks_dir.exists():
        print(f"Brushpacks directory not found: {brushpacks_dir}")
        return 1

    if args.all:
        for brush_id in BRUSH_GENERATORS:
            output_dir = args.output or (brushpacks_dir / brush_id)
            generate_brush_assets(brush_id, output_dir, args.size, args.seed)
    else:
        output_dir = args.output or (brushpacks_dir / args.brush)
        generate_brush_assets(args.brush, output_dir, args.size, args.seed)

    print("\nDone!")
    return 0


if __name__ == "__main__":
    exit(main())
