"""
Gate registry endpoints.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from cyntra.core.gates.registry import list_gate_registry_dict
from cyntra.infra.api.server import get_config

router = APIRouter()


@router.get("/registry")
async def get_gate_registry(config=Depends(get_config)) -> dict[str, object]:
    """Return the canonical gate registry."""
    return {"gates": list_gate_registry_dict(config.repo_root)}
