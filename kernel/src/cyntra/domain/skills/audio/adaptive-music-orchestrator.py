#!/usr/bin/env python3
"""
Adaptive Music Orchestrator Skill - Wraps StemOrchestrator for adaptive game music.

Provides:
- Vertical layering (intensity-based stem mixing)
- Horizontal resequencing (segment-based transitions)
- Musical stingers and accents
- State machine for music progression
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

# Import audio engine components
try:
    from cyntra.eval.universe.stem_orchestrator import (
        AdaptiveMusicCue,
        MusicSegment,
        MusicState,
        MusicStem,
        OrchestratorConfig,
        StemCategory,
        StemOrchestrator,
        Stinger,
        TransitionType,
        VolumeCurve,
        create_orchestrator,
        load_cue_from_dict,
    )
    ORCHESTRATOR_AVAILABLE = True
except ImportError:
    ORCHESTRATOR_AVAILABLE = False


# Global orchestrator instance for persistent state
_orchestrator: StemOrchestrator | None = None


def get_orchestrator() -> StemOrchestrator:
    """Get or create the global orchestrator instance."""
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = create_orchestrator(OrchestratorConfig())
    return _orchestrator


def _load_cue(cue_config: dict[str, Any]) -> dict[str, Any]:
    """Load an adaptive music cue into the orchestrator."""
    orchestrator = get_orchestrator()

    try:
        # Build stems from config
        stem_objects = []
        for s in cue_config.get("stems", []):
            audio_path = s.get("audio_path", "/tmp/placeholder.wav")
            stem = MusicStem(
                id=s.get("id", f"stem_{len(stem_objects)}"),
                audio_path=Path(audio_path),
                category=StemCategory(s.get("category", "melody")),
                intensity_min=s.get("intensity_min", 0.0),
                intensity_max=s.get("intensity_max", 1.0),
                base_volume=s.get("volume", s.get("base_volume", 1.0)),
                volume_curve=VolumeCurve(s.get("volume_curve", "equal_power")),
                loop=s.get("loop", True),
            )
            stem_objects.append(stem)

        # Build stingers from config
        stinger_objects = []
        for st in cue_config.get("stingers", []):
            audio_path = st.get("audio_path", "/tmp/placeholder.wav")
            stinger = Stinger(
                id=st.get("id", f"stinger_{len(stinger_objects)}"),
                audio_path=Path(audio_path),
                sync_to_beat=st.get("sync_to_beat", True),
                sync_to_bar=st.get("sync_to_bar", False),
                duck_music=st.get("duck_music", True),
                duck_db=st.get("duck_db", -6.0),
            )
            stinger_objects.append(stinger)

        # Parse time signature
        time_sig_raw = cue_config.get("time_signature", [4, 4])
        time_sig = tuple(time_sig_raw) if isinstance(time_sig_raw, list) else (4, 4)

        # Create cue
        cue = AdaptiveMusicCue(
            id=cue_config.get("id", "cue_default"),
            name=cue_config.get("name", "Untitled Cue"),
            stems=stem_objects,
            bpm=cue_config.get("bpm", 120.0),
            time_signature=time_sig,
            duration_bars=cue_config.get("duration_bars", 32),
            key_root=cue_config.get("key_root", 0),
            key_mode=cue_config.get("key_mode", "major"),
            intro_bars=cue_config.get("intro_bars", 0),
            outro_bars=cue_config.get("outro_bars", 0),
            transition_points=cue_config.get("transition_points", []),
            stingers=stinger_objects,
        )

        orchestrator.load_cue(cue)

        return {
            "success": True,
            "cue_id": cue.id,
            "name": cue.name,
            "bpm": cue.bpm,
            "stems": len(stem_objects),
            "stingers": len(stinger_objects),
            "bar_duration_seconds": cue.bar_duration_seconds,
            "status": orchestrator.get_status(),
        }

    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to load cue: {str(e)}",
        }


def _set_intensity(intensity: float) -> dict[str, Any]:
    """Set the music intensity level (0.0 to 1.0)."""
    orchestrator = get_orchestrator()

    intensity = max(0.0, min(1.0, intensity))
    orchestrator.set_intensity(intensity)

    return {
        "success": True,
        "intensity": intensity,
        "status": orchestrator.get_status(),
    }


def _set_state(state: str, force: bool = False) -> dict[str, Any]:
    """Set the music state."""
    orchestrator = get_orchestrator()

    try:
        music_state = MusicState(state)
    except ValueError:
        return {
            "success": False,
            "error": f"Invalid state: {state}. Valid states: {[s.value for s in MusicState]}",
        }

    success = orchestrator.set_music_state(music_state, force=force)

    return {
        "success": success,
        "current_state": orchestrator.get_music_state().value,
        "previous_state": orchestrator.state_machine.previous_state.value,
        "status": orchestrator.get_status(),
    }


def _transition_cue(
    cue_config: dict[str, Any],
    transition_type: str = "crossfade",
) -> dict[str, Any]:
    """Transition to a new music cue."""
    orchestrator = get_orchestrator()

    try:
        trans_type = TransitionType(transition_type)
    except ValueError:
        trans_type = TransitionType.CROSSFADE

    # Load the new cue first
    load_result = _load_cue(cue_config)
    if not load_result.get("success"):
        return load_result

    # Transition happens automatically when cue is loaded
    # (StemOrchestrator handles this internally)

    return {
        "success": True,
        "transition_type": trans_type.value,
        "status": orchestrator.get_status(),
    }


def _trigger_stinger(stinger_id: str, immediate: bool = False) -> dict[str, Any]:
    """Trigger a musical stinger/accent."""
    orchestrator = get_orchestrator()

    orchestrator.trigger_stinger(stinger_id, immediate=immediate)

    return {
        "success": True,
        "stinger_id": stinger_id,
        "immediate": immediate,
        "active_stingers": len(orchestrator.stinger_system.active_stingers),
        "status": orchestrator.get_status(),
    }


def _get_status() -> dict[str, Any]:
    """Get current orchestrator status."""
    orchestrator = get_orchestrator()

    return {
        "success": True,
        "status": orchestrator.get_status(),
    }


def execute(
    action: str,
    cue_config: dict[str, Any] | None = None,
    intensity: float | None = None,
    state: str | None = None,
    stinger_id: str | None = None,
    immediate: bool = False,
    transition_type: str = "crossfade",
    force: bool = False,
) -> dict[str, Any]:
    """
    Execute adaptive music orchestrator actions.

    Args:
        action: Action to perform (load_cue, set_intensity, set_state, etc.)
        cue_config: Cue configuration for load_cue/transition_cue
        intensity: Intensity value (0.0-1.0) for set_intensity
        state: Music state for set_state
        stinger_id: Stinger ID for trigger_stinger
        immediate: Trigger immediately without beat/bar sync
        transition_type: Type of transition for transition_cue
        force: Force state transition

    Returns:
        Result with success status and orchestrator state
    """
    if not ORCHESTRATOR_AVAILABLE:
        return {
            "success": False,
            "error": "StemOrchestrator not available. Ensure cyntra.universe.stem_orchestrator is importable.",
        }

    if action == "load_cue":
        if cue_config is None:
            return {"success": False, "error": "cue_config required for load_cue action"}
        return _load_cue(cue_config)

    elif action == "set_intensity":
        if intensity is None:
            return {"success": False, "error": "intensity required for set_intensity action"}
        return _set_intensity(intensity)

    elif action == "set_state":
        if state is None:
            return {"success": False, "error": "state required for set_state action"}
        return _set_state(state, force=force)

    elif action == "transition_cue":
        if cue_config is None:
            return {"success": False, "error": "cue_config required for transition_cue action"}
        return _transition_cue(cue_config, transition_type)

    elif action == "trigger_stinger":
        if stinger_id is None:
            return {"success": False, "error": "stinger_id required for trigger_stinger action"}
        return _trigger_stinger(stinger_id, immediate)

    elif action == "get_status":
        return _get_status()

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: load_cue, set_intensity, set_state, transition_cue, trigger_stinger, get_status",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Adaptive music orchestrator")
    parser.add_argument(
        "action",
        choices=["load_cue", "set_intensity", "set_state", "transition_cue", "trigger_stinger", "get_status"],
        help="Action to perform",
    )
    parser.add_argument("--cue-config", help="Cue config as JSON string")
    parser.add_argument("--intensity", type=float, help="Intensity value (0.0-1.0)")
    parser.add_argument("--state", help="Music state")
    parser.add_argument("--stinger-id", help="Stinger ID")
    parser.add_argument("--immediate", action="store_true", help="Trigger immediately")
    parser.add_argument("--transition-type", default="crossfade", help="Transition type")
    parser.add_argument("--force", action="store_true", help="Force state transition")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    cue_config = json.loads(args.cue_config) if args.cue_config else None

    result = execute(
        action=args.action,
        cue_config=cue_config,
        intensity=args.intensity,
        state=args.state,
        stinger_id=args.stinger_id,
        immediate=args.immediate,
        transition_type=args.transition_type,
        force=args.force,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
