"""
Background Upload Queue

Provides async queuing for cloud uploads with:
- Non-blocking queuing of files during builds
- Parallel upload workers
- Progress tracking and callbacks
- Retry with exponential backoff
- Graceful shutdown

Example:
    queue = UploadQueue(cloud_manager, max_workers=4)
    await queue.start()

    # Queue files during build (non-blocking)
    queue.enqueue(local_path, bucket, remote_path)

    # Wait for all uploads to complete
    results = await queue.drain()

    await queue.stop()
"""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Callable

from .manager import CloudManager
from .storage_client import StorageError

logger = logging.getLogger(__name__)


class UploadStatus(Enum):
    """Status of an upload job."""

    PENDING = "pending"
    UPLOADING = "uploading"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class UploadJob:
    """A single upload job in the queue."""

    id: str
    local_path: Path
    bucket: str
    remote_path: str
    status: UploadStatus = UploadStatus.PENDING
    progress: float = 0.0  # 0-100
    bytes_uploaded: int = 0
    total_bytes: int = 0
    attempts: int = 0
    max_attempts: int = 3
    result_url: str | None = None
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    started_at: float | None = None
    completed_at: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "local_path": str(self.local_path),
            "bucket": self.bucket,
            "remote_path": self.remote_path,
            "status": self.status.value,
            "progress": self.progress,
            "bytes_uploaded": self.bytes_uploaded,
            "total_bytes": self.total_bytes,
            "attempts": self.attempts,
            "result_url": self.result_url,
            "error": self.error,
        }


@dataclass
class QueueStats:
    """Queue statistics."""

    pending: int = 0
    uploading: int = 0
    completed: int = 0
    failed: int = 0
    total_bytes_uploaded: int = 0
    total_bytes_pending: int = 0


# Callback types
ProgressCallback = Callable[[UploadJob], None]
CompletionCallback = Callable[[UploadJob], None]


