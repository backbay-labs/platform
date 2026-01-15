"""
BFF Client - HTTP client for Cyntra BFF API.

Handles authentication and provides typed methods for:
- Project management
- Sync operations (push/pull)
- Upload URL generation

The BFF is the single source of truth for metadata and permissions.
For direct file operations, use StorageClient instead.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class BFFConfig:
    """Configuration for BFF client."""

    base_url: str = "http://localhost:3000/api/v1"
    service_key: str | None = None  # For headless/CI operation
    timeout: float = 30.0


@dataclass
class SignedUploadUrl:
    """Signed URL for file upload to Supabase Storage."""

    url: str
    path: str
    bucket: str
    expires_at: str


class BFFError(Exception):
    """Error from BFF API."""

    def __init__(
        self,
        message: str,
        code: str | None = None,
        status_code: int | None = None,
        details: dict | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.status_code = status_code
        self.details = details


class BFFClient:
    """
    HTTP client for Cyntra BFF API.

    Example:
        client = BFFClient(BFFConfig(
            base_url="http://localhost:3000/api/v1",
            service_key="your-service-key",
        ))

        # Get upload URL
        url_info = await client.get_upload_url("fab-assets", "model.glb")

        # Complete upload after uploading to signed URL
        public_url = await client.complete_upload(
            url_info.bucket,
            url_info.path,
            asset_metadata={"name": "My Model", "slug": "my-model"},
        )
    """

    def __init__(self, config: BFFConfig):
        """
        Initialize BFF client.

        Args:
            config: BFF configuration
        """
        self.config = config
        self._client = None

    def _get_client(self):
        """Get or create HTTP client."""
        if self._client is None:
            try:
                import httpx

                headers = {"Content-Type": "application/json"}
                if self.config.service_key:
                    headers["Authorization"] = f"Bearer service:{self.config.service_key}"

                self._client = httpx.AsyncClient(
                    base_url=self.config.base_url.rstrip("/"),
                    timeout=self.config.timeout,
                    headers=headers,
                )
            except ImportError as err:
                raise ImportError(
                    "httpx is required for BFF client. Install with: pip install httpx"
                ) from err
        return self._client

    async def _request(
        self,
        method: str,
        path: str,
        **kwargs,
    ) -> dict[str, Any]:
        """Make HTTP request to BFF."""
        client = self._get_client()
        url = path if path.startswith("/") else f"/{path}"

        try:
            response = await client.request(method, url, **kwargs)
        except Exception as e:
            raise BFFError(
                f"Failed to connect to BFF at {self.config.base_url}: {e}",
                code="CONNECTION_FAILED",
            ) from e

        try:
            data = response.json()
        except json.JSONDecodeError as e:
            raise BFFError(
                f"Invalid JSON response from BFF: {response.text[:200]}",
                code="INVALID_RESPONSE",
                status_code=response.status_code,
            ) from e

        if not response.is_success:
            raise BFFError(
                data.get("error", f"Request failed with status {response.status_code}"),
                code=data.get("code"),
                status_code=response.status_code,
                details=data.get("details"),
            )

        return data

    # ==================== Health ====================

    async def health(self) -> dict[str, Any]:
        """Check BFF health status."""
        return await self._request("GET", "/health")

    async def is_available(self) -> bool:
        """Check if BFF is available."""
        try:
            await self.health()
            return True
        except BFFError:
            return False

    # ==================== Upload URLs ====================

    async def get_upload_url(
        self,
        bucket: str,
        filename: str,
        project_id: str | None = None,
        content_type: str = "application/octet-stream",
    ) -> SignedUploadUrl:
        """
        Get a signed URL for uploading a file to Supabase Storage.

        Args:
            bucket: Target bucket (fab-assets, fab-library, run-outputs, moodboards)
            filename: Original filename
            project_id: Optional project to associate upload with
            content_type: MIME type of file

        Returns:
            SignedUploadUrl with signed upload URL and path
        """
        data = await self._request(
            "POST",
            "/cyntra/upload/url",
            json={
                "bucket": bucket,
                "filename": filename,
                "contentType": content_type,
                "projectId": project_id,
            },
        )
        return SignedUploadUrl(
            url=data["data"]["url"],
            path=data["data"]["path"],
            bucket=data["data"]["bucket"],
            expires_at=data["data"]["expiresAt"],
        )

    async def complete_upload(
        self,
        bucket: str,
        path: str,
        asset_metadata: dict[str, Any] | None = None,
    ) -> str:
        """
        Notify BFF that upload is complete, get public URL.

        Args:
            bucket: Bucket file was uploaded to
            path: Path within bucket
            asset_metadata: Optional metadata to create FabAsset record

        Returns:
            Public URL for the uploaded file
        """
        data = await self._request(
            "POST",
            "/cyntra/upload/complete",
            json={
                "bucket": bucket,
                "path": path,
                "assetMetadata": asset_metadata,
            },
        )
        return data["data"]["publicUrl"]

    # ==================== Sync Operations ====================

    async def push_run(
        self,
        project_id: str,
        run_summary: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Push a run summary to the cloud.

        Args:
            project_id: Project to push run to
            run_summary: Run data including id, status, metrics

        Returns:
            Push result with syncVersion
        """
        return await self._request(
            "POST",
            "/cyntra/sync/push",
            json={
                "projectId": project_id,
                "changes": {"runs": [run_summary]},
                "localSyncVersion": 0,  # Runs are append-only
            },
        )

    async def push_asset(
        self,
        project_id: str,
        asset: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Push an asset record to the cloud.

        Args:
            project_id: Project to push asset to
            asset: Asset data including urls, metadata

        Returns:
            Push result
        """
        return await self._request(
            "POST",
            "/cyntra/sync/push",
            json={
                "projectId": project_id,
                "changes": {"assets": [asset]},
                "localSyncVersion": 0,
            },
        )

    async def pull_project(
        self,
        project_id: str,
        since_version: int = 0,
    ) -> dict[str, Any]:
        """
        Pull project changes from cloud.

        Args:
            project_id: Project to pull from
            since_version: Only get changes since this version

        Returns:
            Pull result with changes and syncVersion
        """
        return await self._request(
            "POST",
            "/cyntra/sync/pull",
            json={
                "projectId": project_id,
                "lastSyncVersion": since_version,
            },
        )

    # ==================== Project Operations ====================

    async def get_project(self, project_id: str) -> dict[str, Any]:
        """Get project details."""
        return await self._request("GET", f"/cyntra/projects/{project_id}")

    async def list_projects(self) -> list[dict[str, Any]]:
        """List accessible projects."""
        data = await self._request("GET", "/cyntra/projects")
        return data.get("data", [])

    # ==================== Lifecycle ====================

    async def close(self):
        """Close HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.close()
