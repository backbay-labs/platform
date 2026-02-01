# Fab Schemas

JSON schemas for the Cyntra fab pipeline artifacts.

## Schema Inventory

| Schema | Description |
|--------|-------------|
| `temporal-dataset-manifest.schema.json` | Manifest for packaged temporal datasets |
| `temporal-render-manifest.schema.json` | Manifest for temporal render outputs |
| `asset-proof.schema.json` | Asset evaluation proof bundle |
| `critic-report.schema.json` | Individual critic evaluation report |
| `gate-verdict.schema.json` | Quality gate pass/fail verdict |
| `run-manifest.schema.json` | Fab pipeline run manifest |

## Temporal Dataset Alignment

The `alignment` field in temporal dataset manifests specifies how to join frames with actions and states.

### Alignment Schema

```json
{
  "alignment": {
    "type": "frame_index",
    "frame_field": "frame",
    "action_field": "timestep",
    "state_field": "timestep"
  }
}
```

### Field Definitions

| Field | Description |
|-------|-------------|
| `type` | Alignment method. Currently only `"frame_index"` is supported. |
| `frame_field` | Field name in `poses.jsonl` containing the frame index |
| `action_field` | Field name in `actions.jsonl` containing the timestep |
| `state_field` | Field name in `states.jsonl` containing the timestep |

### Usage Example

Given these files in a temporal dataset:

**poses.jsonl:**
```jsonl
{"frame": 0, "scene_frame": 1, "timestamp_ms": 0, "camera_pose": [...]}
{"frame": 1, "scene_frame": 2, "timestamp_ms": 100, "camera_pose": [...]}
{"frame": 2, "scene_frame": 3, "timestamp_ms": 200, "camera_pose": [...]}
```

**actions.jsonl:**
```jsonl
{"timestep": 0, "move_x": 0.5, "move_y": 0.0, "jump": false}
{"timestep": 1, "move_x": 0.3, "move_y": 0.2, "jump": false}
{"timestep": 2, "move_x": 0.0, "move_y": 0.8, "jump": true}
```

**states.jsonl:**
```jsonl
{"timestep": 0, "position": [0, 1, 0], "velocity": [0, 0, 0]}
{"timestep": 1, "position": [0.5, 1, 0], "velocity": [5, 0, 0]}
{"timestep": 2, "position": [0.8, 1, 0.2], "velocity": [3, 0, 2]}
```

To load a transition at timestep `t`:

```python
# 1. Read pose at index t from poses.jsonl
pose_t = poses[t]  # e.g., {"frame": 1, "scene_frame": 2, ...}

# 2. Extract the frame index
frame_idx = pose_t["frame"]  # e.g., 1

# 3. Find matching action by timestep
action_t = next(a for a in actions if a["timestep"] == frame_idx)

# 4. Find matching state by timestep
state_t = next(s for s in states if s["timestep"] == frame_idx)

# 5. Load RGB frame using scene_frame
scene_frame = pose_t["scene_frame"]  # e.g., 2
rgb = load_frame(f"frames/frame_{scene_frame:06d}.png")
```

### Handling Missing Data

When alignment data is missing:

1. **Missing action**: Skip the transition or use a zero action
2. **Missing state**: Skip the transition or use pose-derived state
3. **Misaligned counts**: Log warning, skip affected transitions

```python
def get_aligned_transition(episode, timestep):
    pose_t = episode.poses[timestep]
    frame_idx = pose_t["frame"]

    # Get action, may be None if missing
    action_t = episode.actions_by_timestep.get(frame_idx)
    if action_t is None:
        return None  # Skip this transition

    # Get state, may be None if missing
    state_t = episode.states_by_timestep.get(frame_idx)

    return {
        "pose": pose_t,
        "action": action_t,
        "state": state_t,
    }
```

### Validation

To validate alignment in a dataset:

```python
def validate_alignment(episode):
    """Check that poses, actions, and states are properly aligned."""
    errors = []

    pose_frames = {p["frame"] for p in episode.poses}
    action_timesteps = set(episode.actions_by_timestep.keys())
    state_timesteps = set(episode.states_by_timestep.keys())

    # Check for missing actions
    missing_actions = pose_frames - action_timesteps
    if missing_actions:
        errors.append(f"Missing actions for frames: {sorted(missing_actions)[:5]}...")

    # Check for missing states
    missing_states = pose_frames - state_timesteps
    if missing_states:
        errors.append(f"Missing states for frames: {sorted(missing_states)[:5]}...")

    # Check for orphan actions (no matching pose)
    orphan_actions = action_timesteps - pose_frames
    if orphan_actions:
        errors.append(f"Orphan actions at timesteps: {sorted(orphan_actions)[:5]}...")

    return errors
```

## Pose Format

All poses use **W-last (XYZW)** quaternion format. See [quaternion-convention.md](../../docs/data-formats/quaternion-convention.md) for details.

```
camera_pose: [x, y, z, qx, qy, qz, qw]
              ↑─────↑  ↑──────────────↑
              position    quaternion (W last)
```
