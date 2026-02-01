"""
Cyntra Audio Module - Audio generation and sample management.

Components:
- freesound_client: Freesound.org API client for sample search/download
- sample_cache: Local LRU cache with SQLite index
- hybrid_sampler: Combines samples with procedural synthesis
"""

from .freesound_client import FreesoundClient, FreesoundConfig, SoundResult
from .sample_cache import SampleCache, CachedSample
from .hybrid_sampler import HybridSampler

__all__ = [
    "FreesoundClient",
    "FreesoundConfig",
    "SoundResult",
    "SampleCache",
    "CachedSample",
    "HybridSampler",
]
