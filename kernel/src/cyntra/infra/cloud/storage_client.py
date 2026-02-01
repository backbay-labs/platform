"""
Supabase Storage Client - Direct file upload/download.

Uses service key for headless operation. For user-scoped uploads,
get signed URLs from BFF instead.

This client is for direct file operations bypassing BFF, which is
useful for:
- Large file uploads (avoid streaming through BFF)
- Batch operations
- CI/headless workflows with service key
"""

from __future__ import annotations

import logging
import mimetypes
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

logger = logging.getLogger(__name__)


@dataclass
class StorageConfig:
    """Configuration for direct Supabase Storage access."""

    supabase_url: str
    service_key: str
    timeout: float = 300.0  # 5 min for large uploads


class StorageError(Exception):
    """Error from Supabase Storage."""

    def __init__(
        self,
        message: str,
        code: str | None = None,
        status_code: int | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


class StorageClient:
    """
    Direct Supabase Storage client using service key.

    Provides low-level file operations:
    - upload: Upload file to bucket
    - download: Download file from bucket
    - delete: Delete files from bucket
    - list: List files in bucket

    Example:
        client = StorageClient(StorageConfig(
            supabase_url="https://xxx.supabase.co",
            service_key="your-service-role-key",
        ))

        # Upload a file
        url = await client.upload("fab-assets", "models/car.glb", Path("car.glb"))
        print(f"Uploaded to: {url}")

        # Download a file
        await client.download("fab-assets", "models/car.glb", Path("./car.glb"))
    """

    # Buckets available for use
    BUCKETS = frozenset(["fab-assets", "fab-library", "run-outputs", "moodboards", "models"])

    def __init__(self, config: StorageConfig):
        """
        Initialize storage client.

        Args:
            config: Storage configuration with Supabase URL and service key
        """
        self.config = config
        self.base_url = f"{config.supabase_url.rstrip('/')}/storage/v1"
        self._client = None

    def _get_client(self):
        """Get or create HTTP client."""
        if self._client is None:
            try:
                import httpx

                self._client = httpx.AsyncClient(
                    timeout=self.config.timeout,
                    headers={
                        "Authorization": f"Bearer {self.config.service_key}",
                        "apikey": self.config.service_key,
                    },
                )
            except ImportError as err:
                raise ImportError(
                    "httpx is required for storage client. Install with: pip install httpx"
                ) from err
        return self._client

    async def upload(
        self,
        bucket: str,
        path: str,
        file: Path | BinaryIO | bytes,
        content_type: str | None = None,
        upsert: bool = True,
    ) -> str:
        """
        Upload file to Supabase Storage.

        Args:
            bucket: Target bucket name
            path: Path within bucket (e.g., "project-id/assets/model.glb")
            file: File path, file-like object, or bytes
            content_type: MIME type (auto-detected if not provided)
            upsert: If True, overwrite existing file

        Returns:
            Public URL for the uploaded file
        """
        client = self._get_client()
        url = f"{self.base_url}/object/{bucket}/{path}"

        # Get file content
        if isinstance(file, bytes):
            data = file
        elif isinstance(file, Path):
            data = file.read_bytes()
            if content_type is None:
                content_type = self._guess_content_type(file)
        else:
            data = file.read()

        if content_type is None:
            content_type = "application/octet-stream"

        headers = {
            "Content-Type": content_type,
            "x-upsert": str(upsert).lower(),
        }

        try:
            response = await client.post(url, content=data, headers=headers)
        except Exception as e:
            raise StorageError(
                f"Failed to upload to storage: {e}",
                code="UPLOAD_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"Upload failed: {response.text}",
                code="UPLOAD_FAILED",
                status_code=response.status_code,
            )

        logger.info(
            "Uploaded file to storage",
            bucket=bucket,
            path=path,
            size=len(data),
        )

        # Return public URL
        return f"{self.config.supabase_url}/storage/v1/object/public/{bucket}/{path}"

    async def upload_to_signed_url(
        self,
        signed_url: str,
        file: Path | BinaryIO | bytes,
        content_type: str | None = None,
    ) -> None:
        """
        Upload file using a signed URL (from BFF).

        Args:
            signed_url: Signed upload URL from BFF
            file: File path, file-like object, or bytes
            content_type: MIME type
        """
        client = self._get_client()

        # Get file content
        if isinstance(file, bytes):
            data = file
        elif isinstance(file, Path):
            data = file.read_bytes()
            if content_type is None:
                content_type = self._guess_content_type(file)
        else:
            data = file.read()

        if content_type is None:
            content_type = "application/octet-stream"

        try:
            response = await client.put(
                signed_url,
                content=data,
                headers={"Content-Type": content_type},
            )
        except Exception as e:
            raise StorageError(
                f"Failed to upload to signed URL: {e}",
                code="UPLOAD_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"Signed URL upload failed: {response.text}",
                code="UPLOAD_FAILED",
                status_code=response.status_code,
            )

    async def download(
        self,
        bucket: str,
        path: str,
        dest: Path,
    ) -> Path:
        """
        Download file from Supabase Storage.

        Args:
            bucket: Source bucket name
            path: Path within bucket
            dest: Local destination path

        Returns:
            Path to downloaded file
        """
        client = self._get_client()
        url = f"{self.base_url}/object/{bucket}/{path}"

        try:
            response = await client.get(url)
        except Exception as e:
            raise StorageError(
                f"Failed to download from storage: {e}",
                code="DOWNLOAD_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"Download failed: {response.text}",
                code="DOWNLOAD_FAILED",
                status_code=response.status_code,
            )

        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(response.content)

        logger.info(
            "Downloaded file from storage",
            bucket=bucket,
            path=path,
            dest=str(dest),
            size=len(response.content),
        )

        return dest

    async def download_url(self, url: str, dest: Path) -> Path:
        """
        Download from a public storage URL.

        Args:
            url: Public storage URL
            dest: Local destination path

        Returns:
            Path to downloaded file
        """
        client = self._get_client()

        try:
            response = await client.get(url)
        except Exception as e:
            raise StorageError(
                f"Failed to download from URL: {e}",
                code="DOWNLOAD_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"Download failed: {response.text}",
                code="DOWNLOAD_FAILED",
                status_code=response.status_code,
            )

        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(response.content)

        return dest

    async def delete(self, bucket: str, paths: list[str]) -> None:
        """
        Delete files from storage.

        Args:
            bucket: Bucket name
            paths: List of paths to delete
        """
        client = self._get_client()
        url = f"{self.base_url}/object/{bucket}"

        try:
            response = await client.request(
                "DELETE",
                url,
                json={"prefixes": paths},
            )
        except Exception as e:
            raise StorageError(
                f"Failed to delete from storage: {e}",
                code="DELETE_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"Delete failed: {response.text}",
                code="DELETE_FAILED",
                status_code=response.status_code,
            )

        logger.info(
            "Deleted files from storage",
            bucket=bucket,
            paths=paths,
        )

    async def list_files(
        self,
        bucket: str,
        prefix: str = "",
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        """
        List files in bucket with prefix.

        Args:
            bucket: Bucket name
            prefix: Path prefix filter
            limit: Max results
            offset: Pagination offset

        Returns:
            List of file metadata dicts
        """
        client = self._get_client()
        url = f"{self.base_url}/object/list/{bucket}"

        try:
            response = await client.post(
                url,
                json={
                    "prefix": prefix,
                    "limit": limit,
                    "offset": offset,
                },
            )
        except Exception as e:
            raise StorageError(
                f"Failed to list storage: {e}",
                code="LIST_FAILED",
            ) from e

        if not response.is_success:
            raise StorageError(
                f"List failed: {response.text}",
                code="LIST_FAILED",
                status_code=response.status_code,
            )

        return response.json()

    async def exists(self, bucket: str, path: str) -> bool:
        """
        Check if file exists in storage.

        Args:
            bucket: Bucket name
            path: Path within bucket

        Returns:
            True if file exists
        """
        client = self._get_client()
        url = f"{self.base_url}/object/{bucket}/{path}"

        try:
            response = await client.head(url)
            return response.is_success
        except Exception:
            return False

    def get_public_url(self, bucket: str, path: str) -> str:
        """
        Get public URL for a file.

        Args:
            bucket: Bucket name
            path: Path within bucket

        Returns:
            Public URL
        """
        return f"{self.config.supabase_url}/storage/v1/object/public/{bucket}/{path}"

    def _guess_content_type(self, path: Path) -> str:
        """Guess content type from file extension."""
        ext = path.suffix.lower()

        # Common types not in mimetypes
        custom_types = {
            ".glb": "model/gltf-binary",
            ".gltf": "model/gltf+json",
            ".blend": "application/x-blender",
            ".exr": "image/x-exr",
            ".hdr": "image/vnd.radiance",
            ".fbx": "application/octet-stream",
            ".obj": "model/obj",
            ".mtl": "model/mtl",
            ".usd": "model/vnd.usd+zip",
            ".usda": "model/vnd.usda",
            ".usdc": "model/vnd.usdc",
        }

        if ext in custom_types:
            return custom_types[ext]

        # Fall back to mimetypes
        mime_type, _ = mimetypes.guess_type(str(path))
        return mime_type or "application/octet-stream"

    async def close(self):
        """Close HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.close()
