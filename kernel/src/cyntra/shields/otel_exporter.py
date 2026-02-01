"""Compatibility shim for `cyntra.shields.otel_exporter`.

Canonical implementation lives in `cyntra.trust.shields.otel_exporter`.
"""

# Re-export everything so tests/monkeypatching can target
# `cyntra.shields.otel_exporter.request.urlopen`, etc.
from cyntra.trust.shields.otel_exporter import *  # noqa: F403
