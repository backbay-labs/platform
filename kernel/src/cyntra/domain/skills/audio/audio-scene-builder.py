#!/usr/bin/env python3
"""
Audio Scene Builder Skill - High-level orchestration for complete audio scenes.

Coordinates multiple audio sub-skills to build production-ready audio environments:
- Music generation and adaptive layering
- Spatial audio positioning and room acoustics
- Sound effects and ambience
- Voice/dialogue synthesis
- Loudness normalization and mastering
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

# Try importing sub-skill modules
try:
    import importlib.util

    SKILLS_PATH = Path(__file__).parent
except Exception:
    SKILLS_PATH = None


# =============================================================================
# Data Structures
# =============================================================================


@dataclass
class AudioAsset:
    """Represents a generated or loaded audio asset."""

    id: str
    category: str  # music, sfx, ambience, voice
    path: Path | None
    duration_seconds: float
    sample_rate: int
    channels: int
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class CuePoint:
    """Timing cue for audio events."""

    id: str
    time_seconds: float
    duration_seconds: float
    asset_id: str
    category: str
    parameters: dict[str, Any] = field(default_factory=dict)


@dataclass
class SpatialSource:
    """3D audio source placement."""

    id: str
    asset_id: str
    position: tuple[float, float, float]
    volume: float = 1.0
    loop: bool = False
    distance_model: str = "inverse_clamped"


@dataclass
class AudioScene:
    """Complete audio scene definition."""

    id: str
    scene_type: str
    duration_seconds: float
    assets: dict[str, AudioAsset] = field(default_factory=dict)
    cue_sheet: list[CuePoint] = field(default_factory=list)
    spatial_map: list[SpatialSource] = field(default_factory=list)
    stem_paths: dict[str, Path] = field(default_factory=dict)
    mix_path: Path | None = None
    manifest_path: Path | None = None
    loudness_report: dict[str, Any] = field(default_factory=dict)


# =============================================================================
# Scene Storage
# =============================================================================

_scenes: dict[str, AudioScene] = {}


def get_scene(scene_id: str) -> AudioScene | None:
    """Get a scene by ID."""
    return _scenes.get(scene_id)


def store_scene(scene: AudioScene) -> None:
    """Store a scene."""
    _scenes[scene.id] = scene


# =============================================================================
# Sub-Skill Loaders
# =============================================================================


def _load_skill_module(skill_name: str):
    """Dynamically load a skill module."""
    if SKILLS_PATH is None:
        return None

    skill_file = SKILLS_PATH / f"{skill_name}.py"
    if not skill_file.exists():
        return None

    try:
        spec = importlib.util.spec_from_file_location(skill_name.replace("-", "_"), skill_file)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    except Exception:
        return None


# Lazy-loaded skill modules
_buffer_manager = None
_spatial_mixer = None
_loudness_master = None
_music_composer = None
_sfx_generator = None


def get_buffer_manager():
    """Get buffer manager skill module."""
    global _buffer_manager
    if _buffer_manager is None:
        _buffer_manager = _load_skill_module("audio-buffer-manager")
    return _buffer_manager


def get_spatial_mixer():
    """Get spatial mixer skill module."""
    global _spatial_mixer
    if _spatial_mixer is None:
        _spatial_mixer = _load_skill_module("spatial-audio-mixer")
    return _spatial_mixer


def get_loudness_master():
    """Get loudness master skill module."""
    global _loudness_master
    if _loudness_master is None:
        _loudness_master = _load_skill_module("loudness-master")
    return _loudness_master


def get_music_composer():
    """Get music theory composer skill module."""
    global _music_composer
    if _music_composer is None:
        _music_composer = _load_skill_module("music-theory-composer")
    return _music_composer


def get_sfx_generator():
    """Get procedural SFX generator skill module."""
    global _sfx_generator
    if _sfx_generator is None:
        _sfx_generator = _load_skill_module("procedural-sfx-generator")
    return _sfx_generator


# =============================================================================
# Scene Type Presets
# =============================================================================

SCENE_PRESETS = {
    "exploration": {
        "music_style": "ambient",
        "music_mood": "peaceful",
        "tempo_bpm": 80,
        "reverb_preset": "outdoor",
        "ambience_layers": ["wind_light", "birds", "leaves"],
        "sfx_events": ["footstep"],
    },
    "combat": {
        "music_style": "epic",
        "music_mood": "intense",
        "tempo_bpm": 140,
        "reverb_preset": "medium_room",
        "ambience_layers": ["tension_drone"],
        "sfx_events": ["impact", "whoosh", "explosion"],
    },
    "cutscene": {
        "music_style": "cinematic",
        "music_mood": "dramatic",
        "tempo_bpm": 100,
        "reverb_preset": "large_hall",
        "ambience_layers": [],
        "sfx_events": [],
    },
    "menu": {
        "music_style": "ambient",
        "music_mood": "neutral",
        "tempo_bpm": 90,
        "reverb_preset": "small_room",
        "ambience_layers": [],
        "sfx_events": ["ui_click"],
    },
    "ambient": {
        "music_style": "ambient",
        "music_mood": "peaceful",
        "tempo_bpm": 60,
        "reverb_preset": "outdoor",
        "ambience_layers": ["wind_light", "distant_water", "birds"],
        "sfx_events": [],
    },
    "dialogue": {
        "music_style": "ambient",
        "music_mood": "neutral",
        "tempo_bpm": 70,
        "reverb_preset": "medium_room",
        "ambience_layers": [],
        "sfx_events": [],
    },
    "gameplay": {
        "music_style": "adaptive",
        "music_mood": "dynamic",
        "tempo_bpm": 110,
        "reverb_preset": "medium_room",
        "ambience_layers": ["environment"],
        "sfx_events": ["footstep", "impact"],
    },
}

REVERB_PRESETS = {
    "outdoor": {
        "shape": "rectangular",
        "width": 50.0,
        "height": 20.0,
        "depth": 50.0,
        "reverb_time": 0.3,
        "wall_material": "grass",
    },
    "small_room": {
        "shape": "rectangular",
        "width": 4.0,
        "height": 2.5,
        "depth": 4.0,
        "reverb_time": 0.4,
        "wall_material": "wood",
    },
    "medium_room": {
        "shape": "rectangular",
        "width": 10.0,
        "height": 3.0,
        "depth": 8.0,
        "reverb_time": 0.8,
        "wall_material": "concrete",
    },
    "large_hall": {
        "shape": "rectangular",
        "width": 30.0,
        "height": 10.0,
        "depth": 40.0,
        "reverb_time": 2.0,
        "wall_material": "stone",
    },
    "cave": {
        "shape": "rectangular",
        "width": 20.0,
        "height": 15.0,
        "depth": 30.0,
        "reverb_time": 3.5,
        "wall_material": "stone",
    },
}


# =============================================================================
# Build Scene
# =============================================================================


def _build_scene(
    scene_id: str,
    scene_type: str,
    output_dir: str | Path,
    duration_seconds: int = 60,
    music_config: dict[str, Any] | None = None,
    ambience_config: dict[str, Any] | None = None,
    sfx_config: dict[str, Any] | None = None,
    voice_config: dict[str, Any] | None = None,
    spatial_config: dict[str, Any] | None = None,
    loudness_target: str = "game",
    seed: int = 42,
) -> dict[str, Any]:
    """Build a complete audio scene from configuration."""
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    # Get preset defaults
    preset = SCENE_PRESETS.get(scene_type, SCENE_PRESETS["gameplay"])

    # Merge with provided configs
    music_cfg = {**preset, **(music_config or {})}
    ambience_cfg = ambience_config or {"layers": preset["ambience_layers"]}
    sfx_cfg = sfx_config or {"events": preset["sfx_events"]}
    spatial_cfg = spatial_config or {"reverb_preset": preset["reverb_preset"]}

    # Create scene
    scene = AudioScene(
        id=scene_id,
        scene_type=scene_type,
        duration_seconds=float(duration_seconds),
    )

    _rng = np.random.default_rng(seed)  # Reserved for future procedural generation
    assets_generated = []
    cue_sheet = []

    # === Generate Music Stem ===
    music_stem_path = output_path / "stems" / "music.wav"
    music_stem_path.parent.mkdir(parents=True, exist_ok=True)

    # Generate music using music theory composer for structure
    composer = get_music_composer()
    if composer is not None:
        # Create chord progression based on mood
        progression_style = {
            "peaceful": "pop",
            "intense": "epic",
            "dramatic": "cinematic",
            "neutral": "pop",
            "dynamic": "epic",
        }.get(music_cfg.get("mood", "neutral"), "pop")

        prog_result = composer.execute(
            action="create_progression",
            root_note=music_cfg.get("key", "C"),
            scale=music_cfg.get("mode", "major"),
            progression_style=progression_style,
            progression_length=8,
        )

        if prog_result.get("success"):
            scene.assets["music_progression"] = AudioAsset(
                id="music_progression",
                category="music",
                path=None,
                duration_seconds=float(duration_seconds),
                sample_rate=44100,
                channels=2,
                metadata={
                    "progression": prog_result.get("progression"),
                    "chord_names": prog_result.get("chord_names"),
                },
            )
            assets_generated.append("music_progression")

    # Generate placeholder music stem (sine wave drone for now)
    # In production, this would call music-generator skill
    sample_rate = 44100
    t = np.linspace(0, duration_seconds, int(sample_rate * duration_seconds))
    base_freq = 110.0  # A2

    # Simple ambient pad with harmonics
    music_data = np.zeros(len(t), dtype=np.float32)
    for harmonic in [1, 2, 3, 5]:
        amplitude = 0.15 / harmonic
        music_data += amplitude * np.sin(2 * np.pi * base_freq * harmonic * t).astype(np.float32)

    # Add slow LFO modulation
    lfo = 0.3 * np.sin(2 * np.pi * 0.1 * t)
    music_data = music_data * (0.7 + lfo).astype(np.float32)

    # Fade in/out
    fade_samples = int(sample_rate * 2)
    music_data[:fade_samples] *= np.linspace(0, 1, fade_samples)
    music_data[-fade_samples:] *= np.linspace(1, 0, fade_samples)

    # Save music stem
    buffer_mgr = get_buffer_manager()
    if buffer_mgr is not None:
        music_buffer = buffer_mgr.AudioBuffer(
            id="scene_music",
            data=music_data,
            sample_rate=sample_rate,
            channels=1,
        )
        buffer_mgr.store_buffer(music_buffer)
        save_result = buffer_mgr.execute(
            action="save",
            buffer_id="scene_music",
            output_path=str(music_stem_path),
            format="wav",
        )
        if save_result.get("success"):
            scene.stem_paths["music"] = music_stem_path
            scene.assets["music_stem"] = AudioAsset(
                id="music_stem",
                category="music",
                path=music_stem_path,
                duration_seconds=float(duration_seconds),
                sample_rate=sample_rate,
                channels=1,
                metadata={"style": music_cfg.get("music_style")},
            )
            assets_generated.append("music_stem")

            # Add music cue
            cue_sheet.append(
                CuePoint(
                    id="music_start",
                    time_seconds=0.0,
                    duration_seconds=float(duration_seconds),
                    asset_id="music_stem",
                    category="music",
                    parameters={"loop": True, "fade_in": 2.0},
                )
            )

    # === Generate Ambience Layers ===
    ambience_layers = ambience_cfg.get("layers", [])
    sfx_gen = get_sfx_generator()

    if sfx_gen is not None and ambience_layers:
        ambience_stem_path = output_path / "stems" / "ambience.wav"
        ambience_data = np.zeros(int(sample_rate * duration_seconds), dtype=np.float32)

        for i, layer_name in enumerate(ambience_layers):
            layer_seed = seed + i * 1000

            # Generate ambience layer
            amb_result = sfx_gen.execute(
                action="generate",
                sfx_type="ambience",
                ambience_layers=[layer_name.replace("_", " ")],
                duration_ms=int(duration_seconds * 1000),
                seed=layer_seed,
            )

            if amb_result.get("success"):
                layer_buffer = amb_result.get("buffer_name")
                if layer_buffer:
                    # Get the buffer data
                    layer_data = sfx_gen._buffers.get(layer_buffer)
                    if layer_data is not None:
                        # Mix layer into ambience
                        layer_volume = 0.3 / len(ambience_layers)
                        min_len = min(len(ambience_data), len(layer_data))
                        ambience_data[:min_len] += layer_volume * layer_data[:min_len]

        # Normalize ambience
        max_val = np.abs(ambience_data).max()
        if max_val > 0:
            ambience_data = ambience_data / max_val * 0.7

        # Save ambience stem
        if buffer_mgr is not None:
            ambience_buffer = buffer_mgr.AudioBuffer(
                id="scene_ambience",
                data=ambience_data,
                sample_rate=sample_rate,
                channels=1,
            )
            buffer_mgr.store_buffer(ambience_buffer)
            save_result = buffer_mgr.execute(
                action="save",
                buffer_id="scene_ambience",
                output_path=str(ambience_stem_path),
                format="wav",
            )
            if save_result.get("success"):
                scene.stem_paths["ambience"] = ambience_stem_path
                scene.assets["ambience_stem"] = AudioAsset(
                    id="ambience_stem",
                    category="ambience",
                    path=ambience_stem_path,
                    duration_seconds=float(duration_seconds),
                    sample_rate=sample_rate,
                    channels=1,
                    metadata={"layers": ambience_layers},
                )
                assets_generated.append("ambience_stem")

                # Add ambience cue
                cue_sheet.append(
                    CuePoint(
                        id="ambience_start",
                        time_seconds=0.0,
                        duration_seconds=float(duration_seconds),
                        asset_id="ambience_stem",
                        category="ambience",
                        parameters={"loop": True},
                    )
                )

    # === Generate SFX Variations ===
    sfx_events = sfx_cfg.get("events", [])
    sfx_stem_path = output_path / "stems" / "sfx"
    sfx_stem_path.mkdir(parents=True, exist_ok=True)

    if sfx_gen is not None and sfx_events:
        variation_count = sfx_cfg.get("variation_count", 4)

        for event_type in sfx_events:
            for var_idx in range(variation_count):
                var_seed = seed + hash(event_type) + var_idx

                sfx_result = sfx_gen.execute(
                    action="generate",
                    sfx_type=event_type,
                    seed=var_seed,
                )

                if sfx_result.get("success"):
                    sfx_buffer = sfx_result.get("buffer_name")
                    if sfx_buffer:
                        # Save SFX variation
                        sfx_file = sfx_stem_path / f"{event_type}_{var_idx:02d}.wav"

                        # Get buffer data from generator
                        sfx_data = sfx_gen._buffers.get(sfx_buffer)
                        if sfx_data is not None and buffer_mgr is not None:
                            sfx_audio_buffer = buffer_mgr.AudioBuffer(
                                id=f"sfx_{event_type}_{var_idx}",
                                data=sfx_data,
                                sample_rate=sample_rate,
                                channels=1,
                            )
                            buffer_mgr.store_buffer(sfx_audio_buffer)
                            buffer_mgr.execute(
                                action="save",
                                buffer_id=f"sfx_{event_type}_{var_idx}",
                                output_path=str(sfx_file),
                                format="wav",
                            )

                            asset_id = f"sfx_{event_type}_{var_idx}"
                            scene.assets[asset_id] = AudioAsset(
                                id=asset_id,
                                category="sfx",
                                path=sfx_file,
                                duration_seconds=sfx_result.get("duration_seconds", 0.5),
                                sample_rate=sample_rate,
                                channels=1,
                                metadata={
                                    "event_type": event_type,
                                    "variation": var_idx,
                                },
                            )
                            assets_generated.append(asset_id)

    # === Set Up Spatial Audio ===
    spatial_mixer = get_spatial_mixer()

    if spatial_mixer is not None:
        # Set room acoustics
        reverb_preset_name = spatial_cfg.get("reverb_preset", "medium_room")
        reverb_preset = REVERB_PRESETS.get(reverb_preset_name, REVERB_PRESETS["medium_room"])

        spatial_mixer.execute(
            action="set_room",
            room_config={
                "id": f"{scene_id}_room",
                **reverb_preset,
            },
        )

        # Set listener position
        listener_height = spatial_cfg.get("listener_height", 1.7)
        spatial_mixer.execute(
            action="set_listener",
            position=[0.0, listener_height, 0.0],
            forward=[0.0, 0.0, 1.0],
            up=[0.0, 1.0, 0.0],
        )

        # Add spatial sources for stems
        if "music" in scene.stem_paths:
            spatial_mixer.execute(
                action="add_source",
                source_id="music_source",
                position=[0.0, 2.0, 5.0],  # Above and ahead
                spatialization_mode="stereo_pan",  # Music stays centered
            )
            scene.spatial_map.append(
                SpatialSource(
                    id="music_source",
                    asset_id="music_stem",
                    position=(0.0, 2.0, 5.0),
                    volume=0.8,
                    loop=True,
                )
            )

        if "ambience" in scene.stem_paths:
            spatial_mixer.execute(
                action="add_source",
                source_id="ambience_source",
                position=[0.0, 0.0, 0.0],  # Surrounds listener
                spatialization_mode="ambisonics_foa",
            )
            scene.spatial_map.append(
                SpatialSource(
                    id="ambience_source",
                    asset_id="ambience_stem",
                    position=(0.0, 0.0, 0.0),
                    volume=0.6,
                    loop=True,
                )
            )

    # === Create Final Mix ===
    mix_path = output_path / f"{scene_id}_mix.wav"

    # Mix all stems together
    mix_data = np.zeros(int(sample_rate * duration_seconds), dtype=np.float32)

    if buffer_mgr is not None:
        # Get music stem
        music_buffer = buffer_mgr.get_buffer("scene_music")
        if music_buffer:
            music_array = music_buffer.data
            min_len = min(len(mix_data), len(music_array))
            mix_data[:min_len] += 0.6 * music_array[:min_len]

        # Get ambience stem
        ambience_buffer = buffer_mgr.get_buffer("scene_ambience")
        if ambience_buffer:
            ambience_array = ambience_buffer.data
            min_len = min(len(mix_data), len(ambience_array))
            mix_data[:min_len] += 0.4 * ambience_array[:min_len]

    # Normalize mix
    max_val = np.abs(mix_data).max()
    if max_val > 0:
        mix_data = mix_data / max_val * 0.9

    # Save mix
    if buffer_mgr is not None:
        mix_buffer = buffer_mgr.AudioBuffer(
            id="scene_mix",
            data=mix_data,
            sample_rate=sample_rate,
            channels=1,
        )
        buffer_mgr.store_buffer(mix_buffer)
        buffer_mgr.execute(
            action="save",
            buffer_id="scene_mix",
            output_path=str(mix_path),
            format="wav",
        )
        scene.mix_path = mix_path

    # === Apply Loudness Normalization ===
    loudness_mgr = get_loudness_master()

    if loudness_mgr is not None and scene.mix_path:
        # Target LUFS based on loudness target
        target_lufs = {
            "streaming": -14.0,
            "broadcast": -24.0,
            "cinema": -27.0,
            "game": -18.0,
        }.get(loudness_target, -18.0)

        loudness_mgr.store_buffer("scene_mix", mix_data)

        # Measure current loudness
        measure_result = loudness_mgr.execute(
            action="measure",
            buffer_name="scene_mix",
        )

        if measure_result.get("success"):
            scene.loudness_report = {
                "original_lufs": measure_result.get("integrated_lufs"),
                "true_peak_dbtp": measure_result.get("true_peak_dbtp"),
                "target_lufs": target_lufs,
                "standard": loudness_target,
            }

            # Normalize if needed
            current_lufs = measure_result.get("integrated_lufs", -20.0)
            if abs(current_lufs - target_lufs) > 1.0:
                norm_result = loudness_mgr.execute(
                    action="normalize",
                    buffer_name="scene_mix",
                    output_buffer="scene_mix_normalized",
                    target_lufs=target_lufs,
                )

                if norm_result.get("success"):
                    scene.loudness_report["normalized_lufs"] = norm_result.get("after_lufs")
                    scene.loudness_report["gain_applied_db"] = norm_result.get("gain_applied_db")
                    # Note: normalized audio stored in output_buffer="scene_mix_normalized"
                    # The original mix was already saved at line 663

    # === Generate Manifest ===
    manifest_path = output_path / f"{scene_id}_manifest.json"
    scene.manifest_path = manifest_path
    scene.cue_sheet = cue_sheet

    manifest_data = {
        "scene_id": scene_id,
        "scene_type": scene_type,
        "duration_seconds": duration_seconds,
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "seed": seed,
        "config": {
            "music": music_cfg,
            "ambience": ambience_cfg,
            "sfx": sfx_cfg,
            "spatial": spatial_cfg,
            "loudness_target": loudness_target,
        },
        "assets": [
            {
                "id": asset.id,
                "category": asset.category,
                "path": str(asset.path) if asset.path else None,
                "duration_seconds": asset.duration_seconds,
                "sample_rate": asset.sample_rate,
                "channels": asset.channels,
                "metadata": asset.metadata,
            }
            for asset in scene.assets.values()
        ],
        "stem_paths": {k: str(v) for k, v in scene.stem_paths.items()},
        "mix_path": str(scene.mix_path) if scene.mix_path else None,
        "spatial_map": [
            {
                "id": src.id,
                "asset_id": src.asset_id,
                "position": src.position,
                "volume": src.volume,
                "loop": src.loop,
            }
            for src in scene.spatial_map
        ],
        "cue_sheet": [
            {
                "id": cue.id,
                "time_seconds": cue.time_seconds,
                "duration_seconds": cue.duration_seconds,
                "asset_id": cue.asset_id,
                "category": cue.category,
                "parameters": cue.parameters,
            }
            for cue in cue_sheet
        ],
        "loudness_report": scene.loudness_report,
    }

    manifest_path.write_text(json.dumps(manifest_data, indent=2))

    # Store scene
    store_scene(scene)

    return {
        "success": True,
        "scene_id": scene_id,
        "output_dir": str(output_path),
        "mix_path": str(scene.mix_path) if scene.mix_path else None,
        "stem_paths": {k: str(v) for k, v in scene.stem_paths.items()},
        "manifest_path": str(manifest_path),
        "duration_seconds": duration_seconds,
        "loudness_report": scene.loudness_report,
        "asset_inventory": assets_generated,
        "spatial_map": [{"id": s.id, "position": s.position} for s in scene.spatial_map],
        "cue_sheet": [{"id": c.id, "time": c.time_seconds} for c in cue_sheet],
    }


def _build_from_manifest(
    scene_id: str,
    scene_manifest: str | Path,
    output_dir: str | Path,
    loudness_target: str = "game",
) -> dict[str, Any]:
    """Build scene from a manifest YAML file."""
    manifest_path = Path(scene_manifest)

    if not manifest_path.exists():
        return {
            "success": False,
            "error": f"Manifest not found: {manifest_path}",
        }

    try:
        import yaml

        with open(manifest_path) as f:
            manifest = yaml.safe_load(f)
    except ImportError:
        # Fallback to JSON if PyYAML not available
        if manifest_path.suffix == ".json":
            with open(manifest_path) as f:
                manifest = json.load(f)
        else:
            return {
                "success": False,
                "error": "PyYAML not available and manifest is not JSON",
            }
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to load manifest: {e}",
        }

    # Extract config from manifest
    return _build_scene(
        scene_id=scene_id,
        scene_type=manifest.get("scene_type", "gameplay"),
        output_dir=output_dir,
        duration_seconds=manifest.get("duration_seconds", 60),
        music_config=manifest.get("music_config"),
        ambience_config=manifest.get("ambience_config"),
        sfx_config=manifest.get("sfx_config"),
        voice_config=manifest.get("voice_config"),
        spatial_config=manifest.get("spatial_config"),
        loudness_target=loudness_target,
        seed=manifest.get("seed", 42),
    )


def _export_scene(
    scene_id: str,
    output_dir: str | Path,
    export_format: str = "wav",
    include_stems: bool = True,
) -> dict[str, Any]:
    """Export scene to specified format."""
    scene = get_scene(scene_id)
    if scene is None:
        return {
            "success": False,
            "error": f"Scene not found: {scene_id}",
        }

    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    exported_files = []

    # Export mix
    if scene.mix_path and scene.mix_path.exists():
        if export_format == "wav":
            # Already WAV, just copy
            import shutil

            dest = output_path / scene.mix_path.name
            shutil.copy2(scene.mix_path, dest)
            exported_files.append(str(dest))
        else:
            # TODO: Convert to other formats (ogg, flac, wwise, fmod)
            exported_files.append(str(scene.mix_path))

    # Export stems if requested
    if include_stems:
        stems_dir = output_path / "stems"
        stems_dir.mkdir(parents=True, exist_ok=True)

        for _stem_name, stem_path in scene.stem_paths.items():
            if stem_path.exists():
                import shutil

                dest = stems_dir / stem_path.name
                shutil.copy2(stem_path, dest)
                exported_files.append(str(dest))

    # Export manifest
    if scene.manifest_path and scene.manifest_path.exists():
        import shutil

        dest = output_path / scene.manifest_path.name
        shutil.copy2(scene.manifest_path, dest)
        exported_files.append(str(dest))

    return {
        "success": True,
        "scene_id": scene_id,
        "output_dir": str(output_path),
        "format": export_format,
        "exported_files": exported_files,
        "include_stems": include_stems,
    }


def _analyze_scene(scene_id: str) -> dict[str, Any]:
    """Analyze an existing scene."""
    scene = get_scene(scene_id)
    if scene is None:
        return {
            "success": False,
            "error": f"Scene not found: {scene_id}",
        }

    return {
        "success": True,
        "scene_id": scene_id,
        "scene_type": scene.scene_type,
        "duration_seconds": scene.duration_seconds,
        "asset_count": len(scene.assets),
        "assets_by_category": {
            cat: len([a for a in scene.assets.values() if a.category == cat])
            for cat in ["music", "ambience", "sfx", "voice"]
        },
        "stem_count": len(scene.stem_paths),
        "has_mix": scene.mix_path is not None,
        "spatial_source_count": len(scene.spatial_map),
        "cue_count": len(scene.cue_sheet),
        "loudness_report": scene.loudness_report,
    }


def _update_scene(
    scene_id: str,
    music_config: dict[str, Any] | None = None,
    ambience_config: dict[str, Any] | None = None,
    sfx_config: dict[str, Any] | None = None,
    spatial_config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Update an existing scene with new configuration."""
    scene = get_scene(scene_id)
    if scene is None:
        return {
            "success": False,
            "error": f"Scene not found: {scene_id}",
        }

    # For now, rebuild the scene with updated config
    # In the future, this could do incremental updates
    output_dir = scene.mix_path.parent if scene.mix_path else Path(f"./{scene_id}")

    return _build_scene(
        scene_id=scene_id,
        scene_type=scene.scene_type,
        output_dir=output_dir,
        duration_seconds=int(scene.duration_seconds),
        music_config=music_config,
        ambience_config=ambience_config,
        sfx_config=sfx_config,
        spatial_config=spatial_config,
    )


