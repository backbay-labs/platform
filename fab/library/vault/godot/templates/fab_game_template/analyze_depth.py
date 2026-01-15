#!/usr/bin/env python3
"""Analyze depth PNG output from FabPlaytest.

The shader encodes depth as:
- R channel: grayscale depth (depth/10.0 clamped to 0-1)
  So depth_m = R/255 * 10 = R * 0.0392
- G channel: high byte of 16-bit depth in cm
- B channel: low byte of 16-bit depth in cm
  So depth_m = (G*256 + B) / 100

Expected test cube positions (camera-relative):
- Near cube: (-1, 0, -2) -> depth = 2.0m, R ≈ 51
- Mid cube:  ( 0, 0, -5) -> depth = 5.0m, R ≈ 127
- Far cube:  ( 1, 0, -8) -> depth = 8.0m, R ≈ 204
"""

import sys
from pathlib import Path
import numpy as np
from PIL import Image

def srgb_to_linear(srgb: float) -> float:
    """Convert sRGB value (0-1) to linear (0-1)."""
    if srgb <= 0.04045:
        return srgb / 12.92
    else:
        return ((srgb + 0.055) / 1.055) ** 2.4

def decode_depth_r_channel(r_value: int, apply_gamma: bool = True) -> float:
    """Decode depth from R channel (0-10m mapped to 0-255).

    If apply_gamma=True, convert from sRGB to linear first (for Godot's gamma-corrected output).
    """
    normalized = r_value / 255.0
    if apply_gamma:
        normalized = srgb_to_linear(normalized)
    return normalized * 10.0

def decode_depth_gb_channels(g_value: int, b_value: int, apply_gamma: bool = True) -> float:
    """Decode depth from G+B channels (16-bit value, 0-100m range).

    The shader encodes depth as:
    - depth_uint16 = (depth_m / 100.0) * 65535
    - G = floor(depth_uint16 / 256) / 255  (high byte)
    - B = (depth_uint16 % 256) / 255       (low byte)

    Then Godot applies sRGB gamma, so we need to reverse that first.
    """
    g_norm = g_value / 255.0
    b_norm = b_value / 255.0

    if apply_gamma:
        g_norm = srgb_to_linear(g_norm)
        b_norm = srgb_to_linear(b_norm)

    # Reconstruct 16-bit value
    # The shader output is: g = high_byte/255, b = low_byte/255
    # So: high_byte = g * 255, low_byte = b * 255
    high_byte = g_norm * 255.0
    low_byte = b_norm * 255.0
    depth_uint16 = high_byte * 256.0 + low_byte

    # Convert back to meters
    return depth_uint16 / 65535.0 * 100.0


def decode_depth_image(img_array: np.ndarray, apply_gamma: bool = True) -> tuple[np.ndarray, np.ndarray]:
    """Decode a depth image to metric depth values.

    Args:
        img_array: RGB image as numpy array (H, W, 3)
        apply_gamma: Whether to apply sRGB-to-linear conversion

    Returns:
        Tuple of:
        - depth: Depth array in meters (H, W), 0 indicates invalid/no data
        - valid_mask: Boolean array (H, W), True where depth is valid
    """
    r, g, b = img_array[:,:,0], img_array[:,:,1], img_array[:,:,2]

    # Use R channel for simple 0-10m range (good for visualization)
    r_norm = r.astype(float) / 255.0
    if apply_gamma:
        r_linear = np.where(r_norm <= 0.04045,
                           r_norm / 12.92,
                           ((r_norm + 0.055) / 1.055) ** 2.4)
    else:
        r_linear = r_norm

    # R channel gives 0-10m range with 10/255 ≈ 0.04m precision
    depth_from_r = r_linear * 10.0

    # Use G+B for 16-bit 0-100m range (higher precision)
    g_norm = g.astype(float) / 255.0
    b_norm = b.astype(float) / 255.0
    if apply_gamma:
        g_linear = np.where(g_norm <= 0.04045,
                           g_norm / 12.92,
                           ((g_norm + 0.055) / 1.055) ** 2.4)
        b_linear = np.where(b_norm <= 0.04045,
                           b_norm / 12.92,
                           ((b_norm + 0.055) / 1.055) ** 2.4)
    else:
        g_linear = g_norm
        b_linear = b_norm

    high_byte = g_linear * 255.0
    low_byte = b_linear * 255.0
    depth_uint16 = high_byte * 256.0 + low_byte
    depth_from_gb = depth_uint16 / 65535.0 * 100.0

    # Create validity mask: depth > 0 is valid (black background = 0m = invalid)
    # Use a small threshold to handle floating point precision
    valid_mask = depth_from_gb > 0.01  # Valid if > 1cm

    return depth_from_gb, valid_mask

