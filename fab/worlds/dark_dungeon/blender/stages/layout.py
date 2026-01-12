"""
Layout Stage - Generate dungeon room and corridor layout.

Creates a procedural dungeon layout with:
- Multiple rooms of varying sizes
- Connecting corridors
- Entry and exit points

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, List, Mapping, Tuple
import math
import random


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the layout stage."""

    errors = []
    metadata = {}

    try:
        import bpy
        from mathutils import Vector
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Load prepared scene
    prepare_dir = inputs.get("prepare")
    if not prepare_dir:
        errors.append("Missing 'prepare' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    prepared_blend = prepare_dir / "prepared.blend"
    if not prepared_blend.exists():
        errors.append(f"Prepared blend not found: {prepared_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(prepared_blend))

    # Re-seed RNG from manifest
    seed = manifest.get("determinism", {}).get("seed", 42)
    random.seed(seed)

    # Get layout parameters
    layout_params = params.get("layout", {})
    room_count = layout_params.get("room_count", 8)
    corridor_width = layout_params.get("corridor_width_m", 3.0)
    ceiling_height = layout_params.get("ceiling_height_m", 4.0)
    complexity = layout_params.get("complexity", "medium")
    dead_ends = layout_params.get("dead_ends", True)

    # Room size ranges based on complexity
    complexity_scales = {
        "simple": (8, 12),
        "medium": (6, 14),
        "labyrinth": (4, 10),
    }
    min_room_size, max_room_size = complexity_scales.get(complexity, (6, 14))

    # ==========================================================================
    # DUNGEON GENERATION ALGORITHM
    # ==========================================================================

    class Room:
        def __init__(self, x: float, z: float, width: float, depth: float, room_id: int):
            self.x = x
            self.z = z
            self.width = width
            self.depth = depth
            self.id = room_id
            self.connections: List[int] = []

        @property
        def center(self) -> Tuple[float, float]:
            return (self.x + self.width / 2, self.z + self.depth / 2)

        @property
        def bounds(self) -> Tuple[float, float, float, float]:
            return (self.x, self.z, self.x + self.width, self.z + self.depth)

        def intersects(self, other: "Room", padding: float = 2.0) -> bool:
            ax1, az1, ax2, az2 = self.bounds
            bx1, bz1, bx2, bz2 = other.bounds
            return not (
                ax2 + padding < bx1 or bx2 + padding < ax1 or
                az2 + padding < bz1 or bz2 + padding < az1
            )

    def generate_rooms(count: int) -> List[Room]:
        rooms = []
        max_attempts = 100

        # First room at origin
        w = random.uniform(min_room_size, max_room_size)
        d = random.uniform(min_room_size, max_room_size)
        rooms.append(Room(-w/2, -d/2, w, d, 0))

        for i in range(1, count):
            placed = False
            for _ in range(max_attempts):
                # Pick a random existing room to branch from
                base_room = random.choice(rooms)
                bx, bz = base_room.center

                # Random direction and distance
                angle = random.uniform(0, 2 * math.pi)
                dist = random.uniform(15, 30)

                w = random.uniform(min_room_size, max_room_size)
                d = random.uniform(min_room_size, max_room_size)
                nx = bx + math.cos(angle) * dist - w/2
                nz = bz + math.sin(angle) * dist - d/2

                new_room = Room(nx, nz, w, d, i)

                # Check intersections
                if not any(new_room.intersects(r) for r in rooms):
                    rooms.append(new_room)
                    placed = True
                    break

            if not placed:
                print(f"Warning: Could not place room {i}")

        return rooms

    def connect_rooms(rooms: List[Room]) -> List[Tuple[int, int]]:
        """Create minimum spanning tree connections plus some extras."""
        if len(rooms) < 2:
            return []

        connections = []
        connected = {0}
        unconnected = set(range(1, len(rooms)))

        # MST using Prim's algorithm
        while unconnected:
            best_dist = float('inf')
            best_pair = None

            for ci in connected:
                for ui in unconnected:
                    cx, cz = rooms[ci].center
                    ux, uz = rooms[ui].center
                    dist = math.sqrt((cx - ux)**2 + (cz - uz)**2)
                    if dist < best_dist:
                        best_dist = dist
                        best_pair = (ci, ui)

            if best_pair:
                connections.append(best_pair)
                rooms[best_pair[0]].connections.append(best_pair[1])
                rooms[best_pair[1]].connections.append(best_pair[0])
                connected.add(best_pair[1])
                unconnected.remove(best_pair[1])

        # Add some extra connections for loops
        extra_count = max(1, len(rooms) // 4)
        for _ in range(extra_count):
            r1 = random.randint(0, len(rooms) - 1)
            r2 = random.randint(0, len(rooms) - 1)
            if r1 != r2 and r2 not in rooms[r1].connections:
                cx, cz = rooms[r1].center
                ux, uz = rooms[r2].center
                dist = math.sqrt((cx - ux)**2 + (cz - uz)**2)
                if dist < 40:  # Only short extra connections
                    connections.append((r1, r2))
                    rooms[r1].connections.append(r2)
                    rooms[r2].connections.append(r1)

        return connections

    # Generate layout
    rooms = generate_rooms(room_count)
    corridors = connect_rooms(rooms)

    metadata["rooms_generated"] = len(rooms)
    metadata["corridors_generated"] = len(corridors)
    print(f"✓ Generated {len(rooms)} rooms with {len(corridors)} corridors")

    # ==========================================================================
    # CREATE LAYOUT EMPTIES (markers for architecture stage)
    # ==========================================================================

    # Create collection for layout markers
    layout_collection = bpy.data.collections.new("Layout")
    bpy.context.scene.collection.children.link(layout_collection)

    def link_to_layout(obj):
        """Safely move object to layout collection."""
        # Unlink from any existing collections
        for coll in obj.users_collection:
            coll.objects.unlink(obj)
        layout_collection.objects.link(obj)

    # Create room markers
    for room in rooms:
        bpy.ops.object.empty_add(
            type="CUBE",
            location=(room.center[0], 0, room.center[1])
        )
        marker = bpy.context.active_object
        marker.name = f"ROOM_{room.id}"
        marker.scale = (room.width / 2, ceiling_height / 2, room.depth / 2)
        marker["room_width"] = room.width
        marker["room_depth"] = room.depth
        marker["room_height"] = ceiling_height

        # Move to layout collection
        link_to_layout(marker)

    # Create corridor markers
    for i, (r1_id, r2_id) in enumerate(corridors):
        r1, r2 = rooms[r1_id], rooms[r2_id]
        c1x, c1z = r1.center
        c2x, c2z = r2.center

        # L-shaped corridor (horizontal then vertical)
        mid_x = c2x
        mid_z = c1z

        # Segment 1: from r1 to corner
        bpy.ops.object.empty_add(
            type="ARROWS",
            location=((c1x + mid_x) / 2, 0, c1z)
        )
        seg1 = bpy.context.active_object
        seg1.name = f"CORRIDOR_{i}_SEG1"
        seg1["corridor_width"] = corridor_width
        seg1["corridor_height"] = ceiling_height
        seg1["start_x"] = c1x
        seg1["start_z"] = c1z
        seg1["end_x"] = mid_x
        seg1["end_z"] = mid_z
        link_to_layout(seg1)

        # Segment 2: from corner to r2
        bpy.ops.object.empty_add(
            type="ARROWS",
            location=(mid_x, 0, (mid_z + c2z) / 2)
        )
        seg2 = bpy.context.active_object
        seg2.name = f"CORRIDOR_{i}_SEG2"
        seg2["corridor_width"] = corridor_width
        seg2["corridor_height"] = ceiling_height
        seg2["start_x"] = mid_x
        seg2["start_z"] = mid_z
        seg2["end_x"] = c2x
        seg2["end_z"] = c2z
        link_to_layout(seg2)

    # Store layout data as JSON custom property on scene
    import json
    layout_data = {
        "rooms": [
            {"id": r.id, "x": r.x, "z": r.z, "width": r.width, "depth": r.depth}
            for r in rooms
        ],
        "corridors": corridors,
        "ceiling_height": ceiling_height,
        "corridor_width": corridor_width,
    }
    bpy.context.scene["dungeon_layout"] = json.dumps(layout_data)

    print("✓ Created layout markers")

    # ==========================================================================
    # SAVE LAYOUT SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    layout_blend = stage_dir / "layout.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(layout_blend))

    metadata["complexity"] = complexity
    metadata["corridor_width_m"] = corridor_width
    metadata["ceiling_height_m"] = ceiling_height

    print(f"✓ Layout stage complete")

    return {
        "success": True,
        "outputs": [str(layout_blend)],
        "metadata": metadata,
        "errors": [],
    }