# =============================================================================
# Main Execute Function
# =============================================================================


def execute(
    action: str,
    scene_id: str,
    scene_manifest: str | None = None,
    output_dir: str | None = None,
    scene_type: str = "gameplay",
    music_config: dict[str, Any] | None = None,
    ambience_config: dict[str, Any] | None = None,
    sfx_config: dict[str, Any] | None = None,
    voice_config: dict[str, Any] | None = None,
    spatial_config: dict[str, Any] | None = None,
    loudness_target: str = "game",
    duration_seconds: int = 60,
    export_format: str = "wav",
    include_stems: bool = True,
    seed: int = 42,
) -> dict[str, Any]:
    """
    Execute audio scene builder actions.

    Args:
        action: Action to perform
        scene_id: Unique identifier for the scene
        scene_manifest: Path to manifest file (for build_from_manifest)
        output_dir: Output directory for scene files
        scene_type: Type of scene (exploration, combat, cutscene, etc.)
        music_config: Music configuration
        ambience_config: Ambience configuration
        sfx_config: Sound effects configuration
        voice_config: Voice/dialogue configuration
        spatial_config: Spatial audio configuration
        loudness_target: Target loudness standard
        duration_seconds: Scene duration
        export_format: Export format (wav, flac, ogg, wwise, fmod)
        include_stems: Include stems in export
        seed: Random seed for reproducibility

    Returns:
        Result with scene data and file paths
    """
    if action == "build_scene":
        if output_dir is None:
            return {"success": False, "error": "output_dir required for build_scene"}
        return _build_scene(
            scene_id=scene_id,
            scene_type=scene_type,
            output_dir=output_dir,
            duration_seconds=duration_seconds,
            music_config=music_config,
            ambience_config=ambience_config,
            sfx_config=sfx_config,
            voice_config=voice_config,
            spatial_config=spatial_config,
            loudness_target=loudness_target,
            seed=seed,
        )

    elif action == "build_from_manifest":
        if scene_manifest is None:
            return {
                "success": False,
                "error": "scene_manifest required for build_from_manifest",
            }
        if output_dir is None:
            return {
                "success": False,
                "error": "output_dir required for build_from_manifest",
            }
        return _build_from_manifest(
            scene_id=scene_id,
            scene_manifest=scene_manifest,
            output_dir=output_dir,
            loudness_target=loudness_target,
        )

    elif action == "export_scene":
        if output_dir is None:
            return {"success": False, "error": "output_dir required for export_scene"}
        return _export_scene(
            scene_id=scene_id,
            output_dir=output_dir,
            export_format=export_format,
            include_stems=include_stems,
        )

    elif action == "preview_scene":
        # Preview requires audio engine - not implemented yet
        return {
            "success": False,
            "error": "preview_scene not yet implemented - requires audio playback engine",
        }

    elif action == "analyze_scene":
        return _analyze_scene(scene_id)

    elif action == "update_scene":
        return _update_scene(
            scene_id=scene_id,
            music_config=music_config,
            ambience_config=ambience_config,
            sfx_config=sfx_config,
            spatial_config=spatial_config,
        )

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: build_scene, build_from_manifest, export_scene, preview_scene, analyze_scene, update_scene",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Audio scene builder")
    parser.add_argument(
        "action",
        choices=[
            "build_scene",
            "build_from_manifest",
            "export_scene",
            "preview_scene",
            "analyze_scene",
            "update_scene",
        ],
        help="Action to perform",
    )
    parser.add_argument("--scene-id", required=True, help="Scene ID")
    parser.add_argument("--scene-manifest", help="Path to manifest YAML")
    parser.add_argument("--output-dir", "-o", help="Output directory")
    parser.add_argument(
        "--scene-type",
        default="gameplay",
        choices=[
            "gameplay",
            "cutscene",
            "menu",
            "ambient",
            "combat",
            "dialogue",
            "exploration",
        ],
        help="Scene type",
    )
    parser.add_argument("--music-config", help="Music config as JSON")
    parser.add_argument("--ambience-config", help="Ambience config as JSON")
    parser.add_argument("--sfx-config", help="SFX config as JSON")
    parser.add_argument("--spatial-config", help="Spatial config as JSON")
    parser.add_argument(
        "--loudness-target",
        default="game",
        choices=["streaming", "broadcast", "cinema", "game"],
        help="Loudness target",
    )
    parser.add_argument("--duration", type=int, default=60, help="Duration in seconds")
    parser.add_argument(
        "--format",
        default="wav",
        choices=["wav", "flac", "ogg", "wwise", "fmod"],
        help="Export format",
    )
    parser.add_argument("--no-stems", action="store_true", help="Exclude stems from export")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")

    args = parser.parse_args()

    # Parse JSON configs
    music_config = json.loads(args.music_config) if args.music_config else None
    ambience_config = json.loads(args.ambience_config) if args.ambience_config else None
    sfx_config = json.loads(args.sfx_config) if args.sfx_config else None
    spatial_config = json.loads(args.spatial_config) if args.spatial_config else None

    result = execute(
        action=args.action,
        scene_id=args.scene_id,
        scene_manifest=args.scene_manifest,
        output_dir=args.output_dir,
        scene_type=args.scene_type,
        music_config=music_config,
        ambience_config=ambience_config,
        sfx_config=sfx_config,
        spatial_config=spatial_config,
        loudness_target=args.loudness_target,
        duration_seconds=args.duration,
        export_format=args.format,
        include_stems=not args.no_stems,
        seed=args.seed,
    )

    print(json.dumps(result, indent=2, default=str))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
