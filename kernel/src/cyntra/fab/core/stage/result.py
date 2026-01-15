"""Stage execution results."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Mapping

from cyntra.fab.core.artifact import ArtifactRef


@dataclass(frozen=True)
class StageError:
    """Structured stage error."""

    message: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class StageResult:
    """Result of stage execution."""

    success: bool
    artifacts: list[ArtifactRef] = field(default_factory=list)
    outputs: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)

    @classmethod
    def success_result(
        cls,
        *,
        artifacts: list[ArtifactRef] | None = None,
        outputs: list[str] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> "StageResult":
        return cls(
            success=True,
            artifacts=artifacts or [],
            outputs=outputs or [],
            metadata=metadata or {},
            errors=[],
        )

    @classmethod
    def failure_result(
        cls,
        message: str,
        *,
        errors: list[str] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> "StageResult":
        return cls(
            success=False,
            artifacts=[],
            outputs=[],
            metadata=metadata or {},
            errors=errors or [message],
        )

    @classmethod
    def from_legacy(cls, legacy: Mapping[str, Any], stage_id: str) -> "StageResult":
        outputs = legacy.get("outputs") or []
        artifacts = _artifact_refs_from_outputs(outputs, stage_id)
        return cls(
            success=bool(legacy.get("success")),
            artifacts=artifacts,
            outputs=[str(o) for o in outputs],
            metadata=dict(legacy.get("metadata") or {}),
            errors=list(legacy.get("errors") or []),
        )


def _artifact_refs_from_outputs(outputs: list[Any], stage_id: str) -> list[ArtifactRef]:
    artifacts: list[ArtifactRef] = []
    created_at = datetime.now(UTC).isoformat()
    for item in outputs:
        path = None
        if isinstance(item, dict) and "path" in item:
            path = Path(item["path"])
        elif isinstance(item, (str, Path)):
            path = Path(item)
        if path is None:
            continue
        try:
            data = path.read_bytes()
        except Exception:
            data = b""
        sha256 = hashlib.sha256(data).hexdigest() if data else ""
        size_bytes = len(data) if data else None
        artifacts.append(
            ArtifactRef(
                path=path,
                sha256=sha256,
                stage_id=stage_id,
                created_at=created_at,
                size_bytes=size_bytes,
            )
        )
    return artifacts
