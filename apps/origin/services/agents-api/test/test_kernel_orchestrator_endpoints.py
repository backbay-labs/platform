from __future__ import annotations

import importlib.util
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI

class StubKernelService:
    async def skill_run(self, **kwargs) -> dict:
        return {
            "success": True,
            "data": {"skill_id": kwargs.get("skill_id")},
        }


def _load_kernel_module():
    module_path = (
        Path(__file__).resolve().parents[1]
        / "src"
        / "backend"
        / "endpoints"
        / "kernel_orchestrator.py"
    )
    spec = importlib.util.spec_from_file_location(
        "kernel_orchestrator", module_path
    )
    kernel_orchestrator = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(kernel_orchestrator)
    return kernel_orchestrator


def _build_app() -> FastAPI:
    kernel_orchestrator = _load_kernel_module()
    app = FastAPI()
    app.include_router(kernel_orchestrator.router, prefix="/kernel")

    async def _get_stub():  # type: ignore[no-untyped-def]
        return StubKernelService()

    app.dependency_overrides[kernel_orchestrator._kernel_service_dep] = _get_stub

    return app


@pytest.mark.asyncio
async def test_kernel_orchestrator_health() -> None:
    app = _build_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://test"
    ) as client:
        response = await client.get("/kernel/health")
    await transport.aclose()

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "kernel-orchestrator"


@pytest.mark.asyncio
async def test_kernel_orchestrator_skill_run() -> None:
    app = _build_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://test"
    ) as client:
        response = await client.post(
            "/kernel/skill-run",
            json={
                "skill_id": "kernelgen-catalog-sync",
                "inputs": {"url": "file:///tmp"},
            },
        )
    await transport.aclose()

    assert response.status_code == 200
    payload = response.json()
    assert payload["result"]["success"] is True
    assert payload["result"]["data"]["skill_id"] == "kernelgen-catalog-sync"
