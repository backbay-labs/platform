"""
API Key Authentication for Cyntra HTTP API.

Keys are stored as SHA-256 hashes in .cyntra/api_keys.json.
Raw keys are never stored - only returned once on generation.
"""

from __future__ import annotations

import hashlib
import json
import secrets
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

security = HTTPBearer(auto_error=False)


class APIKeyManager:
    """
    Manages API keys for kernel access.

    Keys are stored as SHA-256 hashes, never in plaintext.
    Each key has a name, scopes, and creation timestamp.
    """

    def __init__(self, keys_file: Path | None = None) -> None:
        self.keys_file = keys_file or Path(".cyntra/api_keys.json")
        self._keys: dict[str, dict[str, Any]] = {}
        self._load_keys()

    def _load_keys(self) -> None:
        """Load API keys from file."""
        if self.keys_file.exists():
            try:
                self._keys = json.loads(self.keys_file.read_text())
            except (json.JSONDecodeError, OSError):
                self._keys = {}

    def _save_keys(self) -> None:
        """Save API keys to file."""
        self.keys_file.parent.mkdir(parents=True, exist_ok=True)
        self.keys_file.write_text(json.dumps(self._keys, indent=2))

    @staticmethod
    def _hash_key(key: str) -> str:
        """Hash an API key using SHA-256."""
        return hashlib.sha256(key.encode()).hexdigest()

    def generate_key(
        self,
        name: str,
        scopes: list[str] | None = None,
    ) -> str:
        """
        Generate a new API key.

        Args:
            name: Human-readable name for the key (e.g., "claude-code", "chatgpt")
            scopes: Permission scopes (default: ["read", "write", "dispatch"])

        Returns:
            The raw API key (store securely - cannot be retrieved later)
        """
        key = f"cyntra_{secrets.token_urlsafe(32)}"
        key_hash = self._hash_key(key)

        self._keys[key_hash] = {
            "name": name,
            "scopes": scopes or ["read", "write", "dispatch"],
            "created": datetime.now(UTC).isoformat(),
        }
        self._save_keys()

        return key

    def validate_key(self, key: str) -> dict[str, Any] | None:
        """
        Validate an API key and return its metadata.

        Args:
            key: The raw API key to validate

        Returns:
            Key metadata dict if valid, None if invalid
        """
        key_hash = self._hash_key(key)
        return self._keys.get(key_hash)

    def revoke_key(self, name: str) -> bool:
        """
        Revoke an API key by name.

        Args:
            name: The name of the key to revoke

        Returns:
            True if key was found and revoked, False otherwise
        """
        # Find key by name
        to_remove = None
        for key_hash, metadata in self._keys.items():
            if metadata.get("name") == name:
                to_remove = key_hash
                break

        if to_remove:
            del self._keys[to_remove]
            self._save_keys()
            return True
        return False

    def list_keys(self) -> list[dict[str, Any]]:
        """
        List all registered API keys (without the actual key values).

        Returns:
            List of key metadata dicts
        """
        return [
            {"hash_prefix": key_hash[:8], **metadata}
            for key_hash, metadata in self._keys.items()
        ]

    def has_scope(self, key_metadata: dict[str, Any], scope: str) -> bool:
        """Check if a key has a specific scope."""
        return scope in key_metadata.get("scopes", [])


# Global manager instance (lazy initialization)
_manager: APIKeyManager | None = None


def get_manager() -> APIKeyManager:
    """Get or create the global API key manager."""
    global _manager
    if _manager is None:
        _manager = APIKeyManager()
    return _manager


async def verify_api_key(
    credentials: HTTPAuthorizationCredentials | None = Security(security),
) -> dict[str, Any]:
    """
    FastAPI dependency to verify API key from Authorization header.

    Usage:
        @router.get("/endpoint")
        async def endpoint(key_data: dict = Depends(verify_api_key)):
            ...

    Raises:
        HTTPException: 401 if key is missing or invalid
    """
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Missing Authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    manager = get_manager()
    key_data = manager.validate_key(credentials.credentials)

    if not key_data:
        raise HTTPException(
            status_code=401,
            detail="Invalid API key",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return key_data


def require_scope(scope: str):
    """
    Factory for scope-checking dependency.

    Usage:
        @router.post("/dispatch")
        async def dispatch(
            key_data: dict = Depends(verify_api_key),
            _: None = Depends(require_scope("dispatch")),
        ):
            ...
    """
    async def check_scope(
        key_data: dict[str, Any] = Security(verify_api_key),
    ) -> None:
        manager = get_manager()
        if not manager.has_scope(key_data, scope):
            raise HTTPException(
                status_code=403,
                detail=f"API key does not have '{scope}' scope",
            )

    return check_scope
