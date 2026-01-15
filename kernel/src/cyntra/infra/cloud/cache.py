"""
Local Asset Cache with LRU Eviction.

Provides on-demand downloading and caching of cloud assets with:
- Hash-based deduplication
- LRU (Least Recently Used) eviction
- Configurable size limits
- TTL-based expiration

Example:
    cache = AssetCache(Path("~/.cyntra/cache"), max_size_gb=5.0)

    # Download asset on-demand
    local_path = await cache.get("https://storage.supabase.co/.../model.glb")

    # Check cache stats
    stats = cache.get_stats()
    print(f"Cache: {stats['size_mb']:.1f}MB / {stats['max_size_mb']:.1f}MB")

    # Manual eviction
    freed = cache.evict_lru(target_free_mb=500)
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import shutil
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# Default cache configuration
DEFAULT_MAX_SIZE_GB = 5.0
DEFAULT_TTL_DAYS = 7
DEFAULT_CLEANUP_THRESHOLD = 0.9  # Start cleanup at 90% capacity


@dataclass
class CacheEntry:
    """Metadata for a cached asset."""

    url: str
    local_path: str
    content_hash: str
    size_bytes: int
    created_at: float
    last_accessed_at: float
    access_count: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "url": self.url,
            "local_path": self.local_path,
            "content_hash": self.content_hash,
            "size_bytes": self.size_bytes,
            "created_at": self.created_at,
            "last_accessed_at": self.last_accessed_at,
            "access_count": self.access_count,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CacheEntry:
        return cls(
            url=data["url"],
            local_path=data["local_path"],
            content_hash=data["content_hash"],
            size_bytes=data["size_bytes"],
            created_at=data["created_at"],
            last_accessed_at=data["last_accessed_at"],
            access_count=data.get("access_count", 0),
        )


@dataclass
class CacheStats:
    """Cache statistics."""

    total_entries: int
    total_size_bytes: int
    max_size_bytes: int
    hit_count: int
    miss_count: int
    eviction_count: int

    @property
    def size_mb(self) -> float:
        return self.total_size_bytes / (1024 * 1024)

    @property
    def max_size_mb(self) -> float:
        return self.max_size_bytes / (1024 * 1024)

    @property
    def usage_percent(self) -> float:
        if self.max_size_bytes == 0:
            return 0.0
        return (self.total_size_bytes / self.max_size_bytes) * 100

    @property
    def hit_rate(self) -> float:
        total = self.hit_count + self.miss_count
        if total == 0:
            return 0.0
        return self.hit_count / total


class AssetCache:
    """
    Local asset cache with LRU eviction.

    Caches downloaded assets locally with automatic cleanup
    when size limits are exceeded.
    """

    def __init__(
        self,
        cache_dir: Path,
        max_size_gb: float = DEFAULT_MAX_SIZE_GB,
        ttl_days: int = DEFAULT_TTL_DAYS,
        cleanup_threshold: float = DEFAULT_CLEANUP_THRESHOLD,
    ):
        """
        Initialize asset cache.

        Args:
            cache_dir: Directory for cached files
            max_size_gb: Maximum cache size in GB
            ttl_days: Time-to-live for cache entries in days
            cleanup_threshold: Threshold (0-1) to trigger cleanup
        """
        self.cache_dir = Path(cache_dir).expanduser().resolve()
        self.max_size_bytes = int(max_size_gb * 1024 * 1024 * 1024)
        self.ttl_seconds = ttl_days * 24 * 60 * 60
        self.cleanup_threshold = cleanup_threshold

        # Ensure cache directory exists
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.assets_dir = self.cache_dir / "assets"
        self.assets_dir.mkdir(exist_ok=True)

        # Index file for metadata
        self.index_path = self.cache_dir / "index.json"

        # In-memory state
        self._entries: dict[str, CacheEntry] = {}
        self._lock = asyncio.Lock()
        self._hit_count = 0
        self._miss_count = 0
        self._eviction_count = 0

        # Load existing index
        self._load_index()

    def _load_index(self) -> None:
        """Load cache index from disk."""
        if not self.index_path.exists():
            return

        try:
            with open(self.index_path) as f:
                data = json.load(f)

            for url, entry_data in data.get("entries", {}).items():
                entry = CacheEntry.from_dict(entry_data)
                # Verify file still exists
                if Path(entry.local_path).exists():
                    self._entries[url] = entry

            self._hit_count = data.get("hit_count", 0)
            self._miss_count = data.get("miss_count", 0)
            self._eviction_count = data.get("eviction_count", 0)

            logger.debug(
                "Loaded cache index",
                entries=len(self._entries),
                cache_dir=str(self.cache_dir),
            )
        except Exception as e:
            logger.warning(f"Failed to load cache index: {e}")
            self._entries = {}

    def _save_index(self) -> None:
        """Save cache index to disk."""
        data = {
            "entries": {url: entry.to_dict() for url, entry in self._entries.items()},
            "hit_count": self._hit_count,
            "miss_count": self._miss_count,
            "eviction_count": self._eviction_count,
            "updated_at": time.time(),
        }

        try:
            with open(self.index_path, "w") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.warning(f"Failed to save cache index: {e}")

    def _url_to_hash(self, url: str) -> str:
        """Generate a stable hash for a URL."""
        return hashlib.sha256(url.encode()).hexdigest()[:16]

    def _content_hash(self, data: bytes) -> str:
        """Generate content hash for deduplication."""
        return hashlib.sha256(data).hexdigest()

    def _get_cache_path(self, url: str, suffix: str = "") -> Path:
        """Get local path for a cached URL."""
        url_hash = self._url_to_hash(url)
        # Extract extension from URL
        ext = Path(url.split("?")[0]).suffix or suffix
        return self.assets_dir / f"{url_hash}{ext}"

    def _is_expired(self, entry: CacheEntry) -> bool:
        """Check if a cache entry is expired."""
        age = time.time() - entry.created_at
        return age > self.ttl_seconds

    def _current_size(self) -> int:
        """Calculate current cache size in bytes."""
        return sum(e.size_bytes for e in self._entries.values())

    async def get(self, url: str, force_refresh: bool = False) -> Path:
        """
        Get asset from cache, downloading if necessary.

        Args:
            url: URL of the asset to retrieve
            force_refresh: Force re-download even if cached

        Returns:
            Path to the local cached file

        Raises:
            RuntimeError: If download fails
        """
        async with self._lock:
            # Check cache
            entry = self._entries.get(url)

            if entry and not force_refresh and not self._is_expired(entry):
                # Cache hit
                local_path = Path(entry.local_path)
                if local_path.exists():
                    # Update access time
                    entry.last_accessed_at = time.time()
                    entry.access_count += 1
                    self._hit_count += 1
                    self._save_index()
                    return local_path

            # Cache miss - need to download
            self._miss_count += 1

            # Check if cleanup needed before download
            if self._current_size() > self.max_size_bytes * self.cleanup_threshold:
                self._evict_lru_internal(
                    target_free_bytes=int(self.max_size_bytes * 0.2)
                )

            # Download
            local_path = await self._download(url)
            return local_path

    async def _download(self, url: str) -> Path:
        """Download an asset and cache it."""
        logger.info(f"Downloading asset: {url}")

        async with httpx.AsyncClient(timeout=300.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            data = response.content

        # Generate paths and hashes
        content_hash = self._content_hash(data)
        local_path = self._get_cache_path(url)

        # Check for duplicate content (deduplication)
        for existing_url, existing_entry in self._entries.items():
            if existing_entry.content_hash == content_hash:
                # Reuse existing file
                existing_path = Path(existing_entry.local_path)
                if existing_path.exists():
                    # Create new entry pointing to same logical content
                    self._entries[url] = CacheEntry(
                        url=url,
                        local_path=str(existing_path),
                        content_hash=content_hash,
                        size_bytes=len(data),
                        created_at=time.time(),
                        last_accessed_at=time.time(),
                        access_count=1,
                    )
                    self._save_index()
                    logger.debug(f"Deduplicated: {url} -> {existing_path}")
                    return existing_path

        # Write new file
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(data)

        # Create cache entry
        self._entries[url] = CacheEntry(
            url=url,
            local_path=str(local_path),
            content_hash=content_hash,
            size_bytes=len(data),
            created_at=time.time(),
            last_accessed_at=time.time(),
            access_count=1,
        )

        self._save_index()
        logger.info(f"Cached asset: {url} -> {local_path} ({len(data)} bytes)")
        return local_path

    def _evict_lru_internal(self, target_free_bytes: int) -> int:
        """Evict least recently used entries to free space."""
        current_size = self._current_size()
        target_size = self.max_size_bytes - target_free_bytes

        if current_size <= target_size:
            return 0

        # Sort entries by last access time (oldest first)
        sorted_entries = sorted(
            self._entries.items(),
            key=lambda x: x[1].last_accessed_at,
        )

        freed_bytes = 0
        evicted_count = 0

        for url, entry in sorted_entries:
            if current_size - freed_bytes <= target_size:
                break

            # Delete file
            try:
                path = Path(entry.local_path)
                if path.exists():
                    path.unlink()
            except Exception as e:
                logger.warning(f"Failed to delete cached file: {e}")

            # Remove from index
            del self._entries[url]
            freed_bytes += entry.size_bytes
            evicted_count += 1
            self._eviction_count += 1

        if evicted_count > 0:
            self._save_index()
            logger.info(
                f"Evicted {evicted_count} entries, freed {freed_bytes / (1024*1024):.1f}MB"
            )

        return evicted_count

    def evict_lru(self, target_free_mb: float = 500) -> int:
        """
        Evict least recently used entries to free space.

        Args:
            target_free_mb: Target amount of space to free in MB

        Returns:
            Number of entries evicted
        """
        target_free_bytes = int(target_free_mb * 1024 * 1024)
        return self._evict_lru_internal(target_free_bytes)

    def evict_expired(self) -> int:
        """
        Evict all expired entries.

        Returns:
            Number of entries evicted
        """
        expired_urls = [
            url for url, entry in self._entries.items()
            if self._is_expired(entry)
        ]

        for url in expired_urls:
            entry = self._entries[url]
            try:
                path = Path(entry.local_path)
                if path.exists():
                    path.unlink()
            except Exception as e:
                logger.warning(f"Failed to delete expired file: {e}")

            del self._entries[url]
            self._eviction_count += 1

        if expired_urls:
            self._save_index()
            logger.info(f"Evicted {len(expired_urls)} expired entries")

        return len(expired_urls)

    def contains(self, url: str) -> bool:
        """Check if URL is cached (and not expired)."""
        entry = self._entries.get(url)
        if not entry:
            return False
        if self._is_expired(entry):
            return False
        return Path(entry.local_path).exists()

    def invalidate(self, url: str) -> bool:
        """
        Invalidate (remove) a cached entry.

        Args:
            url: URL to invalidate

        Returns:
            True if entry was removed, False if not found
        """
        entry = self._entries.pop(url, None)
        if not entry:
            return False

        try:
            path = Path(entry.local_path)
            if path.exists():
                path.unlink()
        except Exception as e:
            logger.warning(f"Failed to delete invalidated file: {e}")

        self._save_index()
        return True

    def clear(self) -> int:
        """
        Clear all cached entries.

        Returns:
            Number of entries cleared
        """
        count = len(self._entries)

        # Delete all cached files
        if self.assets_dir.exists():
            shutil.rmtree(self.assets_dir)
            self.assets_dir.mkdir()

        # Clear index
        self._entries = {}
        self._save_index()

        logger.info(f"Cleared {count} cache entries")
        return count

    def get_stats(self) -> dict[str, Any]:
        """Get cache statistics."""
        stats = CacheStats(
            total_entries=len(self._entries),
            total_size_bytes=self._current_size(),
            max_size_bytes=self.max_size_bytes,
            hit_count=self._hit_count,
            miss_count=self._miss_count,
            eviction_count=self._eviction_count,
        )

        return {
            "total_entries": stats.total_entries,
            "size_mb": stats.size_mb,
            "max_size_mb": stats.max_size_mb,
            "usage_percent": stats.usage_percent,
            "hit_count": stats.hit_count,
            "miss_count": stats.miss_count,
            "hit_rate": stats.hit_rate,
            "eviction_count": stats.eviction_count,
            "cache_dir": str(self.cache_dir),
        }

    def get_entry(self, url: str) -> CacheEntry | None:
        """Get cache entry for a URL (if exists)."""
        return self._entries.get(url)

    def list_entries(self) -> list[CacheEntry]:
        """List all cache entries."""
        return list(self._entries.values())


# ==================== Convenience Factory ====================


def create_asset_cache(
    cache_dir: Path | None = None,
    max_size_gb: float = DEFAULT_MAX_SIZE_GB,
    ttl_days: int = DEFAULT_TTL_DAYS,
) -> AssetCache:
    """
    Create an asset cache with default configuration.

    Args:
        cache_dir: Cache directory (default: ~/.cyntra/cache)
        max_size_gb: Maximum size in GB
        ttl_days: Time-to-live in days

    Returns:
        Configured AssetCache instance
    """
    if cache_dir is None:
        cache_dir = Path.home() / ".cyntra" / "cache"

    # Check for environment overrides
    if env_dir := os.environ.get("CYNTRA_CACHE_DIR"):
        cache_dir = Path(env_dir)
    if env_size := os.environ.get("CYNTRA_CACHE_MAX_SIZE_GB"):
        max_size_gb = float(env_size)
    if env_ttl := os.environ.get("CYNTRA_CACHE_TTL_DAYS"):
        ttl_days = int(env_ttl)

    return AssetCache(
        cache_dir=cache_dir,
        max_size_gb=max_size_gb,
        ttl_days=ttl_days,
    )