class UploadQueue:
    """
    Background upload queue with worker pool.

    Manages async uploads with progress tracking and retries.
    """

    def __init__(
        self,
        cloud: CloudManager,
        max_workers: int = 4,
        max_retries: int = 3,
        retry_delay: float = 1.0,
        retry_backoff: float = 2.0,
    ):
        """
        Initialize upload queue.

        Args:
            cloud: CloudManager instance for uploads
            max_workers: Maximum concurrent uploads
            max_retries: Maximum retry attempts per file
            retry_delay: Initial delay between retries (seconds)
            retry_backoff: Backoff multiplier for retries
        """
        self.cloud = cloud
        self.max_workers = max_workers
        self.max_retries = max_retries
        self.retry_delay = retry_delay
        self.retry_backoff = retry_backoff

        # Queue state
        self._queue: asyncio.Queue[UploadJob] = asyncio.Queue()
        self._jobs: dict[str, UploadJob] = {}
        self._workers: list[asyncio.Task] = []
        self._running = False
        self._job_counter = 0

        # Callbacks
        self._on_progress: ProgressCallback | None = None
        self._on_complete: CompletionCallback | None = None

        # Synchronization
        self._lock = asyncio.Lock()

    def set_progress_callback(self, callback: ProgressCallback) -> None:
        """Set callback for progress updates."""
        self._on_progress = callback

    def set_completion_callback(self, callback: CompletionCallback) -> None:
        """Set callback for job completion."""
        self._on_complete = callback

    async def start(self) -> None:
        """Start worker tasks."""
        if self._running:
            return

        self._running = True

        # Start workers
        for i in range(self.max_workers):
            worker = asyncio.create_task(
                self._worker(i),
                name=f"upload-worker-{i}",
            )
            self._workers.append(worker)

        logger.info(f"Started upload queue with {self.max_workers} workers")

    async def stop(self, cancel_pending: bool = False) -> None:
        """
        Stop worker tasks.

        Args:
            cancel_pending: If True, cancel pending uploads
        """
        self._running = False

        if cancel_pending:
            # Mark pending jobs as cancelled
            async with self._lock:
                for job in self._jobs.values():
                    if job.status == UploadStatus.PENDING:
                        job.status = UploadStatus.CANCELLED

        # Wait for workers to finish
        for worker in self._workers:
            worker.cancel()

        await asyncio.gather(*self._workers, return_exceptions=True)
        self._workers.clear()

        logger.info("Stopped upload queue")

    def enqueue(
        self,
        local_path: Path,
        bucket: str,
        remote_path: str,
    ) -> str:
        """
        Add a file to the upload queue.

        Non-blocking - returns immediately.

        Args:
            local_path: Local file path
            bucket: Target bucket
            remote_path: Path within bucket

        Returns:
            Job ID for tracking
        """
        self._job_counter += 1
        job_id = f"upload-{self._job_counter}-{int(time.time() * 1000)}"

        # Get file size
        try:
            total_bytes = local_path.stat().st_size
        except OSError:
            total_bytes = 0

        job = UploadJob(
            id=job_id,
            local_path=local_path,
            bucket=bucket,
            remote_path=remote_path,
            total_bytes=total_bytes,
            max_attempts=self.max_retries,
        )

        self._jobs[job_id] = job
        self._queue.put_nowait(job)

        logger.debug(
            f"Enqueued upload: {local_path.name} -> {bucket}/{remote_path}"
        )

        return job_id

    def enqueue_directory(
        self,
        local_dir: Path,
        bucket: str,
        remote_prefix: str,
        pattern: str = "*",
    ) -> list[str]:
        """
        Enqueue all files in a directory.

        Args:
            local_dir: Local directory
            bucket: Target bucket
            remote_prefix: Prefix for remote paths
            pattern: Glob pattern for files

        Returns:
            List of job IDs
        """
        job_ids = []

        for file_path in local_dir.rglob(pattern):
            if not file_path.is_file():
                continue

            relative = file_path.relative_to(local_dir)
            remote_path = f"{remote_prefix}/{relative}"

            job_id = self.enqueue(file_path, bucket, remote_path)
            job_ids.append(job_id)

        return job_ids

    def get_job(self, job_id: str) -> UploadJob | None:
        """Get job by ID."""
        return self._jobs.get(job_id)

    def get_stats(self) -> QueueStats:
        """Get queue statistics."""
        stats = QueueStats()

        for job in self._jobs.values():
            if job.status == UploadStatus.PENDING:
                stats.pending += 1
                stats.total_bytes_pending += job.total_bytes
            elif job.status == UploadStatus.UPLOADING:
                stats.uploading += 1
                stats.total_bytes_pending += job.total_bytes - job.bytes_uploaded
                stats.total_bytes_uploaded += job.bytes_uploaded
            elif job.status == UploadStatus.COMPLETED:
                stats.completed += 1
                stats.total_bytes_uploaded += job.total_bytes
            elif job.status == UploadStatus.FAILED:
                stats.failed += 1

        return stats

    async def drain(self, timeout: float | None = None) -> dict[str, UploadJob]:
        """
        Wait for all queued uploads to complete.

        Args:
            timeout: Maximum wait time in seconds (None = wait forever)

        Returns:
            Dict of job_id -> UploadJob for all jobs
        """
        start = time.time()

        while True:
            stats = self.get_stats()

            # All done if no pending or uploading
            if stats.pending == 0 and stats.uploading == 0:
                break

            # Check timeout
            if timeout and (time.time() - start) > timeout:
                logger.warning(f"Drain timeout after {timeout}s")
                break

            await asyncio.sleep(0.1)

        return dict(self._jobs)

    async def _worker(self, worker_id: int) -> None:
        """Worker task that processes upload jobs."""
        logger.debug(f"Worker {worker_id} started")

        while self._running:
            try:
                # Get job with timeout to allow checking _running
                try:
                    job = await asyncio.wait_for(
                        self._queue.get(),
                        timeout=1.0,
                    )
                except asyncio.TimeoutError:
                    continue

                # Skip if cancelled
                if job.status == UploadStatus.CANCELLED:
                    self._queue.task_done()
                    continue

                # Process the job
                await self._process_job(job, worker_id)
                self._queue.task_done()

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Worker {worker_id} error: {e}")

        logger.debug(f"Worker {worker_id} stopped")

    async def _process_job(self, job: UploadJob, worker_id: int) -> None:
        """Process a single upload job with retries."""
        job.status = UploadStatus.UPLOADING
        job.started_at = time.time()

        while job.attempts < job.max_attempts:
            job.attempts += 1

            try:
                # Perform upload
                url = await self.cloud._storage.upload(
                    job.bucket,
                    job.remote_path,
                    job.local_path,
                )

                # Success
                job.status = UploadStatus.COMPLETED
                job.result_url = url
                job.progress = 100.0
                job.bytes_uploaded = job.total_bytes
                job.completed_at = time.time()

                logger.debug(
                    f"Upload complete: {job.local_path.name} ({job.total_bytes} bytes)"
                )

                # Callback
                if self._on_complete:
                    self._on_complete(job)

                return

            except StorageError as e:
                job.error = str(e)
                logger.warning(
                    f"Upload attempt {job.attempts}/{job.max_attempts} failed: {e}"
                )

                # Retry with backoff
                if job.attempts < job.max_attempts:
                    delay = self.retry_delay * (self.retry_backoff ** (job.attempts - 1))
                    await asyncio.sleep(delay)

            except Exception as e:
                job.error = str(e)
                logger.error(f"Unexpected upload error: {e}")
                break

        # All retries exhausted
        job.status = UploadStatus.FAILED
        job.completed_at = time.time()

        logger.error(
            f"Upload failed after {job.attempts} attempts: {job.local_path.name}"
        )

        # Callback
        if self._on_complete:
            self._on_complete(job)


# ==================== Integration with CloudManager ====================


async def upload_with_queue(
    cloud: CloudManager,
    files: list[tuple[Path, str, str]],  # (local_path, bucket, remote_path)
    max_workers: int = 4,
    on_progress: ProgressCallback | None = None,
    on_complete: CompletionCallback | None = None,
) -> dict[str, str]:
    """
    Upload multiple files using a queue.

    Convenience function for batch uploads.

    Args:
        cloud: CloudManager instance
        files: List of (local_path, bucket, remote_path) tuples
        max_workers: Concurrent uploads
        on_progress: Progress callback
        on_complete: Completion callback

    Returns:
        Dict of local_path -> public_url for successful uploads
    """
    queue = UploadQueue(cloud, max_workers=max_workers)

    if on_progress:
        queue.set_progress_callback(on_progress)
    if on_complete:
        queue.set_completion_callback(on_complete)

    await queue.start()

    try:
        # Enqueue all files
        for local_path, bucket, remote_path in files:
            queue.enqueue(local_path, bucket, remote_path)

        # Wait for completion
        jobs = await queue.drain()

        # Collect results
        results: dict[str, str] = {}
        for job in jobs.values():
            if job.status == UploadStatus.COMPLETED and job.result_url:
                results[str(job.local_path)] = job.result_url

        return results

    finally:
        await queue.stop()