def depth_to_pointcloud(
    depth: np.ndarray,
    valid_mask: np.ndarray,
    fx: float,
    fy: float,
    cx: float,
    cy: float,
    max_depth: float = 100.0,
    rgb_image: np.ndarray | None = None
) -> tuple[np.ndarray, np.ndarray | None]:
    """Convert depth image to 3D point cloud with optional colors.

    Uses camera intrinsics to unproject depth pixels to 3D coordinates.
    Points are in camera coordinate frame: +X right, +Y down, +Z forward.

    Args:
        depth: Depth array in meters (H, W)
        valid_mask: Boolean array (H, W), True where depth is valid
        fx, fy: Focal lengths in pixels
        cx, cy: Principal point (optical center) in pixels
        max_depth: Maximum depth to include (filters far objects)
        rgb_image: Optional RGB image (H, W, 3) to sample colors from

    Returns:
        Tuple of:
        - points: Point cloud as (N, 3) array where N is number of valid points
        - colors: RGB colors as (N, 3) uint8 array, or None if no rgb_image
    """
    h, w = depth.shape

    # Create pixel coordinate grids
    u, v = np.meshgrid(np.arange(w), np.arange(h))

    # Apply depth and validity filters
    mask = valid_mask & (depth > 0.01) & (depth < max_depth)

    # Get valid depths and pixel coordinates
    z = depth[mask]
    u_valid = u[mask]
    v_valid = v[mask]

    # Unproject to 3D: x = (u - cx) * z / fx, y = (v - cy) * z / fy
    x = (u_valid - cx) * z / fx
    y = (v_valid - cy) * z / fy

    # Stack into (N, 3) point cloud
    points = np.stack([x, y, z], axis=-1)

    # Sample colors if RGB image provided
    colors = None
    if rgb_image is not None:
        colors = rgb_image[v_valid, u_valid]  # (N, 3) uint8

    return points, colors


def depth_to_pointcloud_from_episode(
    depth_path: Path,
    episode_path: Path,
    max_depth: float = 100.0,
    with_colors: bool = False
) -> tuple[np.ndarray, np.ndarray | None]:
    """Load depth image and episode metadata, return point cloud.

    Args:
        depth_path: Path to depth PNG
        episode_path: Path to episode.json containing camera intrinsics
        max_depth: Maximum depth to include
        with_colors: If True, load corresponding RGB frame and sample colors

    Returns:
        Tuple of:
        - points: Point cloud as (N, 3) array
        - colors: RGB colors as (N, 3) uint8 array, or None if with_colors=False
    """
    import json

    # Load episode metadata
    with open(episode_path) as f:
        episode = json.load(f)

    intrinsics = episode["camera"]["intrinsics"]
    fx = intrinsics["fx"]
    fy = intrinsics["fy"]
    cx = intrinsics["cx"]
    cy = intrinsics["cy"]

    # Load and decode depth
    img = Image.open(depth_path)
    arr = np.array(img)
    depth, valid_mask = decode_depth_image(arr)

    # Load RGB frame if colors requested
    rgb_image = None
    if with_colors:
        # Depth is in depth/, frames are in frames/ with same filename
        frames_dir = depth_path.parent.parent / "frames"
        rgb_path = frames_dir / depth_path.name
        if rgb_path.exists():
            rgb_img = Image.open(rgb_path)
            rgb_image = np.array(rgb_img)[:, :, :3]  # Ensure RGB only (no alpha)
        else:
            print(f"Warning: RGB frame not found at {rgb_path}")

    # Generate point cloud
    points, colors = depth_to_pointcloud(
        depth, valid_mask, fx, fy, cx, cy, max_depth, rgb_image
    )

    return points, colors


