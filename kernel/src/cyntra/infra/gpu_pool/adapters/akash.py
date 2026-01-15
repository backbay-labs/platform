"""Akash GPU backend adapter."""

from __future__ import annotations

import json
import os
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import uuid4

from .base import WorkerLease


@dataclass
class AkashDeploymentConfig:
    """Placement and pricing defaults for Akash deployments."""

    region: str | None = None
    provider: str | None = None
    max_price_uakt: int | None = None
    min_vram_gb: int | None = None
    gpu_vendor: str | None = None
    cpu_cores: int | None = None
    memory_gb: int | None = None
    storage_gb: int | None = None
    ttl_seconds: int | None = None
    sdl_path: str | None = None
    deposit_uakt: int | None = None


@dataclass
class AkashAdapterConfig:
    """Configuration for the Akash adapter."""

    cli_path: str | None = None
    chain_id: str | None = None
    rpc_endpoint: str | None = None
    grpc_endpoint: str | None = None
    key_source: str = "env"  # env|file|keychain
    key_name: str | None = None
    key_path: str | None = None
    keyring_backend: str | None = None
    wallet_address: str | None = None
    wallet_mnemonic_env: str | None = None
    deployment: AkashDeploymentConfig = field(default_factory=AkashDeploymentConfig)
    image_registry: dict[str, str] = field(default_factory=dict)
    ssh_public_key_path: str | None = None

    def is_configured(self) -> bool:
        has_wallet = bool(self.wallet_address)
        has_key = bool(self.key_name or self.key_path or self._load_mnemonic())
        return has_wallet and has_key

    def resolve_image(self, profile_id: str) -> str | None:
        return self.image_registry.get(profile_id) or self.image_registry.get("default")

    def _load_mnemonic(self) -> str | None:
        if self.wallet_mnemonic_env:
            return os.getenv(self.wallet_mnemonic_env)
        return os.getenv("AKASH_WALLET_MNEMONIC")

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AkashAdapterConfig":
        deployment_data = data.get("deployment", {}) if isinstance(data.get("deployment"), dict) else {}
        deployment = AkashDeploymentConfig(
            region=deployment_data.get("region"),
            provider=deployment_data.get("provider"),
            max_price_uakt=deployment_data.get("max_price_uakt"),
            min_vram_gb=deployment_data.get("min_vram_gb"),
            gpu_vendor=deployment_data.get("gpu_vendor"),
            cpu_cores=deployment_data.get("cpu_cores"),
            memory_gb=deployment_data.get("memory_gb"),
            storage_gb=deployment_data.get("storage_gb"),
            ttl_seconds=deployment_data.get("ttl_seconds"),
            sdl_path=deployment_data.get("sdl_path"),
            deposit_uakt=deployment_data.get("deposit_uakt"),
        )

        image_registry = data.get("image_registry", {})
        if not isinstance(image_registry, dict):
            image_registry = {}

        return cls(
            cli_path=data.get("cli_path"),
            chain_id=data.get("chain_id"),
            rpc_endpoint=data.get("rpc_endpoint"),
            grpc_endpoint=data.get("grpc_endpoint"),
            key_source=data.get("key_source", "env"),
            key_name=data.get("key_name"),
            key_path=data.get("key_path"),
            keyring_backend=data.get("keyring_backend"),
            wallet_address=data.get("wallet_address"),
            wallet_mnemonic_env=data.get("wallet_mnemonic_env"),
            deployment=deployment,
            image_registry=image_registry,
            ssh_public_key_path=data.get("ssh", {}).get("public_key_path")
            if isinstance(data.get("ssh"), dict)
            else data.get("ssh_public_key_path"),
        )

    @classmethod
    def from_env(cls) -> "AkashAdapterConfig":
        deployment = AkashDeploymentConfig(
            region=os.getenv("AKASH_REGION"),
            provider=os.getenv("AKASH_PROVIDER"),
            max_price_uakt=_env_int("AKASH_MAX_PRICE_UAKT"),
            min_vram_gb=_env_int("AKASH_MIN_VRAM_GB"),
            gpu_vendor=os.getenv("AKASH_GPU_VENDOR"),
            cpu_cores=_env_int("AKASH_CPU_CORES"),
            memory_gb=_env_int("AKASH_MEMORY_GB"),
            storage_gb=_env_int("AKASH_STORAGE_GB"),
            ttl_seconds=_env_int("AKASH_TTL_SECONDS"),
            sdl_path=os.getenv("AKASH_SDL_PATH"),
            deposit_uakt=_env_int("AKASH_DEPOSIT_UAKT"),
        )

        image_registry = {}
        default_image = os.getenv("AKASH_IMAGE_DEFAULT")
        if default_image:
            image_registry["default"] = default_image

        return cls(
            cli_path=os.getenv("AKASH_CLI_PATH"),
            chain_id=os.getenv("AKASH_CHAIN_ID"),
            rpc_endpoint=os.getenv("AKASH_RPC_ENDPOINT"),
            grpc_endpoint=os.getenv("AKASH_GRPC_ENDPOINT"),
            key_source=os.getenv("AKASH_KEY_SOURCE", "env"),
            key_name=os.getenv("AKASH_KEY_NAME"),
            key_path=os.getenv("AKASH_KEY_PATH"),
            keyring_backend=os.getenv("AKASH_KEYRING_BACKEND"),
            wallet_address=os.getenv("AKASH_WALLET_ADDRESS"),
            wallet_mnemonic_env=os.getenv("AKASH_WALLET_MNEMONIC_ENV"),
            deployment=deployment,
            image_registry=image_registry,
            ssh_public_key_path=os.getenv("AKASH_SSH_PUBLIC_KEY_PATH"),
        )

    def summary(self) -> dict[str, Any]:
        return {
            "cli_path": self.cli_path,
            "chain_id": self.chain_id,
            "rpc_endpoint": self.rpc_endpoint,
            "grpc_endpoint": self.grpc_endpoint,
            "key_source": self.key_source,
            "wallet_address": self.wallet_address,
            "keyring_backend": self.keyring_backend,
            "deployment": {
                "region": self.deployment.region,
                "provider": self.deployment.provider,
                "max_price_uakt": self.deployment.max_price_uakt,
                "min_vram_gb": self.deployment.min_vram_gb,
                "gpu_vendor": self.deployment.gpu_vendor,
                "cpu_cores": self.deployment.cpu_cores,
                "memory_gb": self.deployment.memory_gb,
                "storage_gb": self.deployment.storage_gb,
                "ttl_seconds": self.deployment.ttl_seconds,
                "sdl_path": self.deployment.sdl_path,
                "deposit_uakt": self.deployment.deposit_uakt,
            },
            "image_registry": self.image_registry,
            "ssh_public_key_path": self.ssh_public_key_path,
        }


