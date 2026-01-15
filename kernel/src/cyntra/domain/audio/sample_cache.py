"""
Sample Cache - LRU cache with SQLite index for audio samples.

Features:
- SQLite-indexed sample storage
- LRU eviction based on access time
- Tag-based local search
- Size-limited cache management
- Metadata storage
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterator


# =============================================================================
# Data Structures
# =============================================================================


@dataclass
class CachedSample:
    """Represents a cached audio sample."""

    id: str
    source: str  # 'freesound', 'local', 'generated'
    path: Path
    tags: list[str]
    duration_ms: int
    sample_rate: int
    channels: int
    size_bytes: int
    last_accessed: float  # Unix timestamp
    created_at: float
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for storage."""
        return {
            "id": self.id,
            "source": self.source,
            "path": str(self.path),
            "tags": self.tags,
            "duration_ms": self.duration_ms,
            "sample_rate": self.sample_rate,
            "channels": self.channels,
            "size_bytes": self.size_bytes,
            "last_accessed": self.last_accessed,
            "created_at": self.created_at,
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CachedSample:
        """Create from dictionary."""
        return cls(
            id=data["id"],
            source=data["source"],
            path=Path(data["path"]),
            tags=data.get("tags", []),
            duration_ms=data.get("duration_ms", 0),
            sample_rate=data.get("sample_rate", 44100),
            channels=data.get("channels", 1),
            size_bytes=data.get("size_bytes", 0),
            last_accessed=data.get("last_accessed", time.time()),
            created_at=data.get("created_at", time.time()),
            metadata=data.get("metadata", {}),
        )


# =============================================================================
# Sample Cache
# =============================================================================


class SampleCache:
    """
    LRU cache for audio samples with SQLite index.

    Usage:
        cache = SampleCache(Path(".cyntra/audio_cache"), max_size_mb=500)
        cache.put("footstep_01", Path("audio.wav"), {"source": "freesound"})
        sample = cache.get("footstep_01")
        results = cache.search_local(tags=["footstep", "concrete"])
    """

    SCHEMA_VERSION = 1

    def __init__(
        self,
        cache_dir: Path,
        max_size_mb: int = 500,
        db_name: str = "index.db",
    ):
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.max_size_bytes = max_size_mb * 1024 * 1024
        self.db_path = self.cache_dir / db_name
        self._conn: sqlite3.Connection | None = None
        self._init_db()

    def _get_conn(self) -> sqlite3.Connection:
        """Get database connection."""
        if self._conn is None:
            self._conn = sqlite3.connect(str(self.db_path))
            self._conn.row_factory = sqlite3.Row
        return self._conn

    def _init_db(self) -> None:
        """Initialize database schema."""
        conn = self._get_conn()
        cursor = conn.cursor()

        # Check schema version
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_info (
                key TEXT PRIMARY KEY,
                value TEXT
            )
            """
        )

        cursor.execute(
            "SELECT value FROM schema_info WHERE key = 'version'"
        )
        row = cursor.fetchone()
        current_version = int(row["value"]) if row else 0

        if current_version < self.SCHEMA_VERSION:
            # Create/migrate schema
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS samples (
                    id TEXT PRIMARY KEY,
                    source TEXT NOT NULL,
                    path TEXT NOT NULL,
                    tags TEXT NOT NULL,
                    duration_ms INTEGER,
                    sample_rate INTEGER,
                    channels INTEGER,
                    size_bytes INTEGER,
                    last_accessed REAL,
                    created_at REAL,
                    metadata TEXT
                )
                """
            )

            cursor.execute(
                "CREATE INDEX IF NOT EXISTS idx_tags ON samples(tags)"
            )
            cursor.execute(
                "CREATE INDEX IF NOT EXISTS idx_source ON samples(source)"
            )
            cursor.execute(
                "CREATE INDEX IF NOT EXISTS idx_last_accessed ON samples(last_accessed)"
            )

            cursor.execute(
                "INSERT OR REPLACE INTO schema_info (key, value) VALUES ('version', ?)",
                (str(self.SCHEMA_VERSION),),
            )

            conn.commit()

    def close(self) -> None:
        """Close database connection."""
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def get(self, key: str) -> CachedSample | None:
        """
        Get a sample from cache.

        Args:
            key: Sample ID

        Returns:
            CachedSample if found and file exists, None otherwise
        """
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM samples WHERE id = ?", (key,))
        row = cursor.fetchone()

        if row is None:
            return None

        sample = CachedSample(
            id=row["id"],
            source=row["source"],
            path=Path(row["path"]),
            tags=json.loads(row["tags"]),
            duration_ms=row["duration_ms"],
            sample_rate=row["sample_rate"],
            channels=row["channels"],
            size_bytes=row["size_bytes"],
            last_accessed=row["last_accessed"],
            created_at=row["created_at"],
            metadata=json.loads(row["metadata"]) if row["metadata"] else {},
        )

        # Check if file still exists
        if not sample.path.exists():
            # Remove from index
            cursor.execute("DELETE FROM samples WHERE id = ?", (key,))
            conn.commit()
            return None

        # Update last accessed time
        now = time.time()
        cursor.execute(
            "UPDATE samples SET last_accessed = ? WHERE id = ?",
            (now, key),
        )
        conn.commit()

        sample.last_accessed = now
        return sample

    def put(
        self,
        key: str,
        audio_path: Path,
        metadata: dict[str, Any] | None = None,
        tags: list[str] | None = None,
        source: str = "local",
        duration_ms: int = 0,
        sample_rate: int = 44100,
        channels: int = 1,
    ) -> CachedSample:
        """
        Add a sample to the cache.

        Args:
            key: Unique identifier
            audio_path: Path to audio file (will be copied to cache)
            metadata: Optional metadata dict
            tags: Optional tags for searching
            source: Source identifier (freesound, local, generated)
            duration_ms: Duration in milliseconds
            sample_rate: Sample rate
            channels: Number of channels

        Returns:
            The cached sample
        """
        # Copy file to cache directory
        cache_path = self.cache_dir / f"{key}{audio_path.suffix}"

        if audio_path != cache_path:
            shutil.copy2(audio_path, cache_path)

        size_bytes = cache_path.stat().st_size
        now = time.time()

        sample = CachedSample(
            id=key,
            source=source,
            path=cache_path,
            tags=tags or [],
            duration_ms=duration_ms,
            sample_rate=sample_rate,
            channels=channels,
            size_bytes=size_bytes,
            last_accessed=now,
            created_at=now,
            metadata=metadata or {},
        )

        # Insert into database
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute(
            """
            INSERT OR REPLACE INTO samples
            (id, source, path, tags, duration_ms, sample_rate, channels,
             size_bytes, last_accessed, created_at, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sample.id,
                sample.source,
                str(sample.path),
                json.dumps(sample.tags),
                sample.duration_ms,
                sample.sample_rate,
                sample.channels,
                sample.size_bytes,
                sample.last_accessed,
                sample.created_at,
                json.dumps(sample.metadata),
            ),
        )

        conn.commit()

        # Check if we need to evict
        self._maybe_evict()

        return sample

    def remove(self, key: str) -> bool:
        """
        Remove a sample from cache.

        Args:
            key: Sample ID

        Returns:
            True if removed, False if not found
        """
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT path FROM samples WHERE id = ?", (key,))
        row = cursor.fetchone()

        if row is None:
            return False

        # Delete file
        path = Path(row["path"])
        if path.exists():
            path.unlink()

        # Delete from index
        cursor.execute("DELETE FROM samples WHERE id = ?", (key,))
        conn.commit()

        return True

    def search_local(
        self,
        tags: list[str] | None = None,
        source: str | None = None,
        min_duration_ms: int | None = None,
        max_duration_ms: int | None = None,
        limit: int = 50,
    ) -> list[CachedSample]:
        """
        Search for samples in the local cache.

        Args:
            tags: Tags to search for (any match)
            source: Filter by source
            min_duration_ms: Minimum duration
            max_duration_ms: Maximum duration
            limit: Maximum results

        Returns:
            List of matching samples
        """
        conn = self._get_conn()
        cursor = conn.cursor()

        query = "SELECT * FROM samples WHERE 1=1"
        params: list[Any] = []

        if tags:
            # Search for any matching tag
            tag_conditions = []
            for tag in tags:
                tag_conditions.append("tags LIKE ?")
                params.append(f'%"{tag}"%')
            query += f" AND ({' OR '.join(tag_conditions)})"

        if source:
            query += " AND source = ?"
            params.append(source)

        if min_duration_ms is not None:
            query += " AND duration_ms >= ?"
            params.append(min_duration_ms)

        if max_duration_ms is not None:
            query += " AND duration_ms <= ?"
            params.append(max_duration_ms)

        query += " ORDER BY last_accessed DESC LIMIT ?"
        params.append(limit)

        cursor.execute(query, params)
        rows = cursor.fetchall()

        samples = []
        for row in rows:
            path = Path(row["path"])
            if path.exists():
                samples.append(
                    CachedSample(
                        id=row["id"],
                        source=row["source"],
                        path=path,
                        tags=json.loads(row["tags"]),
                        duration_ms=row["duration_ms"],
                        sample_rate=row["sample_rate"],
                        channels=row["channels"],
                        size_bytes=row["size_bytes"],
                        last_accessed=row["last_accessed"],
                        created_at=row["created_at"],
                        metadata=json.loads(row["metadata"]) if row["metadata"] else {},
                    )
                )

        return samples

    def get_total_size(self) -> int:
        """Get total size of cached files in bytes."""
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT COALESCE(SUM(size_bytes), 0) as total FROM samples")
        row = cursor.fetchone()

        return row["total"]

    def get_count(self) -> int:
        """Get number of cached samples."""
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT COUNT(*) as count FROM samples")
        row = cursor.fetchone()

        return row["count"]

    def iter_all(self) -> Iterator[CachedSample]:
        """Iterate over all cached samples."""
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM samples ORDER BY last_accessed DESC")

        for row in cursor.fetchall():
            path = Path(row["path"])
            if path.exists():
                yield CachedSample(
                    id=row["id"],
                    source=row["source"],
                    path=path,
                    tags=json.loads(row["tags"]),
                    duration_ms=row["duration_ms"],
                    sample_rate=row["sample_rate"],
                    channels=row["channels"],
                    size_bytes=row["size_bytes"],
                    last_accessed=row["last_accessed"],
                    created_at=row["created_at"],
                    metadata=json.loads(row["metadata"]) if row["metadata"] else {},
                )

    def _maybe_evict(self) -> int:
        """
        Evict least recently used samples if cache is over size limit.

        Returns:
            Number of samples evicted
        """
        total_size = self.get_total_size()
        if total_size <= self.max_size_bytes:
            return 0

        target_size = int(self.max_size_bytes * 0.8)  # Evict to 80% of max
        return self.evict_lru(target_size)

    def evict_lru(self, target_size_bytes: int) -> int:
        """
        Evict least recently used samples until under target size.

        Args:
            target_size_bytes: Target total size

        Returns:
            Number of samples evicted
        """
        conn = self._get_conn()
        cursor = conn.cursor()

        evicted = 0
        current_size = self.get_total_size()

        # Get samples ordered by last access (oldest first)
        cursor.execute(
            "SELECT id, path, size_bytes FROM samples ORDER BY last_accessed ASC"
        )

        for row in cursor.fetchall():
            if current_size <= target_size_bytes:
                break

            # Delete file
            path = Path(row["path"])
            if path.exists():
                path.unlink()

            # Delete from index
            cursor.execute("DELETE FROM samples WHERE id = ?", (row["id"],))

            current_size -= row["size_bytes"]
            evicted += 1

        conn.commit()
        return evicted

    def clear(self) -> int:
        """
        Clear all cached samples.

        Returns:
            Number of samples cleared
        """
        count = self.get_count()

        # Delete all files
        for sample in self.iter_all():
            if sample.path.exists():
                sample.path.unlink()

        # Clear database
        conn = self._get_conn()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM samples")
        conn.commit()

        return count

    def vacuum(self) -> int:
        """
        Remove orphaned entries (files that no longer exist).

        Returns:
            Number of orphaned entries removed
        """
        conn = self._get_conn()
        cursor = conn.cursor()

        cursor.execute("SELECT id, path FROM samples")

        orphaned = []
        for row in cursor.fetchall():
            if not Path(row["path"]).exists():
                orphaned.append(row["id"])

        for sample_id in orphaned:
            cursor.execute("DELETE FROM samples WHERE id = ?", (sample_id,))

        conn.commit()

        # SQLite vacuum
        cursor.execute("VACUUM")

        return len(orphaned)

    def get_stats(self) -> dict[str, Any]:
        """Get cache statistics."""
        return {
            "total_samples": self.get_count(),
            "total_size_bytes": self.get_total_size(),
            "total_size_mb": self.get_total_size() / (1024 * 1024),
            "max_size_mb": self.max_size_bytes / (1024 * 1024),
            "usage_percent": (self.get_total_size() / self.max_size_bytes * 100)
            if self.max_size_bytes > 0
            else 0,
            "cache_dir": str(self.cache_dir),
        }
