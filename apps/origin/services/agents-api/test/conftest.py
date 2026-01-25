from __future__ import annotations

from pathlib import Path
import sys
import types

try:
    import pydantic_settings  # noqa: F401
except ImportError:
    from pydantic import BaseModel

    stub = types.ModuleType("pydantic_settings")

    class BaseSettings(BaseModel):
        model_config = {}

    class SettingsConfigDict(dict):
        pass

    stub.BaseSettings = BaseSettings
    stub.SettingsConfigDict = SettingsConfigDict
    sys.modules["pydantic_settings"] = stub


def _ensure_repo_paths() -> None:
    repo_root = None
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "packages" / "commons-py" / "src").exists():
            repo_root = candidate
            break
    if repo_root is None:
        return

    service_root = Path(__file__).resolve().parents[1]
    paths = [
        service_root / "src",
        repo_root / "packages" / "commons-py" / "src",
        repo_root / "packages" / "agents" / "src",
    ]
    for path in paths:
        path_str = str(path)
        if path_str not in sys.path:
            sys.path.append(path_str)


_ensure_repo_paths()