class AkashAdapter:
    """Akash adapter that shells out to the CLI when available."""

    backend_id = "akash"

    def __init__(self, config: AkashAdapterConfig | None = None):
        self.config = config or AkashAdapterConfig.from_env()

    def list_capacity(self) -> dict[str, Any]:
        data, error = self._run_cli(
            ["query", "provider", "list", "--output", "json"],
            expect_json=True,
        )
        if error:
            return {
                "backend": self.backend_id,
                "status": "error",
                "configured": self.config.is_configured(),
                "error": error,
            }

        providers = _extract_providers(data)
        region = self.config.deployment.region
        provider_pin = self.config.deployment.provider
        if region:
            providers = [p for p in providers if _provider_has_attr(p, "region", region)]
        if provider_pin:
            providers = [p for p in providers if _provider_matches(p, provider_pin)]

        return {
            "backend": self.backend_id,
            "status": "ok",
            "configured": self.config.is_configured(),
            "providers": providers,
            "filters": {"region": region, "provider": provider_pin},
        }

    def request_worker(
        self,
        profile_id: str,
        gpu_type: str | None,
        gpu_count: int,
        ttl_seconds: int,
        metadata: dict[str, Any] | None = None,
    ) -> WorkerLease:
        profile_image = self.config.resolve_image(profile_id)
        sdl_path = self._resolve_sdl_path()
        if not sdl_path:
            return WorkerLease(
                lease_id=f"lease_akash_{uuid4().hex[:8]}",
                backend=self.backend_id,
                state="error",
                metadata={
                    "error": "Missing deployment.sdl_path for Akash request.",
                    "profile_id": profile_id,
                    "profile_image": profile_image,
                },
            )

        from_key = self._resolve_from_key()
        if not from_key:
            return WorkerLease(
                lease_id=f"lease_akash_{uuid4().hex[:8]}",
                backend=self.backend_id,
                state="error",
                metadata={
                    "error": "Missing key_name/key_path/wallet_address for Akash transaction.",
                    "profile_id": profile_id,
                    "profile_image": profile_image,
                },
            )

        ttl = ttl_seconds or self.config.deployment.ttl_seconds or 3600
        tx_args = [
            "tx",
            "deployment",
            "create",
            str(sdl_path),
            "--from",
            from_key,
            "--yes",
            "--output",
            "json",
        ]
        data, error = self._run_cli(tx_args, expect_json=True)
        if error:
            return WorkerLease(
                lease_id=f"lease_akash_{uuid4().hex[:8]}",
                backend=self.backend_id,
                state="error",
                metadata={
                    "error": error,
                    "profile_id": profile_id,
                    "profile_image": profile_image,
                    "ttl_seconds": ttl,
                    "config": self.config.summary(),
                },
            )

        tx_hash = None
        if isinstance(data, dict):
            tx_hash = data.get("txhash") or data.get("txHash")

        deployment_id = self._fetch_latest_deployment_id()
        return WorkerLease(
            lease_id=tx_hash or f"lease_akash_{uuid4().hex[:8]}",
            backend=self.backend_id,
            state="submitted",
            worker_id=str(deployment_id) if deployment_id is not None else None,
            metadata={
                "profile_id": profile_id,
                "profile_image": profile_image,
                "gpu_type": gpu_type,
                "gpu_count": gpu_count,
                "ttl_seconds": ttl,
                "deployment_id": deployment_id,
                "transaction": data,
                "config": self.config.summary(),
                "request_metadata": metadata or {},
                "note": "Deployment submitted; send manifest and lease as needed.",
            },
        )

    def release_worker(self, worker_id: str) -> dict[str, Any]:
        dseq = _extract_dseq(worker_id)
        if dseq is None:
            return {
                "backend": self.backend_id,
                "worker_id": worker_id,
                "released": False,
                "status": "error",
                "error": "Missing deployment id (dseq) for Akash release.",
            }

        from_key = self._resolve_from_key()
        if not from_key:
            return {
                "backend": self.backend_id,
                "worker_id": worker_id,
                "released": False,
                "status": "error",
                "error": "Missing key_name/key_path/wallet_address for Akash transaction.",
            }

        args = [
            "tx",
            "deployment",
            "close",
            "--dseq",
            str(dseq),
            "--from",
            from_key,
            "--yes",
            "--output",
            "json",
        ]
        data, error = self._run_cli(args, expect_json=True)
        if error:
            return {
                "backend": self.backend_id,
                "worker_id": worker_id,
                "released": False,
                "status": "error",
                "error": error,
            }
        return {
            "backend": self.backend_id,
            "worker_id": worker_id,
            "released": True,
            "status": "ok",
            "transaction": data,
        }

    def health_check(self, worker_id: str | None = None) -> dict[str, Any]:
        info, error = self._run_cli(["version"], expect_json=False)
        return {
            "backend": self.backend_id,
            "worker_id": worker_id,
            "configured": self.config.is_configured(),
            "status": "ok" if not error else "error",
            "version": info if not error else None,
            "error": error,
        }

    def _run_cli(
        self, args: list[str], *, expect_json: bool
    ) -> tuple[dict[str, Any] | list[Any] | str | None, str | None]:
        cli_path = self.config.cli_path or "akash"
        cmd = [cli_path, *args]
        env = os.environ.copy()
        if self.config.chain_id and "AKASH_CHAIN_ID" not in env:
            env["AKASH_CHAIN_ID"] = self.config.chain_id
        if self.config.rpc_endpoint and "AKASH_NODE" not in env:
            env["AKASH_NODE"] = self.config.rpc_endpoint
        if self.config.grpc_endpoint and "AKASH_GRPC_ENDPOINT" not in env:
            env["AKASH_GRPC_ENDPOINT"] = self.config.grpc_endpoint
        if self.config.keyring_backend and "AKASH_KEYRING_BACKEND" not in env:
            env["AKASH_KEYRING_BACKEND"] = self.config.keyring_backend
        try:
            result = subprocess.run(
                cmd,
                check=False,
                capture_output=True,
                text=True,
                env=env,
            )
        except FileNotFoundError:
            return None, f"Akash CLI not found at {cli_path}"

        if result.returncode != 0:
            stderr = result.stderr.strip()
            stdout = result.stdout.strip()
            return None, stderr or stdout or f"Akash CLI exited with {result.returncode}"

        output = result.stdout.strip()
        if not expect_json:
            return output, None

        try:
            return json.loads(output) if output else {}, None
        except json.JSONDecodeError as exc:
            return None, f"Failed to parse Akash JSON output: {exc}"

    def _resolve_sdl_path(self) -> Path | None:
        if not self.config.deployment.sdl_path:
            return None
        path = Path(self.config.deployment.sdl_path).expanduser()
        return path if path.exists() else None

    def _resolve_from_key(self) -> str | None:
        if self.config.key_name:
            return self.config.key_name
        if self.config.key_path:
            return self.config.key_path
        if self.config.wallet_address:
            return self.config.wallet_address
        return None

    def _fetch_latest_deployment_id(self) -> int | None:
        if not self.config.wallet_address:
            return None
        data, error = self._run_cli(
            ["query", "deployment", "list", "--owner", self.config.wallet_address, "--output", "json"],
            expect_json=True,
        )
        if error:
            return None
        deployments = _extract_deployments(data)
        dseqs = [d for d in deployments if isinstance(d, int)]
        if not dseqs:
            return None
        return max(dseqs)


