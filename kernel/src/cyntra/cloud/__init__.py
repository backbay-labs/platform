"""
Cloud integration module for Cyntra.

Provides clients for:
- BFF API (metadata, sync, upload URLs)
- Supabase Storage (direct file upload/download)
- CloudManager (unified high-level interface)
- AssetCache (local LRU cache with deduplication)
"""

from .bff_client import BFFClient, BFFConfig, BFFError, SignedUploadUrl
from .cache import AssetCache, CacheEntry, CacheStats, create_asset_cache
from .config import CloudConfig, load_cloud_config
from .manager import CloudManager
from .storage_client import StorageClient, StorageConfig, StorageError
from .upload_queue import (
    CompletionCallback,
    ProgressCallback,
    QueueStats,
    UploadJob,
    UploadQueue,
    UploadStatus,
    upload_with_queue,
)

__all__ = [
    # BFF Client
    "BFFClient",
    "BFFConfig",
    "BFFError",
    "SignedUploadUrl",
    # Storage Client
    "StorageClient",
    "StorageConfig",
    "StorageError",
    # Manager
    "CloudManager",
    "CloudConfig",
    "load_cloud_config",
    # Cache
    "AssetCache",
    "CacheEntry",
    "CacheStats",
    "create_asset_cache",
    # Upload Queue
    "UploadQueue",
    "UploadJob",
    "UploadStatus",
    "QueueStats",
    "ProgressCallback",
    "CompletionCallback",
    "upload_with_queue",
]
