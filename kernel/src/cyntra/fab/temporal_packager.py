"""
Temporal Dataset Packager.

Bundles render/temporal outputs into a single zip plus JSON manifest.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import zipfile
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Iterable

try:
    from jsonschema import Draft7Validator
except ImportError:  # pragma: no cover - optional dependency
    Draft7Validator = None

_SCHEMA_PATH = (
    Path(__file__).resolve().parents[3]
    / "schemas"
    / "fab"
    / "temporal-dataset-manifest.schema.json"
)


@dataclass
class TemporalPackageResult:
    zip_path: Path
    manifest_path: Path
    file_count: int
    total_bytes: int
    zip_sha256: str
    files_count: int = 0


def load_temporal_dataset_schema() -> dict[str, Any] | None:
    if not _SCHEMA_PATH.exists():
        return None
    try:
        return json.loads(_SCHEMA_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def validate_temporal_dataset_manifest(
    manifest_path: Path, *, strict: bool = False
) -> dict[str, Any]:
    manifest_path = Path(manifest_path)
    if not manifest_path.exists():
        return {
            "valid": False,
            "errors": [f"Manifest not found: {manifest_path}"],
            "warnings": [],
            "schema_version": None,
        }

    schema = load_temporal_dataset_schema()
    if schema is None:
        return {
            "valid": False,
            "errors": [f"Schema not found: {_SCHEMA_PATH}"],
            "warnings": [],
            "schema_version": None,
        }

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return {
            "valid": False,
            "errors": [f"Invalid JSON: {exc}"],
            "warnings": [],
            "schema_version": None,
        }

    errors: list[str] = []
    warnings: list[str] = []

    if Draft7Validator is not None:
        validator = Draft7Validator(schema)
        for error in validator.iter_errors(manifest):
            errors.append(f"{'.'.join(str(p) for p in error.path)}: {error.message}")
    else:
        required_keys = schema.get("required", [])
        for key in required_keys:
            if key not in manifest:
                errors.append(f"Missing required field: {key}")

    schema_version = manifest.get("schema_version")
    expected_version = schema.get("properties", {}).get("schema_version", {}).get("const")
    if expected_version and schema_version != expected_version:
        warnings.append(
            f"Schema version mismatch: got {schema_version}, expected {expected_version}"
        )

    valid = len(errors) == 0 and (not strict or len(warnings) == 0)
    return {
        "valid": valid,
        "errors": errors,
        "warnings": warnings,
        "schema_version": schema_version,
    }


def _sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def _collect_files(
    temporal_dir: Path,
    *,
    exclude_names: Iterable[str],
) -> list[Path]:
    exclude = set(exclude_names)
    files: list[Path] = []
    for path in temporal_dir.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(temporal_dir)
        if rel.as_posix() in exclude:
            continue
        files.append(path)
    files.sort(key=lambda p: p.relative_to(temporal_dir).as_posix())
    return files


def _count_lines(path: Path) -> int:
    count = 0
    with path.open("r", encoding="utf-8") as handle:
        for _ in handle:
            count += 1
    return count


def _count_frame_files(frames_dir: Path) -> int:
    if not frames_dir.exists():
        return 0
    count = 0
    for path in frames_dir.iterdir():
        if not path.is_file():
            continue
        name = path.name
        if name in {"frames.txt", ".DS_Store"} or name.startswith("."):
            continue
        count += 1
    return count


def package_temporal_dir(
    temporal_dir: Path,
    *,
    output_dir: Path | None = None,
    zip_name: str = "temporal_dataset.zip",
    manifest_name: str = "temporal_dataset_manifest.json",
    dataset_name: str | None = None,
    include_file_hashes: bool = False,
    include_video: bool = False,
    extra_metadata: dict[str, Any] | None = None,
) -> TemporalPackageResult:
    temporal_dir = temporal_dir.resolve()
    if output_dir is None:
        output_dir = temporal_dir
    else:
        output_dir = output_dir.resolve()

    output_dir.mkdir(parents=True, exist_ok=True)

    zip_path = output_dir / zip_name
    manifest_path = output_dir / manifest_name
    dataset_name = dataset_name or "temporal_dataset"

    exclude_names = {
        zip_name,
        manifest_name,
        "frames/frames.txt",
        ".DS_Store",
    }
    if not include_video:
        exclude_names.add("video.mp4")
    try:
        exclude_names.add(zip_path.relative_to(temporal_dir).as_posix())
    except ValueError:
        pass
    try:
        exclude_names.add(manifest_path.relative_to(temporal_dir).as_posix())
    except ValueError:
        pass

    files = _collect_files(temporal_dir, exclude_names=exclude_names)

    total_bytes = 0
    entries: list[dict[str, Any]] = []
    for path in files:
        size_bytes = path.stat().st_size
        total_bytes += size_bytes
        entry = {
            "path": path.relative_to(temporal_dir).as_posix(),
            "size_bytes": size_bytes,
        }
        if include_file_hashes:
            entry["sha256"] = _sha256_file(path)
        entries.append(entry)

    frames_dir = temporal_dir / "frames"
    depth_dir = temporal_dir / "depth"
    normal_dir = temporal_dir / "normal"
    metadata_dir = temporal_dir / "metadata"
    video_path = temporal_dir / "video.mp4"

    temporal_manifest_path = metadata_dir / "temporal_manifest.json"
    intrinsics_path = metadata_dir / "intrinsics.json"
    poses_path = metadata_dir / "poses.jsonl"
    actions_path = metadata_dir / "actions.jsonl"
    states_path = metadata_dir / "states.jsonl"

    temporal_manifest = None
    if temporal_manifest_path.exists():
        temporal_manifest = json.loads(temporal_manifest_path.read_text(encoding="utf-8"))

    intrinsics = None
    if intrinsics_path.exists():
        intrinsics = json.loads(intrinsics_path.read_text(encoding="utf-8"))

    poses_count = None
    if poses_path.exists():
        poses_count = _count_lines(poses_path)

    actions_count = None
    if actions_path.exists():
        actions_count = _count_lines(actions_path)

    states_count = None
    if states_path.exists():
        states_count = _count_lines(states_path)

    alignment = None
    if actions_path.exists() or states_path.exists():
        alignment = {
            "type": "frame_index",
            "frame_field": "frame",
            "action_field": "timestep",
            "state_field": "timestep",
        }

    frames_count = 0
    if isinstance(temporal_manifest, dict):
        rendered = temporal_manifest.get("frames_rendered")
        if isinstance(rendered, int):
            frames_count = rendered
        elif isinstance(rendered, (float, str)):
            try:
                frames_count = int(rendered)
            except (TypeError, ValueError):
                frames_count = 0
    if frames_count <= 0:
        frames_count = _count_frame_files(frames_dir)

    files_count = len(entries)
    zip_entries = files_count + 1

    manifest = {
        "schema_version": "cyntra.fab.temporal_dataset.v1",
        "created_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "dataset_name": dataset_name,
        "metadata": extra_metadata or {},
        "counts": {
            "frames": frames_count,
            "depth_frames": len(list(depth_dir.glob("*.exr"))) if depth_dir.exists() else 0,
            "normal_frames": len(list(normal_dir.glob("*.exr"))) if normal_dir.exists() else 0,
            "metadata_files": len(list(metadata_dir.glob("*"))) if metadata_dir.exists() else 0,
            "has_video": video_path.exists() and include_video,
            "poses_frames": poses_count,
            "action_steps": actions_count,
            "state_steps": states_count,
            "files": files_count,
            "zip_entries": zip_entries,
        },
        "temporal_metadata": {
            "temporal_manifest": temporal_manifest,
            "intrinsics": intrinsics,
            "poses_path": poses_path.relative_to(temporal_dir).as_posix() if poses_path.exists() else None,
            "actions_path": (
                actions_path.relative_to(temporal_dir).as_posix() if actions_path.exists() else None
            ),
            "states_path": (
                states_path.relative_to(temporal_dir).as_posix() if states_path.exists() else None
            ),
            "alignment": alignment,
        },
        "files": entries,
    }

    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    manifest_bytes = 0
    with contextlib.suppress(Exception):
        manifest_bytes = manifest_path.stat().st_size

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zipf:
        for path in files:
            rel = path.relative_to(temporal_dir)
            zipf.write(path, rel.as_posix())

        # Write the dataset manifest into the zip so training can ingest a single artifact.
        zipf.write(manifest_path, Path(manifest_name).as_posix())

    zip_sha256 = _sha256_file(zip_path)

    return TemporalPackageResult(
        zip_path=zip_path,
        manifest_path=manifest_path,
        file_count=zip_entries,
        total_bytes=total_bytes + manifest_bytes,
        zip_sha256=zip_sha256,
        files_count=files_count,
    )


# =============================================================================
# Cloud Upload Integration
# =============================================================================


@dataclass
class TemporalUploadResult:
    """Result of uploading a temporal dataset to cloud storage."""

    dataset_name: str
    zip_url: str | None
    manifest_url: str | None
    zip_sha256: str
    total_bytes: int
    success: bool
    error: str | None = None


async def upload_temporal_dataset(
    package_result: TemporalPackageResult,
    cloud_manager: Any,  # CloudManager
    project_id: str | None = None,
    dataset_version: str | None = None,
) -> TemporalUploadResult:
    """
    Upload a packaged temporal dataset to cloud storage.

    Args:
        package_result: Result from package_temporal_dir()
        cloud_manager: CloudManager instance
        project_id: Optional project ID for namespacing
        dataset_version: Optional version string (defaults to timestamp)

    Returns:
        TemporalUploadResult with URLs and status
    """
    from cyntra.infra.cloud.storage_client import StorageError

    # Generate version if not provided
    if dataset_version is None:
        dataset_version = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")

    # Build storage paths
    dataset_name = package_result.manifest_path.stem.replace("_manifest", "")
    prefix = f"temporal/{dataset_name}/{dataset_version}"
    if project_id:
        prefix = f"{project_id}/{prefix}"

    zip_path = f"{prefix}/{package_result.zip_path.name}"
    manifest_path = f"{prefix}/{package_result.manifest_path.name}"

    bucket = "models"  # Temporal datasets go in models bucket

    zip_url: str | None = None
    manifest_url: str | None = None
    error: str | None = None

    try:
        # Upload zip file
        if cloud_manager._storage:
            zip_url = await cloud_manager._storage.upload(
                bucket,
                zip_path,
                package_result.zip_path,
            )

            # Upload manifest separately for easy inspection
            manifest_url = await cloud_manager._storage.upload(
                bucket,
                manifest_path,
                package_result.manifest_path,
            )

    except StorageError as e:
        error = str(e)
    except Exception as e:
        error = f"Unexpected error: {e}"

    success = zip_url is not None and manifest_url is not None

    return TemporalUploadResult(
        dataset_name=dataset_name,
        zip_url=zip_url,
        manifest_url=manifest_url,
        zip_sha256=package_result.zip_sha256,
        total_bytes=package_result.total_bytes,
        success=success,
        error=error,
    )


async def package_and_upload_temporal_dir(
    temporal_dir: Path,
    cloud_manager: Any,  # CloudManager
    *,
    output_dir: Path | None = None,
    project_id: str | None = None,
    dataset_name: str | None = None,
    dataset_version: str | None = None,
    include_file_hashes: bool = True,
    include_video: bool = False,
    extra_metadata: dict[str, Any] | None = None,
    cleanup_local: bool = False,
) -> tuple[TemporalPackageResult, TemporalUploadResult]:
    """
    Package and upload a temporal directory in one step.

    Args:
        temporal_dir: Directory containing temporal render outputs
        cloud_manager: CloudManager instance
        output_dir: Where to write zip/manifest (default: temporal_dir)
        project_id: Optional project ID for cloud namespacing
        dataset_name: Name for the dataset
        dataset_version: Version string (default: timestamp)
        include_file_hashes: Include SHA256 hashes in manifest
        include_video: Include video.mp4 in package
        extra_metadata: Additional metadata to include
        cleanup_local: Delete local zip after upload

    Returns:
        Tuple of (TemporalPackageResult, TemporalUploadResult)
    """
    # Package the temporal directory
    package_result = package_temporal_dir(
        temporal_dir,
        output_dir=output_dir,
        dataset_name=dataset_name,
        include_file_hashes=include_file_hashes,
        include_video=include_video,
        extra_metadata=extra_metadata,
    )

    # Upload to cloud
    upload_result = await upload_temporal_dataset(
        package_result,
        cloud_manager,
        project_id=project_id,
        dataset_version=dataset_version,
    )

    # Cleanup local files if requested and upload succeeded
    if cleanup_local and upload_result.success:
        try:
            package_result.zip_path.unlink(missing_ok=True)
            # Keep manifest locally for reference
        except OSError:
            pass

    return package_result, upload_result


def list_cloud_temporal_datasets(
    cloud_manager: Any,  # CloudManager
    project_id: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """
    List temporal datasets in cloud storage.

    Note: This is a synchronous convenience wrapper.

    Args:
        cloud_manager: CloudManager instance
        project_id: Filter by project ID
        limit: Maximum results

    Returns:
        List of dataset info dicts
    """
    import asyncio

    async def _list():
        if not cloud_manager._storage:
            return []

        prefix = "temporal/"
        if project_id:
            prefix = f"{project_id}/temporal/"

        try:
            files = await cloud_manager._storage.list_files("models", prefix, limit=limit)

            # Group by dataset name/version
            datasets: dict[str, dict[str, Any]] = {}
            for file_info in files:
                path = file_info.get("name", "")
                parts = path.split("/")
                if len(parts) >= 3:
                    dataset_key = "/".join(parts[:3])  # project/temporal/name or temporal/name/version
                    if dataset_key not in datasets:
                        datasets[dataset_key] = {
                            "path": dataset_key,
                            "files": [],
                            "total_bytes": 0,
                        }
                    datasets[dataset_key]["files"].append(path)
                    datasets[dataset_key]["total_bytes"] += file_info.get("metadata", {}).get("size", 0)

            return list(datasets.values())
        except Exception:
            return []

    return asyncio.run(_list())
