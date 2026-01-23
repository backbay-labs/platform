"""
Render API - Triggers Run Film video rendering.

Uses Remotion CLI or Lambda for video generation from swarm data.
"""

from __future__ import annotations

import asyncio
import json
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

# Allowed values for format and resolution parameters
ALLOWED_FORMATS = {"mp4", "webm"}
ALLOWED_RESOLUTIONS = {"1080p", "720p", "480p", "square"}


def _sanitize_filename(name: str) -> str:
    """Sanitize a string for use in filenames, preventing path traversal."""
    # Remove any path separators and dangerous characters
    return re.sub(r'[^a-zA-Z0-9_-]', '', name)

from cyntra.infra.api.server import get_config

logger = structlog.get_logger()

router = APIRouter()


class RenderStatus(str, Enum):
    """Render job status."""

    PENDING = "pending"
    BUNDLING = "bundling"
    RENDERING = "rendering"
    ENCODING = "encoding"
    COMPLETE = "complete"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class RenderJob:
    """Represents a render job."""

    id: str
    run_id: str
    status: RenderStatus = RenderStatus.PENDING
    progress: float = 0.0
    current_frame: int = 0
    total_frames: int = 0
    output_path: str | None = None
    file_size: int | None = None
    error: str | None = None
    created_at: datetime = field(default_factory=datetime.utcnow)
    completed_at: datetime | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "runId": self.run_id,
            "status": self.status.value,
            "progress": self.progress,
            "currentFrame": self.current_frame,
            "totalFrames": self.total_frames,
            "outputPath": self.output_path,
            "fileSize": self.file_size,
            "error": self.error,
            "createdAt": self.created_at.isoformat(),
            "completedAt": self.completed_at.isoformat() if self.completed_at else None,
        }


