"""
Cyntra CLI - Thin wrapper for backwards compatibility.

The CLI implementation has moved to cyntra.infra.cli.main.
This module re-exports the main entry point for existing imports.
"""

from cyntra.infra.cli import main

__all__ = ["main"]

if __name__ == "__main__":
    main()
