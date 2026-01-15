#!/usr/bin/env python3
"""
Spatial Audio Mixer Skill - Wraps SpatialAudioMix for 3D audio positioning.

Provides:
- HRTF (Head-Related Transfer Function) spatialization
- Stereo panning and ambisonics support
- Distance attenuation models
- Room acoustics simulation (reverb)
- Occlusion and obstruction modeling
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

# Import audio engine components
try:
    from cyntra.eval.universe.spatial_audio import (
        AudioSource,
        DistanceModel,
        Listener,
        Quaternion,
        RoomAcoustics,
        RoomShape,
        SpatialAudioMix,
        SpatializationMode,
        SpatialMixConfig,
        SurfaceMaterial,
        Vector3,
        create_spatial_mix,
    )
    SPATIAL_AVAILABLE = True
except ImportError:
    SPATIAL_AVAILABLE = False


# Global spatial mix instance for persistent state
_spatial_mix: SpatialAudioMix | None = None


def get_spatial_mix() -> SpatialAudioMix:
    """Get or create the global spatial mix instance."""
    global _spatial_mix
    if _spatial_mix is None:
        _spatial_mix = create_spatial_mix(SpatialMixConfig())
    return _spatial_mix


def _add_source(
    source_id: str,
    position: list[float],
    volume: float = 1.0,
    spatialization_mode: str = "hrtf",
    distance_model: str = "inverse_clamped",
    min_distance: float = 1.0,
    max_distance: float = 100.0,
) -> dict[str, Any]:
    """Add a 3D audio source to the spatial mix."""
    spatial_mix = get_spatial_mix()

    try:
        source = AudioSource(
            id=source_id,
            position=Vector3(position[0], position[1], position[2]),
            volume=volume,
            spatialization_mode=SpatializationMode(spatialization_mode),
            distance_model=DistanceModel(distance_model),
            min_distance=min_distance,
            max_distance=max_distance,
        )

        spatial_mix.add_source(source)

        return {
            "success": True,
            "source_id": source_id,
            "position": position,
            "mode": spatialization_mode,
            "distance_model": distance_model,
            "status": spatial_mix.get_status(),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to add source: {str(e)}",
        }


def _update_source(
    source_id: str,
    position: list[float] | None = None,
    volume: float | None = None,
    occlusion: float | None = None,
) -> dict[str, Any]:
    """Update an existing audio source."""
    spatial_mix = get_spatial_mix()

    source = spatial_mix.get_source(source_id)
    if not source:
        return {"success": False, "error": f"Source not found: {source_id}"}

    try:
        if position is not None:
            spatial_mix.update_source_position(source_id, Vector3(*position))
        if volume is not None:
            source.volume = volume
        if occlusion is not None:
            source.occlusion = occlusion

        return {
            "success": True,
            "source_id": source_id,
            "position": source.position.to_tuple(),
            "volume": source.volume,
            "occlusion": source.occlusion,
            "status": spatial_mix.get_status(),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to update source: {str(e)}",
        }


def _remove_source(source_id: str) -> dict[str, Any]:
    """Remove an audio source from the spatial mix."""
    spatial_mix = get_spatial_mix()

    try:
        spatial_mix.remove_source(source_id)
        return {
            "success": True,
            "source_id": source_id,
            "status": spatial_mix.get_status(),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to remove source: {str(e)}",
        }


def _set_listener(
    position: list[float],
    forward: list[float] | None = None,
    up: list[float] | None = None,
) -> dict[str, Any]:
    """Set the listener (camera/player) position and orientation."""
    spatial_mix = get_spatial_mix()

    try:
        pos = Vector3(*position)

        if forward:
            fwd = Vector3(*forward)
            up_vec = Vector3(*(up or [0, 1, 0]))
            spatial_mix.set_listener_transform(pos, fwd, up_vec)
        else:
            spatial_mix.set_listener_position(pos)

        listener = spatial_mix.listener
        return {
            "success": True,
            "listener": {
                "position": listener.position.to_tuple(),
                "forward": listener.forward.to_tuple() if hasattr(listener, "forward") else None,
            },
            "status": spatial_mix.get_status(),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to set listener: {str(e)}",
        }


def _set_room(room_config: dict[str, Any]) -> dict[str, Any]:
    """Set room acoustics for reverb processing."""
    spatial_mix = get_spatial_mix()

    try:
        room = RoomAcoustics(
            id=room_config.get("id", "room_default"),
            shape=RoomShape(room_config.get("shape", "rectangular")),
            width=room_config.get("width", 10.0),
            height=room_config.get("height", 3.0),
            depth=room_config.get("depth", 10.0),
            reverb_time=room_config.get("reverb_time", 1.0),
            wall_material=SurfaceMaterial(room_config.get("wall_material", "concrete")),
        )

        spatial_mix.set_room(room)

        return {
            "success": True,
            "room": {
                "id": room.id,
                "shape": room.shape.value,
                "volume": room.volume,
                "reverb_time": room.reverb_time,
            },
            "status": spatial_mix.get_status(),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to set room: {str(e)}",
        }


def _get_status() -> dict[str, Any]:
    """Get current spatial mix status."""
    spatial_mix = get_spatial_mix()

    return {
        "success": True,
        "status": spatial_mix.get_status(),
    }


def execute(
    action: str,
    source_id: str | None = None,
    position: list[float] | None = None,
    forward: list[float] | None = None,
    up: list[float] | None = None,
    volume: float = 1.0,
    occlusion: float = 0.0,
    spatialization_mode: str = "hrtf",
    distance_model: str = "inverse_clamped",
    min_distance: float = 1.0,
    max_distance: float = 100.0,
    room_config: dict[str, Any] | None = None,
    buffer_name: str | None = None,
) -> dict[str, Any]:
    """
    Execute spatial audio mixer actions.

    Args:
        action: Action to perform (add_source, update_source, etc.)
        source_id: Unique identifier for audio source
        position: [x, y, z] position in meters
        forward: Forward direction vector for listener
        up: Up direction vector for listener
        volume: Volume level (0.0-1.0)
        occlusion: Occlusion amount (0.0-1.0)
        spatialization_mode: HRTF, stereo_pan, or ambisonics_foa
        distance_model: Distance attenuation model
        min_distance: Distance where attenuation starts
        max_distance: Distance where attenuation reaches maximum
        room_config: Room acoustics configuration
        buffer_name: Audio buffer name for processing

    Returns:
        Result with success status and spatial mix state
    """
    if not SPATIAL_AVAILABLE:
        return {
            "success": False,
            "error": "SpatialAudioMix not available. Ensure cyntra.universe.spatial_audio is importable.",
        }

    if action == "add_source":
        if source_id is None:
            return {"success": False, "error": "source_id required for add_source action"}
        if position is None:
            return {"success": False, "error": "position required for add_source action"}
        return _add_source(
            source_id=source_id,
            position=position,
            volume=volume,
            spatialization_mode=spatialization_mode,
            distance_model=distance_model,
            min_distance=min_distance,
            max_distance=max_distance,
        )

    elif action == "update_source":
        if source_id is None:
            return {"success": False, "error": "source_id required for update_source action"}
        return _update_source(
            source_id=source_id,
            position=position,
            volume=volume if volume != 1.0 else None,  # Only update if changed
            occlusion=occlusion if occlusion != 0.0 else None,
        )

    elif action == "remove_source":
        if source_id is None:
            return {"success": False, "error": "source_id required for remove_source action"}
        return _remove_source(source_id)

    elif action == "set_listener":
        if position is None:
            return {"success": False, "error": "position required for set_listener action"}
        return _set_listener(position, forward, up)

    elif action == "set_room":
        if room_config is None:
            return {"success": False, "error": "room_config required for set_room action"}
        return _set_room(room_config)

    elif action == "get_status":
        return _get_status()

    elif action == "process_audio":
        # Future: actual audio processing
        return {
            "success": True,
            "message": "Audio processing placeholder - actual processing requires audio buffer",
            "status": get_spatial_mix().get_status(),
        }

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: add_source, update_source, remove_source, set_listener, set_room, process_audio, get_status",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Spatial audio mixer")
    parser.add_argument(
        "action",
        choices=["add_source", "update_source", "remove_source", "set_listener", "set_room", "process_audio", "get_status"],
        help="Action to perform",
    )
    parser.add_argument("--source-id", help="Source ID")
    parser.add_argument("--position", help="Position as JSON array [x, y, z]")
    parser.add_argument("--forward", help="Forward direction as JSON array [x, y, z]")
    parser.add_argument("--up", help="Up direction as JSON array [x, y, z]")
    parser.add_argument("--volume", type=float, default=1.0, help="Volume (0.0-1.0)")
    parser.add_argument("--occlusion", type=float, default=0.0, help="Occlusion (0.0-1.0)")
    parser.add_argument("--spatialization-mode", default="hrtf", help="Spatialization mode")
    parser.add_argument("--distance-model", default="inverse_clamped", help="Distance model")
    parser.add_argument("--min-distance", type=float, default=1.0, help="Min distance")
    parser.add_argument("--max-distance", type=float, default=100.0, help="Max distance")
    parser.add_argument("--room-config", help="Room config as JSON string")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    position = json.loads(args.position) if args.position else None
    forward = json.loads(args.forward) if args.forward else None
    up = json.loads(args.up) if args.up else None
    room_config = json.loads(args.room_config) if args.room_config else None

    result = execute(
        action=args.action,
        source_id=args.source_id,
        position=position,
        forward=forward,
        up=up,
        volume=args.volume,
        occlusion=args.occlusion,
        spatialization_mode=args.spatialization_mode,
        distance_model=args.distance_model,
        min_distance=args.min_distance,
        max_distance=args.max_distance,
        room_config=room_config,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