class RenderManager:
    """Manages render jobs."""

    _instance: RenderManager | None = None

    def __init__(self, project_root: Path, remotion_path: Path | None = None):
        self.project_root = project_root
        self.remotion_path = remotion_path or project_root / "apps" / "remotion"
        self.renders_dir = project_root / ".cyntra" / "renders"
        self.renders_dir.mkdir(parents=True, exist_ok=True)

        self._jobs: dict[str, RenderJob] = {}
        self._processes: dict[str, asyncio.subprocess.Process] = {}

    @classmethod
    def get_instance(cls) -> RenderManager:
        """Get or create the singleton RenderManager instance."""
        if cls._instance is None:
            config = get_config()
            project_root = config.repo_root
            cls._instance = cls(project_root)
        return cls._instance

    async def start_render(
        self,
        run_id: str,
        swarm_state: dict[str, Any],
        format: str = "mp4",
        resolution: str = "1080p",
        speed_multiplier: float = 10.0,
    ) -> RenderJob:
        """Start a new render job."""
        # Validate format and resolution parameters
        if format not in ALLOWED_FORMATS:
            raise ValueError(f"Invalid format '{format}'. Allowed: {ALLOWED_FORMATS}")
        if resolution not in ALLOWED_RESOLUTIONS:
            raise ValueError(f"Invalid resolution '{resolution}'. Allowed: {ALLOWED_RESOLUTIONS}")

        # Sanitize run_id to prevent path traversal attacks
        safe_run_id = _sanitize_filename(run_id)
        if not safe_run_id:
            raise ValueError("Invalid run_id: must contain at least one alphanumeric character")

        job_id = f"render-{uuid.uuid4().hex[:8]}"

        # Determine output path (using sanitized run_id)
        timestamp = datetime.utcnow().strftime("%Y%m%d-%H%M%S")
        ext = "mp4" if format == "mp4" else "webm"
        output_path = self.renders_dir / f"{safe_run_id}-{timestamp}.{ext}"

        # Create job
        job = RenderJob(
            id=job_id,
            run_id=run_id,
            output_path=str(output_path),
        )
        self._jobs[job_id] = job

        # Write input data to temp file
        input_file = self.renders_dir / f"{job_id}-input.json"
        input_data = {
            "swarmState": swarm_state,
            "runMeta": {
                "runId": run_id,
                "projectName": self.project_root.name,
                "startTime": datetime.utcnow().isoformat(),
                "endTime": datetime.utcnow().isoformat(),
                "totalEpisodes": len(swarm_state.get("episodes", [])),
                "successCount": sum(
                    1
                    for e in swarm_state.get("episodes", [])
                    if e.get("status") == "success"
                ),
                "failureCount": sum(
                    1
                    for e in swarm_state.get("episodes", [])
                    if e.get("status") == "failed"
                ),
            },
            "settings": {
                "showIntro": True,
                "showOutro": True,
                "highlightOutliers": True,
                "speedMultiplier": speed_multiplier,
            },
        }
        input_file.write_text(json.dumps(input_data, indent=2))

        # Determine composition ID based on resolution
        composition_id = "RunFilmSquare" if resolution == "square" else "RunFilm"

        # Determine codec
        codec = "h264" if format == "mp4" else "vp9"

        # Start render process
        asyncio.create_task(self._run_render(job, input_file, composition_id, codec))

        logger.info("Render job started", job_id=job_id, run_id=run_id)
        return job

    async def _run_render(
        self,
        job: RenderJob,
        input_file: Path,
        composition_id: str,
        codec: str,
    ) -> None:
        """Run the render process."""
        try:
            job.status = RenderStatus.BUNDLING
            job.progress = 0.0

            # Build command
            cmd = [
                "npx",
                "tsx",
                str(self.remotion_path / "render.ts"),
                str(input_file),
                job.output_path or "",
                composition_id,
                codec,
            ]

            logger.info("Starting Remotion render", cmd=" ".join(cmd))

            # Start process
            process = await asyncio.create_subprocess_exec(
                *cmd,
                cwd=str(self.remotion_path),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            self._processes[job.id] = process

            # Monitor output for progress
            job.status = RenderStatus.RENDERING

            async def read_output() -> None:
                while True:
                    if process.stdout is None:
                        break
                    line = await process.stdout.readline()
                    if not line:
                        break
                    text = line.decode().strip()

                    # Parse progress from output
                    if "Progress:" in text:
                        try:
                            pct = int(text.split("Progress:")[1].strip().rstrip("%"))
                            job.progress = pct / 100.0
                        except (ValueError, IndexError):
                            pass
                    elif "Bundling" in text:
                        job.status = RenderStatus.BUNDLING
                    elif "Rendering" in text:
                        job.status = RenderStatus.RENDERING
                    elif "Encoding" in text:
                        job.status = RenderStatus.ENCODING
                    elif "frame" in text.lower():
                        # Try to parse frame progress
                        try:
                            parts = text.lower().split("frame")
                            if len(parts) > 1:
                                frame_info = parts[1].strip()
                                if "/" in frame_info:
                                    current, total = frame_info.split("/")[:2]
                                    job.current_frame = int(
                                        current.strip().split()[0]
                                    )
                                    job.total_frames = int(total.strip().split()[0])
                        except (ValueError, IndexError):
                            pass

                    logger.debug("Render output", line=text)

            await read_output()

            # Wait for completion with timeout
            try:
                return_code = await asyncio.wait_for(process.wait(), timeout=600.0)  # 10 min max
            except asyncio.TimeoutError:
                process.terminate()
                job.status = RenderStatus.FAILED
                job.error = "Render timed out after 10 minutes"
                logger.error("Render timeout", job_id=job.id)
                return

            if return_code == 0:
                job.status = RenderStatus.COMPLETE
                job.progress = 1.0
                job.completed_at = datetime.utcnow()

                # Get file size
                if job.output_path:
                    output_file = Path(job.output_path)
                    if output_file.exists():
                        job.file_size = output_file.stat().st_size

                logger.info("Render complete", job_id=job.id, output=job.output_path)
            else:
                stderr = ""
                if process.stderr:
                    stderr = (await process.stderr.read()).decode()
                job.status = RenderStatus.FAILED
                job.error = f"Render failed with code {return_code}: {stderr}"
                logger.error("Render failed", job_id=job.id, error=job.error)

        except asyncio.CancelledError:
            job.status = RenderStatus.CANCELLED
            logger.info("Render cancelled", job_id=job.id)
        except Exception as e:
            job.status = RenderStatus.FAILED
            job.error = str(e)
            logger.error("Render error", job_id=job.id, error=str(e))
        finally:
            # Cleanup
            self._processes.pop(job.id, None)
            input_file.unlink(missing_ok=True)

    async def cancel_render(self, job_id: str) -> bool:
        """Cancel a render job."""
        process = self._processes.get(job_id)
        if process:
            process.terminate()
            job = self._jobs.get(job_id)
            if job:
                job.status = RenderStatus.CANCELLED
            return True
        return False

    def get_job(self, job_id: str) -> RenderJob | None:
        """Get a render job by ID."""
        return self._jobs.get(job_id)

    def get_jobs(self, run_id: str | None = None) -> list[RenderJob]:
        """Get all render jobs, optionally filtered by run_id."""
        jobs = list(self._jobs.values())
        if run_id:
            jobs = [j for j in jobs if j.run_id == run_id]
        return sorted(jobs, key=lambda j: j.created_at, reverse=True)

    def list_renders(self, limit: int = 50) -> list[dict[str, Any]]:
        """List all rendered files in the renders directory."""
        renders = []
        if not self.renders_dir.exists():
            return renders

        files = sorted(
            self.renders_dir.glob("*.mp4"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        files.extend(
            sorted(
                self.renders_dir.glob("*.webm"),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )
        )

        for f in files[:limit]:
            stat = f.stat()
            renders.append(
                {
                    "filename": f.name,
                    "path": str(f),
                    "size": stat.st_size,
                    "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                }
            )

        return renders


# Pydantic models for API requests/responses


class RenderRequest(BaseModel):
    """Request to start a render job."""

    run_id: str
    swarm_state: dict[str, Any]
    format: str = "mp4"
    resolution: str = "1080p"
    speed_multiplier: float = 10.0


class RenderResponse(BaseModel):
    """Response containing render job info."""

    model_config = {"populate_by_name": True}

    id: str
    run_id: str = Field(serialization_alias="runId")
    status: str
    progress: float
    current_frame: int = Field(serialization_alias="currentFrame")
    total_frames: int = Field(serialization_alias="totalFrames")
    output_path: str | None = Field(serialization_alias="outputPath")
    file_size: int | None = Field(serialization_alias="fileSize")
    error: str | None
    created_at: str = Field(serialization_alias="createdAt")
    completed_at: str | None = Field(serialization_alias="completedAt")


class RenderListResponse(BaseModel):
    """Response containing list of render jobs."""

    jobs: list[RenderResponse]


class RenderFilesResponse(BaseModel):
    """Response containing list of rendered files."""

    renders: list[dict[str, Any]]


# FastAPI routes


@router.post("/start", response_model=RenderResponse)
async def start_render(request: RenderRequest) -> dict[str, Any]:
    """
    Start a new render job.

    Takes swarm state data and triggers Remotion video generation.
    Returns the job info which can be polled for progress.
    """
    manager = RenderManager.get_instance()
    job = await manager.start_render(
        run_id=request.run_id,
        swarm_state=request.swarm_state,
        format=request.format,
        resolution=request.resolution,
        speed_multiplier=request.speed_multiplier,
    )
    return job.to_dict()


@router.get("/jobs", response_model=RenderListResponse)
async def list_jobs(run_id: str | None = None) -> dict[str, Any]:
    """
    List all render jobs.

    Optionally filter by run_id to see jobs for a specific run.
    """
    manager = RenderManager.get_instance()
    jobs = manager.get_jobs(run_id)
    return {"jobs": [j.to_dict() for j in jobs]}


@router.get("/jobs/{job_id}", response_model=RenderResponse)
async def get_job(job_id: str) -> dict[str, Any]:
    """
    Get the status of a specific render job.

    Use this to poll for progress updates.
    """
    manager = RenderManager.get_instance()
    job = manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job.to_dict()


@router.post("/jobs/{job_id}/cancel")
async def cancel_job(job_id: str) -> dict[str, str]:
    """
    Cancel a running render job.

    Returns success if the job was cancelled, error if not found or already completed.
    """
    manager = RenderManager.get_instance()
    success = await manager.cancel_render(job_id)
    if not success:
        raise HTTPException(
            status_code=404, detail="Job not found or already completed"
        )
    return {"status": "cancelled"}


@router.get("/files", response_model=RenderFilesResponse)
async def list_render_files(limit: int = 50) -> dict[str, Any]:
    """
    List all rendered video files.

    Returns metadata about completed renders stored in the renders directory.
    """
    manager = RenderManager.get_instance()
    renders = manager.list_renders(limit)
    return {"renders": renders}
