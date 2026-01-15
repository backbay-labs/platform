"""
Cloud Manager - Orchestrates BFF and Storage clients.

Provides high-level operations for:
- Uploading render outputs
- Syncing run metadata
- Uploading and registering assets
- Downloading assets on demand

The CloudManager is the primary interface for cloud operations in the kernel.
It handles both metadata (via BFF) and files (via direct storage).
"""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path
from typing import Any

from .bff_client import BFFClient, BFFConfig, BFFError
from .config import CloudConfig
from .storage_client import StorageClient, StorageConfig, StorageError

logger = logging.getLogger(__name__)


class CloudManager:
    """
    Unified cloud operations manager.

    Coordinates between BFF (metadata) and Supabase Storage (files).

    Example:
        config = CloudConfig(
            bff_url="http://localhost:3000/api/v1",
            supabase_url="https://xxx.supabase.co",
            supabase_service_key="your-key",
        )
        cloud = CloudManager(config)

        # Upload render outputs
        urls = await cloud.upload_render_output(
            run_id="run-123",
            output_dir=Path("./renders"),
            project_id="proj-456",
        )

        # Upload and register asset
        url = await cloud.upload_asset(
            asset_path=Path("./model.glb"),
            name="My Model",
            slug="my-model",
            category="prop",
        )

        await cloud.close()
    """

    def __init__(self, config: CloudConfig):
        """
        Initialize cloud manager.

        Args:
            config: Cloud configuration
        """
        self.config = config
        self._bff: BFFClient | None = None
        self._storage: StorageClient | None = None

        if config.enabled and config.bff_configured:
            self._bff = BFFClient(
                BFFConfig(
                    base_url=config.bff_url,
                    service_key=config.bff_service_key,
                    timeout=config.bff_timeout,
                )
            )

        if config.enabled and config.storage_configured:
            self._storage = StorageClient(
                StorageConfig(
                    supabase_url=config.supabase_url,  # type: ignore
                    service_key=config.supabase_service_key,  # type: ignore
                    timeout=config.storage_timeout,
                )
            )

    @property
    def is_enabled(self) -> bool:
        """Check if cloud is enabled."""
        return self.config.enabled and (self._bff is not None or self._storage is not None)

    @property
    def has_storage(self) -> bool:
        """Check if direct storage access is available."""
        return self._storage is not None

    @property
    def has_bff(self) -> bool:
        """Check if BFF access is available."""
        return self._bff is not None

    async def check_health(self) -> dict[str, Any]:
        """
        Check health of cloud services.

        Returns:
            Health status dict
        """
        status = {
            "enabled": self.is_enabled,
            "bff": {"configured": self.has_bff, "available": False},
            "storage": {"configured": self.has_storage},
        }

        if self._bff:
            try:
                status["bff"]["available"] = await self._bff.is_available()
            except Exception as e:
                status["bff"]["error"] = str(e)

        return status

    # ==================== Render Outputs ====================

    async def upload_render_output(
        self,
        run_id: str,
        output_dir: Path,
        project_id: str | None = None,
    ) -> dict[str, str]:
        """
        Upload all render outputs to cloud storage.

        Args:
            run_id: Run identifier for namespacing
            output_dir: Directory containing render outputs
            project_id: Optional project to associate with

        Returns:
            Mapping of local paths to public URLs
        """
        if not self._storage or not self.config.upload_renders:
            logger.debug("Render upload skipped (storage not configured or disabled)")
            return {}

        uploaded: dict[str, str] = {}
        bucket = "run-outputs"

        # Collect all files
        files_to_upload = [f for f in output_dir.rglob("*") if f.is_file()]

        if not files_to_upload:
            logger.debug("No files to upload in output directory")
            return {}

        logger.info(
            "Uploading render outputs",
            run_id=run_id,
            file_count=len(files_to_upload),
        )

        # Upload files (could parallelize for better performance)
        for file_path in files_to_upload:
            relative = file_path.relative_to(output_dir)
            storage_path = f"{run_id}/{relative}"

            try:
                url = await self._storage.upload(bucket, storage_path, file_path)
                uploaded[str(file_path)] = url
                logger.debug(
                    "Uploaded render output",
                    path=str(relative),
                    url=url,
                )
            except StorageError as e:
                logger.warning(
                    "Failed to upload render output",
                    path=str(relative),
                    error=str(e),
                )

        logger.info(
            "Completed render output upload",
            uploaded=len(uploaded),
            failed=len(files_to_upload) - len(uploaded),
        )

        return uploaded

    # ==================== Asset Operations ====================

    async def upload_asset(
        self,
        asset_path: Path,
        name: str,
        slug: str,
        project_id: str | None = None,
        world_id: str | None = None,
        category: str = "prop",
        tags: list[str] | None = None,
        bucket: str = "fab-library",
    ) -> str:
        """
        Upload asset to library and register metadata.

        Args:
            asset_path: Path to asset file
            name: Display name
            slug: URL-friendly identifier
            project_id: Optional project to associate
            world_id: Optional world to associate
            category: Asset category
            tags: Optional tags
            bucket: Target bucket

        Returns:
            Public URL for the asset
        """
        if not self._storage:
            raise RuntimeError("Storage not configured")

        storage_path = f"assets/{slug}/{asset_path.name}"

        # Upload file
        url = await self._storage.upload(bucket, storage_path, asset_path)

        logger.info(
            "Uploaded asset",
            name=name,
            slug=slug,
            url=url,
        )

        # Register metadata with BFF if available
        if self._bff:
            try:
                await self._bff.complete_upload(
                    bucket,
                    storage_path,
                    asset_metadata={
                        "name": name,
                        "slug": slug,
                        "worldId": world_id,
                        "category": category,
                        "tags": tags or [],
                    },
                )
            except BFFError as e:
                logger.warning(
                    "Failed to register asset metadata",
                    slug=slug,
                    error=str(e),
                )

        return url

    async def upload_thumbnail(
        self,
        asset_slug: str,
        thumbnail_path: Path,
        bucket: str = "fab-library",
    ) -> str:
        """
        Upload thumbnail for an asset.

        Args:
            asset_slug: Asset slug for namespacing
            thumbnail_path: Path to thumbnail image
            bucket: Target bucket

        Returns:
            Public URL for thumbnail
        """
        if not self._storage:
            raise RuntimeError("Storage not configured")

        storage_path = f"assets/{asset_slug}/thumbnail{thumbnail_path.suffix}"
        return await self._storage.upload(bucket, storage_path, thumbnail_path)

    async def download_asset(
        self,
        url: str,
        dest: Path,
    ) -> Path:
        """
        Download asset from URL to local path.

        Works with any public storage URL.

        Args:
            url: Public storage URL
            dest: Local destination path

        Returns:
            Path to downloaded file
        """
        if self._storage:
            return await self._storage.download_url(url, dest)
        else:
            # Fallback to basic HTTP download without auth
            import httpx

            async with httpx.AsyncClient() as client:
                response = await client.get(url)
                response.raise_for_status()
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(response.content)
                return dest

    # ==================== Run Sync ====================

    async def sync_run_completion(
        self,
        project_id: str,
        run_id: str,
        status: str,
        metrics: dict[str, Any],
    ) -> None:
        """
        Notify BFF of run completion.

        Args:
            project_id: Project the run belongs to
            run_id: Run identifier
            status: Final status (success, failed, cancelled)
            metrics: Run metrics and stats
        """
        if not self._bff or not self.config.sync_runs:
            logger.debug("Run sync skipped (BFF not configured or disabled)")
            return

        try:
            await self._bff.push_run(
                project_id,
                {
                    "id": run_id,
                    "status": status,
                    **metrics,
                },
            )
            logger.info(
                "Synced run completion",
                project_id=project_id,
                run_id=run_id,
                status=status,
            )
        except BFFError as e:
            logger.warning(
                "Failed to sync run completion",
                project_id=project_id,
                run_id=run_id,
                error=str(e),
            )

    # ==================== Moodboard Operations ====================

    async def upload_moodboard_image(
        self,
        image_path: Path,
        theme_slug: str,
        project_id: str | None = None,
    ) -> str:
        """
        Upload moodboard reference image.

        Args:
            image_path: Path to image file
            theme_slug: Theme identifier for namespacing
            project_id: Optional project

        Returns:
            Public URL for the image
        """
        if not self._storage:
            raise RuntimeError("Storage not configured")

        storage_path = f"{theme_slug}/{image_path.name}"
        if project_id:
            storage_path = f"{project_id}/{storage_path}"

        return await self._storage.upload("moodboards", storage_path, image_path)

    async def upload_moodboard_batch(
        self,
        image_paths: list[Path],
        theme_slug: str,
        project_id: str | None = None,
    ) -> dict[str, str]:
        """
        Upload multiple moodboard images.

        Args:
            image_paths: List of image paths
            theme_slug: Theme identifier
            project_id: Optional project

        Returns:
            Mapping of local paths to URLs
        """
        if not self._storage:
            raise RuntimeError("Storage not configured")

        uploaded: dict[str, str] = {}

        # Could use asyncio.gather for parallel uploads
        tasks = [
            self.upload_moodboard_image(path, theme_slug, project_id)
            for path in image_paths
        ]

        results = await asyncio.gather(*tasks, return_exceptions=True)

        for path, result in zip(image_paths, results, strict=True):
            if isinstance(result, Exception):
                logger.warning(
                    "Failed to upload moodboard image",
                    path=str(path),
                    error=str(result),
                )
            else:
                uploaded[str(path)] = result

        return uploaded

    # ==================== Lifecycle ====================

    async def close(self):
        """Close all clients."""
        if self._bff:
            await self._bff.close()
        if self._storage:
            await self._storage.close()

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.close()


# ==================== Convenience Factory ====================


def create_cloud_manager(
    config_path: Path | None = None,
) -> CloudManager:
    """
    Create CloudManager from environment and optional config file.

    Args:
        config_path: Optional path to .cyntra/config.yaml

    Returns:
        Configured CloudManager instance
    """
    from .config import load_cloud_config

    config = load_cloud_config(config_path)
    return CloudManager(config)
