"""Fab asset publish spine - re-exports from canonical location."""

from cyntra.fab.domain.publishing.publish_asset import (
    main,
)

__all__ = [
    "main",
]

if __name__ == "__main__":
    raise SystemExit(main())