def save_pointcloud_ply(
    points: np.ndarray,
    output_path: Path,
    colors: np.ndarray | None = None,
    binary: bool = False
) -> None:
    """Save point cloud to PLY file format.

    Args:
        points: (N, 3) array of 3D points
        output_path: Path to save PLY file
        colors: Optional (N, 3) uint8 array of RGB colors
        binary: If True, write binary PLY (smaller files)
    """
    n_points = len(points)
    has_colors = colors is not None and len(colors) == n_points

    if binary:
        # Binary PLY format
        format_str = "format binary_little_endian 1.0"
    else:
        format_str = "format ascii 1.0"

    header_lines = [
        "ply",
        format_str,
        f"element vertex {n_points}",
        "property float x",
        "property float y",
        "property float z",
    ]

    if has_colors:
        header_lines.extend([
            "property uchar red",
            "property uchar green",
            "property uchar blue",
        ])

    header_lines.append("end_header\n")
    header = "\n".join(header_lines)

    if binary:
        with open(output_path, 'wb') as f:
            f.write(header.encode('ascii'))
            # Write binary data
            for i in range(n_points):
                x, y, z = points[i]
                f.write(np.array([x, y, z], dtype=np.float32).tobytes())
                if has_colors:
                    f.write(colors[i].astype(np.uint8).tobytes())
    else:
        with open(output_path, 'w') as f:
            f.write(header)
            if has_colors:
                for i in range(n_points):
                    x, y, z = points[i]
                    r, g, b = colors[i]
                    f.write(f"{x:.6f} {y:.6f} {z:.6f} {r} {g} {b}\n")
            else:
                for x, y, z in points:
                    f.write(f"{x:.6f} {y:.6f} {z:.6f}\n")

    color_str = " (with colors)" if has_colors else ""
    format_type = "binary" if binary else "ascii"
    print(f"Saved {n_points} points{color_str} to {output_path} [{format_type}]")


def quaternion_to_rotation_matrix(q: np.ndarray) -> np.ndarray:
    """Convert quaternion [qx, qy, qz, qw] to 3x3 rotation matrix."""
    qx, qy, qz, qw = q
    return np.array([
        [1 - 2*(qy**2 + qz**2), 2*(qx*qy - qz*qw), 2*(qx*qz + qy*qw)],
        [2*(qx*qy + qz*qw), 1 - 2*(qx**2 + qz**2), 2*(qy*qz - qx*qw)],
        [2*(qx*qz - qy*qw), 2*(qy*qz + qx*qw), 1 - 2*(qx**2 + qy**2)]
    ])


def load_poses(poses_path: Path) -> dict[int, tuple[np.ndarray, np.ndarray]]:
    """Load camera poses from JSONL file.

    Args:
        poses_path: Path to poses.jsonl

    Returns:
        Dict mapping frame number to (position, rotation_matrix) tuples.
        Position is [x, y, z], rotation_matrix is 3x3.
    """
    import json

    poses = {}
    with open(poses_path) as f:
        for line in f:
            if not line.strip():
                continue
            data = json.loads(line)
            frame = data["frame"]
            pose = data["camera_pose"]  # [x, y, z, qx, qy, qz, qw]

            position = np.array(pose[:3])
            quaternion = np.array(pose[3:7])
            rotation = quaternion_to_rotation_matrix(quaternion)

            poses[frame] = (position, rotation)

    return poses


def transform_points_to_world(
    points: np.ndarray,
    position: np.ndarray,
    rotation: np.ndarray
) -> np.ndarray:
    """Transform points from camera space to world space.

    Camera space: +X right, +Y down, +Z forward (OpenCV/Godot convention)
    World space: Defined by camera pose

    Args:
        points: (N, 3) array in camera space
        position: Camera position in world [x, y, z]
        rotation: 3x3 rotation matrix (camera to world)

    Returns:
        (N, 3) array in world space
    """
    # Rotate points then translate by camera position
    # world_point = R @ camera_point + t
    return (rotation @ points.T).T + position


