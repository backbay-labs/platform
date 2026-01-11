# Quaternion Convention

All pose quaternions in Cyntra use **W-last** (XYZW) format for the 7-element pose array:

```
[x, y, z, qx, qy, qz, qw]
 ↑─────↑  ↑──────────────↑
 position    quaternion
```

## Format Details

| Index | Field | Description |
|-------|-------|-------------|
| 0 | x | Position X (meters) |
| 1 | y | Position Y (meters) |
| 2 | z | Position Z (meters) |
| 3 | qx | Quaternion X component |
| 4 | qy | Quaternion Y component |
| 5 | qz | Quaternion Z component |
| 6 | qw | Quaternion W component (scalar) |

## Sources

This convention is used consistently across:

- **FabPlaytest.gd** (`_write_pose`): Writes `[x, y, z, qx, qy, qz, qw]`
- **poses.jsonl**: `camera_pose` field is a 7-element array
- **GameWorld**: Expects W-last for pose inputs
- **TemporalZipTransitionDataset**: Returns poses in this format

## Godot to Cyntra Conversion

Godot's `Quaternion` uses WXYZ order internally. When exporting:

```gdscript
# In GDScript (FabPlaytest.gd)
var basis = camera.global_transform.basis
var q = basis.get_rotation_quaternion()
var pose = [
    camera.global_position.x,
    camera.global_position.y,
    camera.global_position.z,
    q.x,  # NOT q.w first!
    q.y,
    q.z,
    q.w   # W is last
]
```

## Python Usage

```python
import numpy as np
from scipy.spatial.transform import Rotation

# Parse pose array
pose = np.array([1.0, 2.0, 3.0, 0.0, 0.0, 0.707, 0.707])
position = pose[:3]           # [x, y, z]
quaternion_xyzw = pose[3:7]   # [qx, qy, qz, qw]

# Convert to rotation matrix using scipy (expects XYZW)
rotation = Rotation.from_quat(quaternion_xyzw)
matrix = rotation.as_matrix()

# Create 4x4 transform
transform = np.eye(4)
transform[:3, :3] = matrix
transform[:3, 3] = position
```

## Common Mistakes

1. **Wrong quaternion order**: Using WXYZ instead of XYZW
   ```python
   # WRONG - W first
   quat = [qw, qx, qy, qz]

   # CORRECT - W last
   quat = [qx, qy, qz, qw]
   ```

2. **Mixing conventions**: Some libraries (e.g., PyBullet) use WXYZ
   ```python
   # Convert from WXYZ to XYZW
   def wxyz_to_xyzw(q_wxyz):
       return [q_wxyz[1], q_wxyz[2], q_wxyz[3], q_wxyz[0]]
   ```

3. **Forgetting normalization**: Quaternions must be unit length
   ```python
   quat = quaternion_xyzw / np.linalg.norm(quaternion_xyzw)
   ```

## Validation

To verify quaternion format in your data:

```python
def validate_pose(pose: np.ndarray) -> bool:
    """Validate pose array format."""
    if pose.shape != (7,):
        return False

    # Check quaternion is normalized
    quat = pose[3:7]
    norm = np.linalg.norm(quat)
    if not np.isclose(norm, 1.0, atol=1e-3):
        return False

    # Check for NaN/Inf
    if not np.isfinite(pose).all():
        return False

    return True
```

## Related Documentation

- [Temporal Dataset Manifest Schema](../../schemas/fab/temporal-dataset-manifest.schema.json)
- [PointWorld Trajectory Frame Schema](../../schemas/playtest/pointworld-trajectory-frame.schema.json)
