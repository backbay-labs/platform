"""
World Manifest Generation and Tracking.

This module re-exports from the canonical location at core/pipeline/manifest.py.
Import from here for backward compatibility.
"""

from cyntra.fab.core.pipeline.manifest import WorldManifest

__all__ = ["WorldManifest"]
