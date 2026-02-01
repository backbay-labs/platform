"""
CLI package - Command-line interface for Cyntra.

Provides the main CLI entry point and command groups.

Usage:
    cyntra --help
    cyntra run --once
    cyntra status

The CLI is organized into command groups:
    - Kernel: run, status, workcells, history
    - Trust: trust finalize, trust verify
    - Skills: skills ls, skills run, skills test
    - Fab: world build, gate, render
    - Evolve: evolve run, evolve loop
    - Bench: bench run, bench list
    - Admin: keys, init, config
"""

from cyntra.infra.cli.main import main

__all__ = ["main"]
