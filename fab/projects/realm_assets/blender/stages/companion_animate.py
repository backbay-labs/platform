"""
Companion Animate Stage - Add idle animation to companion meshes.

Adds simple procedural idle animations:
- Floating bob motion
- Subtle rotation
- Breathing/pulsing scale

Animation is baked into NLA strips for export.
"""


def _coerce_context(context, *, run_dir, stage_dir, inputs, params, manifest):
    if context is not None:
        return context
    return {
        "run_dir": run_dir,
        "stage_dir": stage_dir,
        "inputs": inputs or {},
        "params": params or {},
        "manifest": manifest or {},
        "output_dir": stage_dir,
    }

import bpy
import math
from pathlib import Path


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Add idle animation to a companion mesh.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    inputs = context["inputs"]
    output_dir = context["output_dir"]

    form = params.get("companion.form", "sprite")
    personality = params.get("companion.personality", "curious")

    # Load companion from previous stage
    input_stage = None
    for stage_id, stage_dir in inputs.items():
        blend_files = list(Path(stage_dir).glob("*.blend"))
        if blend_files:
            input_stage = blend_files[0]
            break

    if input_stage:
        bpy.ops.wm.open_mainfile(filepath=str(input_stage))

    # Find the companion object
    companion = None
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and "companion" in obj.name.lower():
            companion = obj
            break

    if not companion:
        # Use first mesh object
        for obj in bpy.context.scene.objects:
            if obj.type == "MESH":
                companion = obj
                break

    if not companion:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No companion mesh found to animate"],
        }

    # Set up animation parameters based on personality
    anim_params = get_animation_params(form, personality)

    # Create animation
    create_idle_animation(companion, anim_params)

    # Save blend file
    output_path = output_dir / "companion_animated.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_path))

    return {
        "success": True,
        "outputs": [str(output_path)],
        "metadata": {
            "form": form,
            "personality": personality,
            "animation_frames": anim_params["frames"],
            "animation_fps": 30,
        },
    }


def get_animation_params(form: str, personality: str) -> dict:
    """Get animation parameters based on form and personality."""
    # Base params
    params = {
        "frames": 60,  # 2 second loop at 30fps
        "bob_height": 0.1,
        "bob_speed": 1.0,
        "rotation_speed": 0.5,
        "rotation_amount": 0.1,
        "pulse_amount": 0.05,
        "pulse_speed": 1.0,
    }

    # Form adjustments
    if form == "sprite":
        params["bob_height"] = 0.15
        params["pulse_amount"] = 0.08
    elif form == "creature":
        params["bob_height"] = 0.05
        params["bob_speed"] = 0.8
    elif form == "construct":
        params["bob_height"] = 0.03
        params["rotation_amount"] = 0.05
    elif form == "elemental":
        params["rotation_speed"] = 1.0
        params["pulse_amount"] = 0.1

    # Personality adjustments
    if personality == "playful":
        params["bob_speed"] *= 1.5
        params["bob_height"] *= 1.3
    elif personality == "serene":
        params["bob_speed"] *= 0.6
        params["rotation_speed"] *= 0.5
    elif personality == "curious":
        params["rotation_amount"] *= 1.5
    elif personality == "guardian":
        params["bob_height"] *= 0.5
        params["pulse_amount"] *= 0.5
    elif personality == "diligent":
        params["bob_speed"] *= 0.8

    return params


def create_idle_animation(obj: bpy.types.Object, params: dict):
    """Create idle animation for a companion object."""
    frames = params["frames"]

    # Set up animation data
    if not obj.animation_data:
        obj.animation_data_create()

    action = bpy.data.actions.new(name=f"{obj.name}_idle")
    obj.animation_data.action = action

    # Set frame range
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = frames

    # Store initial transform
    initial_loc = obj.location.copy()
    initial_rot = obj.rotation_euler.copy()
    initial_scale = obj.scale.copy()

    # Create keyframes for bob motion (location Z)
    for frame in range(1, frames + 1):
        t = (frame - 1) / frames
        # Smooth sinusoidal bob
        bob_offset = math.sin(t * 2 * math.pi * params["bob_speed"]) * params["bob_height"]

        obj.location.z = initial_loc.z + bob_offset
        obj.keyframe_insert(data_path="location", index=2, frame=frame)

    # Create keyframes for rotation
    for frame in range(1, frames + 1):
        t = (frame - 1) / frames
        # Gentle rotation oscillation
        rot_offset = math.sin(t * 2 * math.pi * params["rotation_speed"]) * params["rotation_amount"]

        obj.rotation_euler.z = initial_rot.z + rot_offset
        obj.keyframe_insert(data_path="rotation_euler", index=2, frame=frame)

    # Create keyframes for scale pulse
    for frame in range(1, frames + 1):
        t = (frame - 1) / frames
        # Breathing scale
        pulse = 1.0 + math.sin(t * 2 * math.pi * params["pulse_speed"]) * params["pulse_amount"]

        obj.scale = (
            initial_scale.x * pulse,
            initial_scale.y * pulse,
            initial_scale.z * pulse,
        )
        obj.keyframe_insert(data_path="scale", frame=frame)

    # Set interpolation to smooth
    for fcurve in action.fcurves:
        for keyframe in fcurve.keyframe_points:
            keyframe.interpolation = "SINE"
            keyframe.easing = "EASE_IN_OUT"

    # Make animation cyclic
    for fcurve in action.fcurves:
        mod = fcurve.modifiers.new(type="CYCLES")
        mod.mode_before = "REPEAT"
        mod.mode_after = "REPEAT"

    # Push to NLA for export
    track = obj.animation_data.nla_tracks.new()
    track.name = "IdleAnimation"
    strip = track.strips.new(action.name, 1, action)
    strip.name = "Idle"

    # Clear the active action (it's now in NLA)
    obj.animation_data.action = None

    # Reset to initial pose
    obj.location = initial_loc
    obj.rotation_euler = initial_rot
    obj.scale = initial_scale