def accumulate_episode_pointcloud(
    episode_dir: Path,
    max_depth: float = 50.0,
    with_colors: bool = True,
    voxel_size: float | None = None
) -> tuple[np.ndarray, np.ndarray | None]:
    """Accumulate point clouds from all frames in an episode.

    Transforms each frame's point cloud to world space using camera poses,
    then merges all points together.

    Args:
        episode_dir: Path to episode directory (contains depth/, frames/, poses.jsonl, episode.json)
        max_depth: Maximum depth in meters to include
        with_colors: If True, include RGB colors
        voxel_size: If set, downsample with voxel grid of this size (meters)

    Returns:
        Tuple of:
        - points: (N, 3) accumulated world-space point cloud
        - colors: (N, 3) RGB colors or None
    """
    import json

    episode_json = episode_dir / "episode.json"
    poses_path = episode_dir / "poses.jsonl"
    depth_dir = episode_dir / "depth"

    if not episode_json.exists():
        raise FileNotFoundError(f"episode.json not found in {episode_dir}")

    # Load camera intrinsics
    with open(episode_json) as f:
        episode = json.load(f)

    intrinsics = episode["camera"]["intrinsics"]
    fx = intrinsics["fx"]
    fy = intrinsics["fy"]
    cx = intrinsics["cx"]
    cy = intrinsics["cy"]

    # Load poses
    poses = {}
    if poses_path.exists():
        poses = load_poses(poses_path)
    else:
        print(f"Warning: poses.jsonl not found, using identity transform")

    # Process each depth frame
    all_points = []
    all_colors = []

    depth_files = sorted(depth_dir.glob("*.png"))
    print(f"Processing {len(depth_files)} depth frames...")

    for depth_path in depth_files:
        # Extract frame number from filename (e.g., "000002.png" -> 2)
        frame_num = int(depth_path.stem)

        # Load depth
        depth_img = Image.open(depth_path)
        depth_arr = np.array(depth_img)
        depth, valid_mask = decode_depth_image(depth_arr)

        # Load RGB if requested
        rgb_image = None
        if with_colors:
            frames_dir = episode_dir / "frames"
            rgb_path = frames_dir / depth_path.name
            if rgb_path.exists():
                rgb_img = Image.open(rgb_path)
                rgb_image = np.array(rgb_img)[:, :, :3]

        # Generate camera-space point cloud
        points, colors = depth_to_pointcloud(
            depth, valid_mask, fx, fy, cx, cy, max_depth, rgb_image
        )

        if len(points) == 0:
            continue

        # Transform to world space if pose available
        # Map depth frame number to pose frame number
        # Depth files: 000000, 000002, 000004 -> frame indices 0, 1, 2
        pose_frame = frame_num // 2  # Assuming depth captured every 2nd frame

        if pose_frame in poses:
            position, rotation = poses[pose_frame]
            points = transform_points_to_world(points, position, rotation)

        all_points.append(points)
        if colors is not None:
            all_colors.append(colors)

    if not all_points:
        return np.array([]).reshape(0, 3), None

    # Concatenate all points
    merged_points = np.vstack(all_points)
    merged_colors = np.vstack(all_colors) if all_colors else None

    print(f"Accumulated {len(merged_points)} points from {len(depth_files)} frames")

    # Voxel grid downsampling if requested
    if voxel_size is not None and voxel_size > 0:
        merged_points, merged_colors = voxel_downsample(
            merged_points, merged_colors, voxel_size
        )
        print(f"After voxel downsampling ({voxel_size}m): {len(merged_points)} points")

    return merged_points, merged_colors


