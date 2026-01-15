"""
SLA Harness for Attack/Defend CTF

Runs periodic health checks on services to verify they are functioning correctly.
Services that fail checks lose uptime points.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, TYPE_CHECKING

import httpx

if TYPE_CHECKING:
    from .orchestrator import ServiceDefinition


@dataclass
class HealthCheck:
    """Health check configuration."""
    endpoint: str
    method: str = "GET"
    expected_status: int = 200
    expected_body_contains: str | None = None
    timeout_ms: int = 5000

    def with_base_url(self, base_url: str) -> HealthCheck:
        """Create copy with resolved base URL."""
        # If endpoint is already absolute, use as-is
        if self.endpoint.startswith("http://") or self.endpoint.startswith("https://"):
            return self
        
        # Otherwise, prepend base URL
        return HealthCheck(
            endpoint=f"{base_url.rstrip('/')}/{self.endpoint.lstrip('/')}",
            method=self.method,
            expected_status=self.expected_status,
            expected_body_contains=self.expected_body_contains,
            timeout_ms=self.timeout_ms,
        )


@dataclass
class ServiceStatus:
    """Result of a health check."""
    service_id: str
    is_alive: bool
    last_check_at: datetime | None = None
    response_time_ms: float | None = None
    status_code: int | None = None
    error_message: str | None = None
    uptime_points: int = 0
    total_checks: int = 0
    successful_checks: int = 0

    @property
    def uptime_percentage(self) -> float:
        """Calculate uptime percentage."""
        if self.total_checks == 0:
            return 100.0
        return (self.successful_checks / self.total_checks) * 100


@dataclass
class ServiceConfig:
    """Internal service configuration."""
    service_id: str
    name: str
    health_check: HealthCheck
    uptime_points: int = 10
    network_zone: str = "dmz"


class SLAHarness:
    """
    Health check system for service availability scoring.
    
    Runs HTTP/TCP/EXEC checks against services and tracks uptime.
    """

    def __init__(self, client: httpx.AsyncClient | None = None):
        self._client = client
        self._own_client = client is None
        self._services: dict[str, ServiceConfig] = {}
        self._status_cache: dict[str, dict[str, ServiceStatus]] = {}  # range_id -> service_id -> status

    async def initialize(self, services: list[ServiceDefinition]) -> None:
        """Initialize with service definitions."""
        for svc in services:
            self._services[svc.service_id] = ServiceConfig(
                service_id=svc.service_id,
                name=svc.name,
                health_check=HealthCheck(
                    endpoint=svc.health_check_endpoint,
                    method=svc.health_check_method,
                    expected_status=svc.expected_status,
                    expected_body_contains=svc.expected_body_contains,
                    timeout_ms=svc.timeout_ms,
                ),
                uptime_points=svc.uptime_points,
                network_zone=svc.network_zone,
            )

        if self._own_client and self._client is None:
            self._client = httpx.AsyncClient(timeout=30.0)

    async def check_service(
        self, range_instance_id: str, service_id: str, base_url: str | None = None
    ) -> ServiceStatus:
        """Run health check on a single service."""
        config = self._services.get(service_id)
        if not config:
            return ServiceStatus(
                service_id=service_id,
                is_alive=False,
                error_message="Unknown service",
            )

        health_check = config.health_check
        if base_url:
            health_check = health_check.with_base_url(base_url)

        start = time.monotonic()
        try:
            result = await self._run_check(health_check)
            elapsed = (time.monotonic() - start) * 1000

            status = ServiceStatus(
                service_id=service_id,
                is_alive=result["success"],
                last_check_at=datetime.now(timezone.utc),
                response_time_ms=elapsed,
                status_code=result.get("status_code"),
                error_message=result.get("error"),
            )

        except Exception as e:
            elapsed = (time.monotonic() - start) * 1000
            status = ServiceStatus(
                service_id=service_id,
                is_alive=False,
                last_check_at=datetime.now(timezone.utc),
                response_time_ms=elapsed,
                error_message=str(e),
            )

        # Update cache
        if range_instance_id not in self._status_cache:
            self._status_cache[range_instance_id] = {}

        prev = self._status_cache[range_instance_id].get(service_id)
        if prev:
            status.total_checks = prev.total_checks + 1
            status.successful_checks = prev.successful_checks + (1 if status.is_alive else 0)
            status.uptime_points = prev.uptime_points + (config.uptime_points if status.is_alive else 0)
        else:
            status.total_checks = 1
            status.successful_checks = 1 if status.is_alive else 0
            status.uptime_points = config.uptime_points if status.is_alive else 0

        self._status_cache[range_instance_id][service_id] = status
        return status

    async def check_all(self, range_instance_id: str, base_url: str | None = None) -> dict[str, ServiceStatus]:
        """Run health checks on all services for a range."""
        tasks = [
            self.check_service(range_instance_id, svc_id, base_url)
            for svc_id in self._services
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        output: dict[str, ServiceStatus] = {}
        for svc_id, result in zip(self._services.keys(), results):
            if isinstance(result, Exception):
                output[svc_id] = ServiceStatus(
                    service_id=svc_id,
                    is_alive=False,
                    error_message=str(result),
                )
            else:
                output[svc_id] = result

        return output

    def get_status(self, range_instance_id: str, service_id: str) -> ServiceStatus | None:
        """Get cached status for a service."""
        return self._status_cache.get(range_instance_id, {}).get(service_id)

    def get_all_status(self, range_instance_id: str) -> dict[str, ServiceStatus]:
        """Get cached status for all services in a range."""
        return self._status_cache.get(range_instance_id, {})

    def get_uptime_summary(self, range_instance_id: str) -> dict[str, Any]:
        """Get uptime summary for a range."""
        statuses = self._status_cache.get(range_instance_id, {})
        if not statuses:
            return {"uptime_pct": 100.0, "total_points": 0, "services": {}}

        total_checks = sum(s.total_checks for s in statuses.values())
        successful_checks = sum(s.successful_checks for s in statuses.values())
        total_points = sum(s.uptime_points for s in statuses.values())

        return {
            "uptime_pct": (successful_checks / total_checks * 100) if total_checks > 0 else 100.0,
            "total_points": total_points,
            "total_checks": total_checks,
            "successful_checks": successful_checks,
            "services": {
                svc_id: {
                    "is_alive": s.is_alive,
                    "uptime_pct": s.uptime_percentage,
                    "points": s.uptime_points,
                }
                for svc_id, s in statuses.items()
            },
        }

    async def _run_check(self, check: HealthCheck) -> dict[str, Any]:
        """Execute a single health check."""
        if check.method == "TCP":
            return await self._run_tcp_check(check)
        elif check.method == "EXEC":
            return await self._run_exec_check(check)
        else:
            return await self._run_http_check(check)

    async def _run_http_check(self, check: HealthCheck) -> dict[str, Any]:
        """Run HTTP health check."""
        if not self._client:
            return {"success": False, "error": "HTTP client not initialized"}

        try:
            timeout = check.timeout_ms / 1000
            response = await self._client.request(
                method=check.method,
                url=check.endpoint,
                timeout=timeout,
            )

            success = response.status_code == check.expected_status

            if success and check.expected_body_contains:
                body = response.text
                success = check.expected_body_contains in body

            return {
                "success": success,
                "status_code": response.status_code,
                "error": None if success else f"Status {response.status_code} != {check.expected_status}",
            }

        except httpx.TimeoutException:
            return {"success": False, "error": "Timeout"}
        except httpx.ConnectError as e:
            return {"success": False, "error": f"Connection error: {e}"}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def _run_tcp_check(self, check: HealthCheck) -> dict[str, Any]:
        """Run TCP connectivity check."""
        try:
            # Parse host:port from endpoint
            # Format: tcp://host:port or host:port
            endpoint = check.endpoint
            if endpoint.startswith("tcp://"):
                endpoint = endpoint[6:]
            
            if ":" not in endpoint:
                return {"success": False, "error": "Invalid TCP endpoint format (need host:port)"}
            
            host, port_str = endpoint.rsplit(":", 1)
            port = int(port_str)

            timeout = check.timeout_ms / 1000
            _, writer = await asyncio.wait_for(
                asyncio.open_connection(host, port),
                timeout=timeout,
            )
            writer.close()
            await writer.wait_closed()
            return {"success": True}

        except asyncio.TimeoutError:
            return {"success": False, "error": "Timeout"}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def _run_exec_check(self, check: HealthCheck) -> dict[str, Any]:
        """Run command execution check."""
        try:
            timeout = check.timeout_ms / 1000
            proc = await asyncio.create_subprocess_shell(
                check.endpoint,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)

            success = proc.returncode == check.expected_status

            if success and check.expected_body_contains:
                output = stdout.decode()
                success = check.expected_body_contains in output

            return {
                "success": success,
                "status_code": proc.returncode,
                "error": None if success else f"Exit code {proc.returncode}",
            }

        except asyncio.TimeoutError:
            return {"success": False, "error": "Timeout"}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def close(self) -> None:
        """Close resources."""
        if self._own_client and self._client:
            await self._client.aclose()
