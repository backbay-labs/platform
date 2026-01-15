"""Backend services layer.

Prefer importing individual modules (e.g. :mod:`backend.services.agui_stream`)
over importing from :mod:`backend.services` directly. We keep a small set of
DB helpers available as legacy exports, but load them lazily to avoid
import-time side effects in lightweight modules/tests.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

_DB_EXPORTS = {
    "check_db_connection",
    "dispose_engine",
    "get_db_session",
    "get_engine",
    "get_session_factory",
    "session_scope",
}

if TYPE_CHECKING:
    from backend.services.db import (  # noqa: F401
        check_db_connection,
        dispose_engine,
        get_db_session,
        get_engine,
        get_session_factory,
        session_scope,
    )

__all__ = sorted(_DB_EXPORTS)


def __getattr__(name: str) -> Any:
    if name in _DB_EXPORTS:
        from backend.services import db as _db

        return getattr(_db, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def __dir__() -> list[str]:
    return sorted(set(list(globals().keys()) + list(_DB_EXPORTS)))
