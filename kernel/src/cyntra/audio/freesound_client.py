"""
Freesound API Client - Search and download samples from Freesound.org.

Features:
- Async/sync search with filters
- Sample download with caching
- Similar sound discovery
- License-aware filtering
- Rate limiting
"""

from __future__ import annotations

import asyncio
import hashlib
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

try:
    import httpx

    HTTPX_AVAILABLE = True
except ImportError:
    HTTPX_AVAILABLE = False


# =============================================================================
# Data Structures
# =============================================================================


@dataclass
class FreesoundConfig:
    """Configuration for Freesound API client."""

    api_key: str | None = None
    cache_dir: Path | str = field(default_factory=lambda: Path(".cyntra/audio_cache"))
    max_cache_size_mb: int = 500
    rate_limit_requests_per_minute: int = 60
    preferred_formats: list[str] = field(
        default_factory=lambda: ["wav", "flac", "ogg", "mp3"]
    )
    max_duration_seconds: int = 60
    allowed_licenses: list[str] = field(
        default_factory=lambda: [
            "Attribution",
            "Attribution NonCommercial",
            "Creative Commons 0",
        ]
    )

    def __post_init__(self):
        if self.api_key is None:
            self.api_key = os.getenv("FREESOUND_API_KEY")
        # Ensure cache_dir is a Path
        if isinstance(self.cache_dir, str):
            self.cache_dir = Path(self.cache_dir)


@dataclass
class SoundResult:
    """Result from Freesound search."""

    id: int
    name: str
    description: str
    duration: float  # seconds
    sample_rate: int
    channels: int
    bitrate: int
    filesize: int
    download_url: str | None
    preview_url: str | None
    tags: list[str]
    license: str
    username: str
    avg_rating: float
    num_downloads: int
    created: str
    pack_id: int | None = None
    geotag: dict | None = None

    @classmethod
    def from_api_response(cls, data: dict) -> SoundResult:
        """Create from Freesound API response."""
        return cls(
            id=data["id"],
            name=data.get("name", ""),
            description=data.get("description", ""),
            duration=data.get("duration", 0.0),
            sample_rate=data.get("samplerate", 44100),
            channels=data.get("channels", 1),
            bitrate=data.get("bitrate", 0),
            filesize=data.get("filesize", 0),
            download_url=data.get("download"),
            preview_url=data.get("previews", {}).get("preview-hq-mp3"),
            tags=data.get("tags", []),
            license=data.get("license", ""),
            username=data.get("username", ""),
            avg_rating=data.get("avg_rating", 0.0),
            num_downloads=data.get("num_downloads", 0),
            created=data.get("created", ""),
            pack_id=data.get("pack"),
            geotag=data.get("geotag"),
        )


@dataclass
class SearchFilters:
    """Filters for Freesound search."""

    min_duration: float | None = None
    max_duration: float | None = None
    min_sample_rate: int | None = None
    channels: int | None = None  # 1 for mono, 2 for stereo
    tags: list[str] | None = None
    license: str | None = None  # Filter by specific license
    pack_id: int | None = None
    group_by_pack: bool = False

    def to_filter_string(self) -> str:
        """Convert to Freesound filter query string."""
        parts = []

        if self.min_duration is not None:
            parts.append(f"duration:[{self.min_duration} TO *]")
        if self.max_duration is not None:
            parts.append(f"duration:[* TO {self.max_duration}]")
        if self.min_sample_rate is not None:
            parts.append(f"samplerate:[{self.min_sample_rate} TO *]")
        if self.channels is not None:
            parts.append(f"channels:{self.channels}")
        if self.tags:
            for tag in self.tags:
                parts.append(f'tag:"{tag}"')
        if self.license:
            parts.append(f'license:"{self.license}"')
        if self.pack_id is not None:
            parts.append(f"pack:{self.pack_id}")

        return " ".join(parts)


# =============================================================================
# Rate Limiter
# =============================================================================