def voxel_downsample(
    points: np.ndarray,
    colors: np.ndarray | None,
    voxel_size: float
) -> tuple[np.ndarray, np.ndarray | None]:
    """Downsample point cloud using voxel grid.

    For each voxel, keep the centroid of all points within it.
    If colors provided, average the colors.

    Args:
        points: (N, 3) point cloud
        colors: (N, 3) colors or None
        voxel_size: Size of voxel cube in meters

    Returns:
        Downsampled (points, colors) tuple
    """
    # Quantize points to voxel grid
    voxel_indices = np.floor(points / voxel_size).astype(int)

    # Create unique voxel keys
    # Use a dictionary to accumulate points per voxel
    voxel_dict: dict[tuple, list] = {}

    for i in range(len(points)):
        key = tuple(voxel_indices[i])
        if key not in voxel_dict:
            voxel_dict[key] = []
        if colors is not None:
            voxel_dict[key].append((points[i], colors[i]))
        else:
            voxel_dict[key].append((points[i], None))

    # Compute centroids
    new_points = []
    new_colors = [] if colors is not None else None

    for key, entries in voxel_dict.items():
        pts = np.array([e[0] for e in entries])
        centroid = pts.mean(axis=0)
        new_points.append(centroid)

        if colors is not None:
            cols = np.array([e[1] for e in entries])
            avg_color = cols.mean(axis=0).astype(np.uint8)
            new_colors.append(avg_color)

    result_points = np.array(new_points)
    result_colors = np.array(new_colors) if new_colors else None

    return result_points, result_colors


