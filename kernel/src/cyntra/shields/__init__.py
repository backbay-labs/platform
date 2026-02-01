"""Compatibility shims for historical import paths.

The canonical location for shields is `cyntra.trust.shields.*`.
Some older code/tests reference `cyntra.shields.*`.
"""

from cyntra.trust.shields.otel_exporter import OtelExporterShield

__all__ = ["OtelExporterShield"]