class RateLimiter:
    """Simple rate limiter for API requests."""

    def __init__(self, max_requests: int, time_window: float = 60.0):
        self.max_requests = max_requests
        self.time_window = time_window
        self.requests: list[float] = []

    def acquire(self) -> float:
        """Acquire permission to make a request. Returns wait time if needed."""
        now = time.time()

        # Remove old requests outside the time window
        self.requests = [t for t in self.requests if now - t < self.time_window]

        if len(self.requests) >= self.max_requests:
            # Calculate wait time
            oldest = min(self.requests)
            wait_time = self.time_window - (now - oldest) + 0.1
            return max(0, wait_time)

        self.requests.append(now)
        return 0.0

    async def acquire_async(self) -> None:
        """Async version that waits if rate limited."""
        wait_time = self.acquire()
        if wait_time > 0:
            await asyncio.sleep(wait_time)


# =============================================================================
# Freesound Client
# =============================================================================


class FreesoundClient:
    """
    Client for Freesound.org API.

    Usage:
        client = FreesoundClient(FreesoundConfig(api_key="xxx"))
        results = await client.search("footstep concrete")
        audio_path = await client.download(results[0].id)
    """

    BASE_URL = "https://freesound.org/apiv2"

    def __init__(self, config: FreesoundConfig | None = None):
        self.config = config or FreesoundConfig()
        self.config.cache_dir.mkdir(parents=True, exist_ok=True)
        self._rate_limiter = RateLimiter(
            max_requests=self.config.rate_limit_requests_per_minute
        )
        self._client: httpx.AsyncClient | None = None

    def is_available(self) -> bool:
        """Check if Freesound API is configured."""
        return self.config.api_key is not None and HTTPX_AVAILABLE

    async def _get_client(self) -> httpx.AsyncClient:
        """Get or create async HTTP client."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=60)
        return self._client

    async def close(self) -> None:
        """Close the HTTP client."""
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    def _get_headers(self) -> dict[str, str]:
        """Get API request headers."""
        return {"Authorization": f"Token {self.config.api_key}"}

    async def search(
        self,
        query: str,
        filters: SearchFilters | None = None,
        sort: str = "score",  # score, duration_desc, duration_asc, downloads_desc, etc.
        page: int = 1,
        page_size: int = 15,
        fields: str = "id,name,description,duration,samplerate,channels,bitrate,filesize,previews,download,tags,license,username,avg_rating,num_downloads,created",
    ) -> list[SoundResult]:
        """
        Search for sounds on Freesound.

        Args:
            query: Search query text
            filters: Optional search filters
            sort: Sort order
            page: Page number (1-indexed)
            page_size: Results per page (max 150)
            fields: Comma-separated fields to return

        Returns:
            List of matching sounds
        """
        if not self.is_available():
            raise RuntimeError("Freesound API not configured")

        await self._rate_limiter.acquire_async()

        client = await self._get_client()

        params: dict[str, Any] = {
            "query": query,
            "sort": sort,
            "page": page,
            "page_size": min(page_size, 150),
            "fields": fields,
        }

        if filters:
            filter_str = filters.to_filter_string()
            if filter_str:
                params["filter"] = filter_str
            if filters.group_by_pack:
                params["group_by_pack"] = 1

        response = await client.get(
            f"{self.BASE_URL}/search/text/",
            headers=self._get_headers(),
            params=params,
        )

        if response.status_code != 200:
            raise RuntimeError(
                f"Freesound search failed: {response.status_code} - {response.text}"
            )

        data = response.json()
        results = []

        for item in data.get("results", []):
            try:
                result = SoundResult.from_api_response(item)
                # Filter by allowed licenses
                if any(
                    lic.lower() in result.license.lower()
                    for lic in self.config.allowed_licenses
                ):
                    results.append(result)
            except Exception:
                continue

        return results

    async def get_sound(self, sound_id: int) -> SoundResult:
        """Get detailed info for a specific sound."""
        if not self.is_available():
            raise RuntimeError("Freesound API not configured")

        await self._rate_limiter.acquire_async()

        client = await self._get_client()

        response = await client.get(
            f"{self.BASE_URL}/sounds/{sound_id}/",
            headers=self._get_headers(),
        )

        if response.status_code != 200:
            raise RuntimeError(
                f"Failed to get sound {sound_id}: {response.status_code}"
            )

        return SoundResult.from_api_response(response.json())

    async def get_similar(
        self,
        sound_id: int,
        page_size: int = 15,
    ) -> list[SoundResult]:
        """Get sounds similar to a given sound."""
        if not self.is_available():
            raise RuntimeError("Freesound API not configured")

        await self._rate_limiter.acquire_async()

        client = await self._get_client()

        response = await client.get(
            f"{self.BASE_URL}/sounds/{sound_id}/similar/",
            headers=self._get_headers(),
            params={"page_size": page_size},
        )

        if response.status_code != 200:
            raise RuntimeError(
                f"Failed to get similar sounds: {response.status_code}"
            )

        data = response.json()
        return [SoundResult.from_api_response(item) for item in data.get("results", [])]

    async def download(
        self,
        sound_id: int,
        output_path: Path | None = None,
        use_preview: bool = False,
    ) -> Path:
        """
        Download a sound from Freesound.

        Args:
            sound_id: Freesound sound ID
            output_path: Custom output path (uses cache if None)
            use_preview: Download preview instead of full quality

        Returns:
            Path to downloaded audio file
        """
        if not self.is_available():
            raise RuntimeError("Freesound API not configured")

        # Check cache first
        cache_path = self.get_cached(sound_id)
        if cache_path is not None:
            if output_path is not None:
                import shutil

                shutil.copy2(cache_path, output_path)
                return output_path
            return cache_path

        await self._rate_limiter.acquire_async()

        # Get sound info
        sound = await self.get_sound(sound_id)

        # Determine download URL
        if use_preview:
            download_url = sound.preview_url
            ext = ".mp3"
        else:
            download_url = sound.download_url
            # Determine extension from original
            ext = Path(sound.name).suffix or ".wav"

        if not download_url:
            raise RuntimeError(f"No download URL for sound {sound_id}")

        # Download
        client = await self._get_client()

        response = await client.get(
            download_url,
            headers=self._get_headers(),
            follow_redirects=True,
        )

        if response.status_code != 200:
            raise RuntimeError(
                f"Failed to download sound {sound_id}: {response.status_code}"
            )

        # Save to cache
        if output_path is None:
            output_path = self.config.cache_dir / f"{sound_id}{ext}"

        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(response.content)

        return output_path

    def get_cached(self, sound_id: int) -> Path | None:
        """Get path to cached sound if it exists."""
        for ext in self.config.preferred_formats:
            cache_path = self.config.cache_dir / f"{sound_id}.{ext}"
            if cache_path.exists():
                return cache_path
        return None

    async def search_and_download(
        self,
        query: str,
        filters: SearchFilters | None = None,
        max_results: int = 5,
    ) -> list[tuple[SoundResult, Path]]:
        """
        Search for sounds and download the top results.

        Args:
            query: Search query
            filters: Optional filters
            max_results: Maximum number of sounds to download

        Returns:
            List of (sound info, path) tuples
        """
        results = await self.search(query, filters, page_size=max_results)

        downloads = []
        for sound in results[:max_results]:
            try:
                path = await self.download(sound.id)
                downloads.append((sound, path))
            except Exception:
                continue

        return downloads

    # Sync wrappers for convenience

    def search_sync(
        self,
        query: str,
        filters: SearchFilters | None = None,
        **kwargs,
    ) -> list[SoundResult]:
        """Synchronous search wrapper."""
        return asyncio.run(self.search(query, filters, **kwargs))

    def download_sync(
        self,
        sound_id: int,
        output_path: Path | None = None,
        use_preview: bool = False,
    ) -> Path:
        """Synchronous download wrapper."""
        return asyncio.run(self.download(sound_id, output_path, use_preview))


# =============================================================================
# Convenience Functions
# =============================================================================


def search_freesound(
    query: str,
    max_duration: float | None = None,
    tags: list[str] | None = None,
    max_results: int = 10,
) -> list[SoundResult]:
    """
    Quick synchronous search for sounds.

    Args:
        query: Search query
        max_duration: Maximum duration in seconds
        tags: Tags to filter by
        max_results: Maximum results

    Returns:
        List of matching sounds
    """
    client = FreesoundClient()
    if not client.is_available():
        return []

    filters = SearchFilters(
        max_duration=max_duration,
        tags=tags,
    )

    return client.search_sync(query, filters, page_size=max_results)


def download_sound(sound_id: int, output_path: Path | None = None) -> Path | None:
    """
    Quick synchronous download.

    Args:
        sound_id: Freesound sound ID
        output_path: Output path (uses cache if None)

    Returns:
        Path to downloaded file or None if failed
    """
    client = FreesoundClient()
    if not client.is_available():
        return None

    try:
        return client.download_sync(sound_id, output_path)
    except Exception:
        return None