def analyze_depth_image(path: Path):
    """Analyze a depth PNG and print statistics."""
    img = Image.open(path)
    arr = np.array(img)

    print(f"\n=== Analyzing {path.name} ===")
    print(f"Shape: {arr.shape}, dtype: {arr.dtype}")

    r, g, b = arr[:,:,0], arr[:,:,1], arr[:,:,2]

    print(f"\nRaw channel stats:")
    print(f"  R: min={r.min():3d}, max={r.max():3d}, mean={r.mean():.1f}")
    print(f"  G: min={g.min():3d}, max={g.max():3d}, mean={g.mean():.1f}")
    print(f"  B: min={b.min():3d}, max={b.max():3d}, mean={b.mean():.1f}")

    # Vectorized sRGB to linear conversion
    def srgb_to_linear_vec(arr):
        arr_norm = arr.astype(float) / 255.0
        linear = np.where(arr_norm <= 0.04045,
                          arr_norm / 12.92,
                          ((arr_norm + 0.055) / 1.055) ** 2.4)
        return linear

    # Decode depth from R channel - compare raw (sRGB) vs gamma-corrected (linear)
    r_srgb = r.astype(float) / 255.0  # Raw sRGB values
    r_linear = srgb_to_linear_vec(r)   # Gamma-corrected to linear

    depth_raw = r_srgb * 10.0
    depth_linear = r_linear * 10.0

    print(f"\nDepth from R channel (RAW sRGB, no gamma correction):")
    print(f"  min={depth_raw.min():.2f}m, max={depth_raw.max():.2f}m, mean={depth_raw.mean():.2f}m")

    print(f"\nDepth from R channel (GAMMA CORRECTED to linear):")
    print(f"  min={depth_linear.min():.2f}m, max={depth_linear.max():.2f}m, mean={depth_linear.mean():.2f}m")

    # Use the linear (gamma-corrected) depth for visualization
    depth_from_r = depth_linear

    # Find regions with specific depths (test cubes)
    h, w = arr.shape[:2]
    cx, cy = w // 2, h // 2

    print(f"\nSampling specific locations (image center at {cx}, {cy}):")
    print("Expected depths: Near cube 1.75-2.25m, Mid cube 4.75-5.25m, Far cube 7.75-8.25m")

    # Sample points - cubes should appear at:
    # Zero cube at center: depth ~0.15m (at camera position)
    # Near cube at left (x ≈ 0.3 * w): depth 2m
    # Mid cube at center (x = cx): depth 5m
    # Far cube at right (x ≈ 0.7 * w): depth 8m
    sample_points = [
        ("Left (near cube)", int(0.3 * w), cy),
        ("Center (mid cube)", cx, cy),
        ("Right (far cube)", int(0.7 * w), cy),
        ("Top-left (background)", 10, 10),
        ("Bottom-center (ground)", cx, h-10),
    ]

    for name, x, y in sample_points:
        rv, gv, bv = r[y, x], g[y, x], b[y, x]
        depth_r = decode_depth_r_channel(rv, apply_gamma=True)
        depth_gb = decode_depth_gb_channels(int(gv), int(bv), apply_gamma=True)
        print(f"  {name:25s} ({x:3d},{y:3d}): R={rv:3d} G={gv:3d} B={bv:3d} -> depth_R={depth_r:.2f}m, depth_GB={depth_gb:.2f}m")

    # Create ASCII visualization of R channel (depth)
    print(f"\nDepth map visualization (R channel):")
    print("  Legend: ' '=0-1m, '.'=1-2m, ':'=2-3m, '+'=3-5m, 'o'=5-7m, 'O'=7-9m, '#'=9-10m")

    step_y = max(1, h // 16)
    step_x = max(1, w // 48)

    for y in range(0, h, step_y):
        line = "  "
        for x in range(0, w, step_x):
            depth = depth_from_r[y, x]
            if depth < 1: c = ' '
            elif depth < 2: c = '.'
            elif depth < 3: c = ':'
            elif depth < 5: c = '+'
            elif depth < 7: c = 'o'
            elif depth < 9: c = 'O'
            else: c = '#'
            line += c
        print(line)

    return depth_from_r


def open_viewer(ply_path: Path, port: int = 8765) -> None:
    """Open point cloud in browser-based 3D viewer.

    Starts a local HTTP server and opens the viewer in the default browser.
    Server runs until Ctrl+C is pressed.

    Args:
        ply_path: Path to PLY file to view
        port: Port for HTTP server
    """
    import http.server
    import socketserver
    import threading
    import webbrowser
    import shutil

    serve_dir = ply_path.parent
    ply_name = ply_path.name

    # Copy viewer HTML to serve directory if not present
    viewer_src = Path(__file__).parent / "view_pointcloud.html"
    viewer_dst = serve_dir / "view_pointcloud.html"

    if viewer_src.exists() and not viewer_dst.exists():
        shutil.copy(viewer_src, viewer_dst)
    elif not viewer_dst.exists():
        # Create inline viewer if source not found
        viewer_html = _get_viewer_html()
        viewer_dst.write_text(viewer_html)

    # Change to serve directory
    import os
    original_dir = os.getcwd()
    os.chdir(serve_dir)

    try:
        handler = http.server.SimpleHTTPRequestHandler
        handler.log_message = lambda *args: None  # Suppress logs

        # Try specified port, then fallback to alternatives
        httpd = None
        for try_port in [port, port + 1, port + 2, port + 10]:
            try:
                httpd = socketserver.TCPServer(("", try_port), handler)
                port = try_port
                break
            except OSError as e:
                if "Address already in use" in str(e) and try_port != port + 10:
                    continue
                raise

        with httpd:
            url = f"http://localhost:{port}/view_pointcloud.html?file={ply_name}"
            print(f"\nViewer: {url}")
            print("Press Ctrl+C to stop server\n")

            # Open browser after short delay
            def open_browser():
                import time
                time.sleep(0.5)
                webbrowser.open(url)

            threading.Thread(target=open_browser, daemon=True).start()

            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                print("\nServer stopped")
    finally:
        os.chdir(original_dir)


def _get_viewer_html() -> str:
    """Return embedded viewer HTML."""
    return '''<!DOCTYPE html>
<html>
<head>
    <title>Point Cloud Viewer</title>
    <style>
        body { margin: 0; overflow: hidden; background: #1a1a2e; }
        canvas { display: block; }
        #info {
            position: absolute; top: 10px; left: 10px; color: #fff;
            font-family: monospace; font-size: 14px;
            background: rgba(0,0,0,0.7); padding: 10px; border-radius: 5px;
        }
        #drop-zone {
            position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
            color: #888; font-family: monospace; font-size: 18px; text-align: center;
        }
        #drop-zone.hidden { display: none; }
    </style>
</head>
<body>
    <div id="info"><div>Points: <span id="point-count">0</span></div><div>Drag to rotate, Scroll to zoom</div></div>
    <div id="drop-zone">Drag .ply file here<br><small>or use ?file=path.ply</small></div>
    <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
    <script type="module">
        import * as THREE from 'three';
        import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
        import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
        let scene, camera, renderer, controls, pointCloud;
        function init() {
            scene = new THREE.Scene();
            scene.background = new THREE.Color(0x1a1a2e);
            camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
            camera.position.set(0, 5, 10);
            renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setSize(window.innerWidth, window.innerHeight);
            document.body.appendChild(renderer.domElement);
            controls = new OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            scene.add(new THREE.GridHelper(20, 20, 0x444444, 0x222222));
            scene.add(new THREE.AxesHelper(5));
            window.addEventListener('resize', () => {
                camera.aspect = window.innerWidth / window.innerHeight;
                camera.updateProjectionMatrix();
                renderer.setSize(window.innerWidth, window.innerHeight);
            });
            document.body.addEventListener('dragover', e => e.preventDefault());
            document.body.addEventListener('drop', e => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file?.name.endsWith('.ply')) {
                    const reader = new FileReader();
                    reader.onload = ev => displayPointCloud(new PLYLoader().parse(ev.target.result));
                    reader.readAsArrayBuffer(file);
                }
            });
            const fileParam = new URLSearchParams(window.location.search).get('file');
            if (fileParam) new PLYLoader().load(fileParam, displayPointCloud);
            (function animate() { requestAnimationFrame(animate); controls.update(); renderer.render(scene, camera); })();
        }
        function displayPointCloud(geometry) {
            if (pointCloud) { scene.remove(pointCloud); pointCloud.geometry.dispose(); pointCloud.material.dispose(); }
            document.getElementById('drop-zone').classList.add('hidden');
            geometry.computeBoundingBox();
            const center = new THREE.Vector3();
            geometry.boundingBox.getCenter(center);
            geometry.translate(-center.x, -center.y, -center.z);
            const material = new THREE.PointsMaterial({
                size: 0.02, sizeAttenuation: true,
                ...(geometry.attributes.color ? { vertexColors: true } : { color: 0x00ff88 })
            });
            pointCloud = new THREE.Points(geometry, material);
            scene.add(pointCloud);
            const size = new THREE.Vector3();
            geometry.boundingBox.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z);
            camera.position.set(maxDim, maxDim * 0.5, maxDim);
            controls.target.set(0, 0, 0);
            controls.update();
            document.getElementById('point-count').textContent = geometry.attributes.position.count.toLocaleString();
        }
        init();
    </script>
</body>
</html>'''


def main():
    import argparse

    parser = argparse.ArgumentParser(
        description="Analyze depth PNG output from FabPlaytest and generate point clouds.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  %(prog)s                              # Analyze most recent episode
  %(prog)s -p                           # Generate per-frame point clouds
  %(prog)s -p -c                        # With RGB colors from frames
  %(prog)s -a                           # Accumulate all frames into one point cloud
  %(prog)s -a -c --voxel 0.05           # Colored, voxel-downsampled (5cm)
  %(prog)s -a -c --binary -o output/    # Binary PLY, custom output dir
  %(prog)s -a -c --view                 # Generate and open in 3D viewer
"""
    )
    parser.add_argument(
        "paths", nargs="*",
        help="Depth image files, directories, or episode directories. If none, uses most recent episode."
    )
    parser.add_argument(
        "-p", "--pointcloud", action="store_true",
        help="Generate PLY point cloud files (one per depth frame)"
    )
    parser.add_argument(
        "-a", "--accumulate", action="store_true",
        help="Accumulate all frames into a single world-space point cloud"
    )
    parser.add_argument(
        "-c", "--color", action="store_true",
        help="Include RGB colors from corresponding frame images"
    )
    parser.add_argument(
        "--binary", action="store_true",
        help="Write binary PLY files (smaller, faster)"
    )
    parser.add_argument(
        "-o", "--output", type=Path,
        help="Output directory for point clouds (default: episode directory)"
    )
    parser.add_argument(
        "--max-depth", type=float, default=50.0,
        help="Maximum depth in meters to include (default: 50)"
    )
    parser.add_argument(
        "--voxel", type=float, default=None,
        help="Voxel size for downsampling accumulated point cloud (meters)"
    )
    parser.add_argument(
        "--episode", type=Path,
        help="Path to episode.json (auto-detected if in episode directory)"
    )
    parser.add_argument(
        "-q", "--quiet", action="store_true",
        help="Skip per-frame analysis output"
    )
    parser.add_argument(
        "-v", "--view", action="store_true",
        help="Open point cloud in 3D viewer (starts local server, opens browser)"
    )
    parser.add_argument(
        "--port", type=int, default=8765,
        help="Port for viewer server (default: 8765)"
    )

    args = parser.parse_args()

    # Find episode directory
    episode_base = Path("/Users/connor/Medica/glia-fab/.cyntra/playtest/episodes")
    episode_dir = None

    # Determine paths to process
    if not args.paths:
        # Default to most recent episode
        if episode_base.exists():
            episodes = sorted(episode_base.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
            if episodes:
                episode_dir = episodes[0]
                depth_dir = episode_dir / "depth"
                if depth_dir.exists():
                    print(f"Using most recent episode: {episode_dir.name}")
                    args.paths = [str(depth_dir)]
                    if not args.episode:
                        args.episode = episode_dir / "episode.json"

    if not args.paths:
        parser.print_help()
        sys.exit(1)

    # Handle accumulation mode
    if args.accumulate:
        # Find episode directory
        if episode_dir is None:
            path = Path(args.paths[0])
            # Check if path is an episode directory or subdirectory
            for candidate in [path, path.parent, path.parent.parent]:
                if (candidate / "episode.json").exists():
                    episode_dir = candidate
                    break

        if episode_dir is None:
            print("Error: Could not find episode directory for accumulation")
            print("  Make sure path contains episode.json, poses.jsonl, depth/, and frames/")
            sys.exit(1)

        print(f"\n=== Accumulating point cloud from episode: {episode_dir.name} ===")

        try:
            points, colors = accumulate_episode_pointcloud(
                episode_dir,
                max_depth=args.max_depth,
                with_colors=args.color,
                voxel_size=args.voxel
            )

            if len(points) == 0:
                print("Warning: No points generated")
                return

            # Determine output path
            if args.output:
                output_dir = args.output
                output_dir.mkdir(parents=True, exist_ok=True)
            else:
                output_dir = episode_dir

            ply_path = output_dir / "accumulated.ply"
            save_pointcloud_ply(points, ply_path, colors=colors, binary=args.binary)

            # Open viewer if requested
            if args.view:
                open_viewer(ply_path, port=args.port)

        except Exception as e:
            print(f"Error during accumulation: {e}")
            import traceback
            traceback.print_exc()
            sys.exit(1)

        return

    # Process each path (per-frame mode)
    generated_ply = None  # Track first generated PLY for --view
    for path_str in args.paths:
        path = Path(path_str)

        # Auto-detect episode.json if in an episode directory
        episode_json = args.episode
        if not episode_json:
            for parent in [path, path.parent, path.parent.parent]:
                candidate = parent / "episode.json"
                if candidate.exists():
                    episode_json = candidate
                    break

        if path.is_file():
            depth_files = [path]
        elif path.is_dir():
            depth_files = sorted(path.glob("*.png"))[:10]
        else:
            print(f"Skipping invalid path: {path}")
            continue

        for depth_file in depth_files:
            # Analyze unless quiet mode
            if not args.quiet:
                analyze_depth_image(depth_file)

            # Generate point cloud if requested
            if args.pointcloud:
                if not episode_json or not episode_json.exists():
                    print(f"Warning: No episode.json found, cannot generate point cloud for {depth_file.name}")
                    print("  Use --episode to specify camera intrinsics file")
                    continue

                try:
                    points, colors = depth_to_pointcloud_from_episode(
                        depth_file, episode_json,
                        max_depth=args.max_depth,
                        with_colors=args.color
                    )

                    # Determine output path
                    if args.output:
                        output_dir = args.output
                        output_dir.mkdir(parents=True, exist_ok=True)
                    else:
                        output_dir = depth_file.parent

                    ply_path = output_dir / f"{depth_file.stem}.ply"
                    save_pointcloud_ply(points, ply_path, colors=colors, binary=args.binary)

                    if generated_ply is None:
                        generated_ply = ply_path

                except Exception as e:
                    print(f"Error generating point cloud for {depth_file.name}: {e}")

    # Open viewer with first generated PLY if requested
    if args.view and generated_ply:
        open_viewer(generated_ply, port=args.port)

if __name__ == "__main__":
    main()