def _env_int(key: str) -> int | None:
    value = os.getenv(key)
    if value is None:
        return None
    try:
        return int(value)
    except ValueError:
        return None


def _extract_providers(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, dict):
        providers = data.get("providers") or data.get("Providers") or data.get("result")
        if isinstance(providers, list):
            return [p for p in providers if isinstance(p, dict)]
    if isinstance(data, list):
        return [p for p in data if isinstance(p, dict)]
    return []


def _provider_has_attr(provider: dict[str, Any], key: str, value: str) -> bool:
    attributes = provider.get("attributes")
    if not isinstance(attributes, list):
        return False
    for attr in attributes:
        if not isinstance(attr, dict):
            continue
        if attr.get("key") == key and attr.get("value") == value:
            return True
    return False


def _provider_matches(provider: dict[str, Any], provider_id: str) -> bool:
    if provider.get("owner") == provider_id or provider.get("address") == provider_id:
        return True
    return False


def _extract_dseq(worker_id: str) -> int | None:
    if worker_id.isdigit():
        return int(worker_id)
    for token in worker_id.replace("deployment", "").replace("lease", "").split(":"):
        if token.isdigit():
            return int(token)
    return None


def _extract_deployments(data: Any) -> list[int]:
    if not isinstance(data, dict):
        return []
    deployments = data.get("deployments") or data.get("Deployments") or []
    if not isinstance(deployments, list):
        return []
    dseqs: list[int] = []
    for item in deployments:
        if not isinstance(item, dict):
            continue
        deployment = item.get("deployment") if isinstance(item.get("deployment"), dict) else item
        deployment_id = (
            deployment.get("deployment_id")
            if isinstance(deployment, dict) and isinstance(deployment.get("deployment_id"), dict)
            else deployment
        )
        dseq = None
        if isinstance(deployment_id, dict):
            dseq = deployment_id.get("dseq")
        elif isinstance(deployment, dict):
            dseq = deployment.get("dseq")
        if isinstance(dseq, str) and dseq.isdigit():
            dseqs.append(int(dseq))
        elif isinstance(dseq, int):
            dseqs.append(dseq)
    return dseqs
