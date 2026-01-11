"""
Entry point for running the UI gate as a module.

Usage:
    python -m cyntra.ui --help
    python -m cyntra.ui.gate --screenshot app.png --config ui_aesthetic_v001
"""

from .gate import main

if __name__ == "__main__":
    raise SystemExit(main())
