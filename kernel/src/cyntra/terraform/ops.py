"""
Operations log parsing and replay.

Handles terrain_ops.jsonl parsing and provides operation replay
for deterministic terrain compilation.
"""

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator


@dataclass
class SplinePoint:
    """Point along a spline operation."""
    pos: tuple[float, float]
    width_m: float | None = None
    height_m: float | None = None


@dataclass
class TerrainOp:
    """Single terrain operation from ops log."""
    op_id: str
    ts: datetime
    op_type: str  # stamp, spline, scatter, undo, clear, set_base
    brush_id: str | None = None
    brush_hash: str | None = None
    pos: tuple[float, float] | None = None
    rot_deg: float = 0.0
    scale: float = 1.0
    params: dict[str, Any] = field(default_factory=dict)
    seed: int | None = None
    checksum: str | None = None
    points: list[SplinePoint] = field(default_factory=list)
    target_op_id: str | None = None
    layer: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    _undone: bool = False

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TerrainOp":
        """Parse operation from dictionary."""
        # Parse timestamp
        ts_str = data.get("ts", "")
        if ts_str:
            ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
        else:
            ts = datetime.now()

        # Parse position
        pos = None
        if "pos" in data:
            pos = tuple(data["pos"])

        # Parse spline points
        points = []
        for pt in data.get("points", []):
            points.append(SplinePoint(
                pos=tuple(pt["pos"]),
                width_m=pt.get("width_m"),
                height_m=pt.get("height_m"),
            ))

        return cls(
            op_id=data["op_id"],
            ts=ts,
            op_type=data["op_type"],
            brush_id=data.get("brush_id"),
            brush_hash=data.get("brush_hash"),
            pos=pos,
            rot_deg=data.get("rot_deg", 0.0),
            scale=data.get("scale", 1.0),
            params=data.get("params", {}),
            seed=data.get("seed"),
            checksum=data.get("checksum"),
            points=points,
            target_op_id=data.get("target_op_id"),
            layer=data.get("layer"),
            metadata=data.get("metadata", {}),
        )

    def to_dict(self) -> dict[str, Any]:
        """Convert operation to dictionary for serialization."""
        result: dict[str, Any] = {
            "op_id": self.op_id,
            "ts": self.ts.isoformat().replace("+00:00", "Z"),
            "op_type": self.op_type,
        }

        if self.brush_id:
            result["brush_id"] = self.brush_id
        if self.brush_hash:
            result["brush_hash"] = self.brush_hash
        if self.pos:
            result["pos"] = list(self.pos)
        if self.rot_deg != 0.0:
            result["rot_deg"] = self.rot_deg
        if self.scale != 1.0:
            result["scale"] = self.scale
        if self.params:
            result["params"] = self.params
        if self.seed is not None:
            result["seed"] = self.seed
        if self.checksum:
            result["checksum"] = self.checksum
        if self.points:
            result["points"] = [
                {"pos": list(pt.pos), "width_m": pt.width_m, "height_m": pt.height_m}
                for pt in self.points
            ]
        if self.target_op_id:
            result["target_op_id"] = self.target_op_id
        if self.layer:
            result["layer"] = self.layer
        if self.metadata:
            result["metadata"] = self.metadata

        return result

    def get_param(self, key: str, default: Any = None) -> Any:
        """Get parameter with optional default from brush config."""
        return self.params.get(key, default)

    def get_brush_id_parts(self) -> tuple[str, str] | None:
        """Parse brush_id into (id, version) tuple."""
        if not self.brush_id:
            return None
        if "@" in self.brush_id:
            brush_id, version = self.brush_id.split("@", 1)
            return (brush_id, version)
        return (self.brush_id, "1.0.0")


@dataclass
class OpsLog:
    """Collection of terrain operations."""
    ops: list[TerrainOp] = field(default_factory=list)
    path: Path | None = None

    @classmethod
    def load(cls, path: Path) -> "OpsLog":
        """Load operations from JSONL file."""
        ops = []
        if path.exists():
            with open(path) as f:
                for line in f:
                    line = line.strip()
                    if line:
                        data = json.loads(line)
                        ops.append(TerrainOp.from_dict(data))
        return cls(ops=ops, path=path)

    def save(self, path: Path | None = None) -> None:
        """Save operations to JSONL file."""
        path = path or self.path
        if not path:
            raise ValueError("No path specified for saving ops log")

        with open(path, "w") as f:
            for op in self.ops:
                f.write(json.dumps(op.to_dict()) + "\n")

    def append(self, op: TerrainOp) -> None:
        """Append operation to log."""
        self.ops.append(op)

    def get_effective_ops(self) -> list[TerrainOp]:
        """
        Get operations with undos applied.

        Returns list of operations that have not been undone.
        """
        # Collect undo targets
        undone_ids: set[str] = set()
        for op in self.ops:
            if op.op_type == "undo" and op.target_op_id:
                undone_ids.add(op.target_op_id)

        # Filter out undone operations and undo operations themselves
        return [
            op for op in self.ops
            if op.op_id not in undone_ids and op.op_type != "undo"
        ]

    def get_ops_for_brush(self, brush_id: str) -> list[TerrainOp]:
        """Get all operations using a specific brush."""
        effective = self.get_effective_ops()
        return [op for op in effective if op.brush_id and op.brush_id.startswith(brush_id)]

    def get_last_checksum(self) -> str | None:
        """Get checksum from last operation with one."""
        for op in reversed(self.ops):
            if op.checksum:
                return op.checksum
        return None

    def __iter__(self) -> Iterator[TerrainOp]:
        """Iterate over effective operations."""
        return iter(self.get_effective_ops())

    def __len__(self) -> int:
        """Number of effective operations."""
        return len(self.get_effective_ops())


def parse_ops_log(path: Path) -> OpsLog:
    """
    Parse operations log from file.

    Args:
        path: Path to terrain_ops.jsonl

    Returns:
        Parsed OpsLog
    """
    return OpsLog.load(path)


def create_stamp_op(
    op_id: str,
    brush_id: str,
    brush_hash: str,
    pos: tuple[float, float],
    rot_deg: float = 0.0,
    scale: float = 1.0,
    params: dict[str, Any] | None = None,
    seed: int | None = None,
) -> TerrainOp:
    """Create a stamp operation."""
    return TerrainOp(
        op_id=op_id,
        ts=datetime.now(),
        op_type="stamp",
        brush_id=brush_id,
        brush_hash=brush_hash,
        pos=pos,
        rot_deg=rot_deg,
        scale=scale,
        params=params or {},
        seed=seed,
    )


def create_spline_op(
    op_id: str,
    brush_id: str,
    brush_hash: str,
    points: list[tuple[float, float, float | None]],
    params: dict[str, Any] | None = None,
) -> TerrainOp:
    """Create a spline operation."""
    spline_points = [
        SplinePoint(pos=(x, y), width_m=w)
        for x, y, w in points
    ]
    return TerrainOp(
        op_id=op_id,
        ts=datetime.now(),
        op_type="spline",
        brush_id=brush_id,
        brush_hash=brush_hash,
        points=spline_points,
        params=params or {},
    )


def create_undo_op(op_id: str, target_op_id: str) -> TerrainOp:
    """Create an undo operation."""
    return TerrainOp(
        op_id=op_id,
        ts=datetime.now(),
        op_type="undo",
        target_op_id=target_op_id,
    )


def create_clear_op(op_id: str) -> TerrainOp:
    """Create a clear operation."""
    return TerrainOp(
        op_id=op_id,
        ts=datetime.now(),
        op_type="clear",
    )
