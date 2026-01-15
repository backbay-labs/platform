"""
City operations log parsing.

Handles city_ops.jsonl parsing for lots, roads, and spawns.
"""

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator


@dataclass
class LotOp:
    """Lot/parcel operation."""
    lot_id: str
    polygon: list[tuple[float, float]]  # List of (x, y) vertices
    zoning: str  # residential_low, commercial, etc.
    height_m: float
    floors: int
    facade_style: str = "blockout"
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class RoadOp:
    """Road segment operation."""
    road_id: str
    points: list[tuple[float, float]]  # Centerline points
    width_m: float = 10.0
    road_type: str = "local"  # local, arterial, highway
    sidewalk: bool = True
    sidewalk_width_m: float = 2.0
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class SpawnOp:
    """Spawn point operation."""
    spawn_id: str
    pos: tuple[float, float, float]  # x, y, z
    spawn_type: str = "player"  # player, npc, vehicle, item
    rotation_deg: float = 0.0
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class CityOp:
    """Single city operation from ops log."""
    op_id: str
    ts: datetime
    op_type: str  # add_lot, add_road, add_spawn, remove, modify
    lot: LotOp | None = None
    road: RoadOp | None = None
    spawn: SpawnOp | None = None
    target_id: str | None = None  # For remove/modify operations
    _undone: bool = False

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CityOp":
        """Parse operation from dictionary."""
        ts_str = data.get("ts", "")
        if ts_str:
            ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
        else:
            ts = datetime.now()

        op_type = data.get("op_type", "")
        lot = None
        road = None
        spawn = None

        if op_type == "add_lot":
            polygon = [tuple(pt) for pt in data.get("polygon", [])]
            lot = LotOp(
                lot_id=data.get("lot_id", ""),
                polygon=polygon,
                zoning=data.get("zoning", "residential_low"),
                height_m=data.get("height_m", 10.0),
                floors=data.get("floors", 3),
                facade_style=data.get("facade_style", "blockout"),
                metadata=data.get("metadata", {}),
            )

        elif op_type == "add_road":
            points = [tuple(pt) for pt in data.get("points", [])]
            road = RoadOp(
                road_id=data.get("road_id", ""),
                points=points,
                width_m=data.get("width_m", 10.0),
                road_type=data.get("road_type", "local"),
                sidewalk=data.get("sidewalk", True),
                sidewalk_width_m=data.get("sidewalk_width_m", 2.0),
                metadata=data.get("metadata", {}),
            )

        elif op_type == "add_spawn":
            pos = tuple(data.get("pos", [0, 0, 0]))
            spawn = SpawnOp(
                spawn_id=data.get("spawn_id", ""),
                pos=pos,
                spawn_type=data.get("spawn_type", "player"),
                rotation_deg=data.get("rotation_deg", 0.0),
                metadata=data.get("metadata", {}),
            )

        return cls(
            op_id=data["op_id"],
            ts=ts,
            op_type=op_type,
            lot=lot,
            road=road,
            spawn=spawn,
            target_id=data.get("target_id"),
        )

    def to_dict(self) -> dict[str, Any]:
        """Convert operation to dictionary for serialization."""
        result: dict[str, Any] = {
            "op_id": self.op_id,
            "ts": self.ts.isoformat().replace("+00:00", "Z"),
            "op_type": self.op_type,
        }

        if self.lot:
            result["lot_id"] = self.lot.lot_id
            result["polygon"] = [list(pt) for pt in self.lot.polygon]
            result["zoning"] = self.lot.zoning
            result["height_m"] = self.lot.height_m
            result["floors"] = self.lot.floors
            result["facade_style"] = self.lot.facade_style

        if self.road:
            result["road_id"] = self.road.road_id
            result["points"] = [list(pt) for pt in self.road.points]
            result["width_m"] = self.road.width_m
            result["road_type"] = self.road.road_type
            result["sidewalk"] = self.road.sidewalk
            result["sidewalk_width_m"] = self.road.sidewalk_width_m

        if self.spawn:
            result["spawn_id"] = self.spawn.spawn_id
            result["pos"] = list(self.spawn.pos)
            result["spawn_type"] = self.spawn.spawn_type
            result["rotation_deg"] = self.spawn.rotation_deg

        if self.target_id:
            result["target_id"] = self.target_id

        return result


@dataclass
class CityOpsLog:
    """Collection of city operations."""
    ops: list[CityOp] = field(default_factory=list)
    path: Path | None = None

    @classmethod
    def load(cls, path: Path) -> "CityOpsLog":
        """Load operations from JSONL file."""
        ops = []
        if path.exists():
            with open(path) as f:
                for line in f:
                    line = line.strip()
                    if line:
                        data = json.loads(line)
                        ops.append(CityOp.from_dict(data))
        return cls(ops=ops, path=path)

    def save(self, path: Path | None = None) -> None:
        """Save operations to JSONL file."""
        path = path or self.path
        if not path:
            raise ValueError("No path specified")

        with open(path, "w") as f:
            for op in self.ops:
                f.write(json.dumps(op.to_dict()) + "\n")

    def get_lots(self) -> list[LotOp]:
        """Get all lot operations."""
        return [op.lot for op in self.ops if op.op_type == "add_lot" and op.lot]

    def get_roads(self) -> list[RoadOp]:
        """Get all road operations."""
        return [op.road for op in self.ops if op.op_type == "add_road" and op.road]

    def get_spawns(self) -> list[SpawnOp]:
        """Get all spawn operations."""
        return [op.spawn for op in self.ops if op.op_type == "add_spawn" and op.spawn]

    def __iter__(self) -> Iterator[CityOp]:
        return iter(self.ops)

    def __len__(self) -> int:
        return len(self.ops)
