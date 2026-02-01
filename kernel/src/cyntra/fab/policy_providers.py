from __future__ import annotations

import socket
import sys
from dataclasses import dataclass, field
from typing import Any


DEFAULT_POLICY_PROVIDER = "nitrogen"
DEFAULT_POLICY_BRIDGE_MODULE = "cyntra.fab.gamevla_bridge"


class PolicyProviderError(RuntimeError):
    """Raised when policy provider config is invalid or unsupported."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class PolicyProviderSpec:
    name: str
    kind: str
    bridge_module: str
    bridge_args: list[str] = field(default_factory=list)
    mock_mode: bool = False
    env: dict[str, str] = field(default_factory=dict)
    upstream_host: str | None = None
    upstream_port: int | None = None
    upstream_required: bool = False
    upstream_failure_code: str = "PLAY_POLICY_UNAVAILABLE"

    def build_bridge_command(self, *, vla_host: str, vla_port: int) -> list[str]:
        cmd = [
            sys.executable,
            "-m",
            self.bridge_module,
            "--godot-host",
            vla_host,
            "--godot-port",
            str(vla_port),
        ]
        cmd.extend(self.bridge_args)
        if self.mock_mode and "--mock" not in cmd:
            cmd.append("--mock")
        return cmd


def _coerce_str_list(value: Any) -> list[str]:
    if isinstance(value, list):
        out = []
        for item in value:
            if isinstance(item, str):
                out.append(item)
        return out
    return []


def _append_flag(args: list[str], flag: str, value: str) -> None:
    if flag in args:
        return
    args.extend([flag, value])


def _check_server(host: str, port: int, timeout: float = 5.0) -> bool:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(timeout)
        result = sock.connect_ex((host, port))
        sock.close()
        return result == 0
    except Exception:
        return False


def check_policy_ready(spec: PolicyProviderSpec) -> tuple[bool, str | None]:
    if spec.mock_mode:
        return True, None
    if spec.upstream_required and spec.upstream_host and spec.upstream_port:
        if not _check_server(spec.upstream_host, spec.upstream_port):
            return False, spec.upstream_failure_code
    return True, None


def resolve_policy_provider(config: dict[str, Any]) -> PolicyProviderSpec:
    playtest_cfg = config.get("playtest", {}) if isinstance(config.get("playtest"), dict) else {}
    provider_name = (
        playtest_cfg.get("policy_provider")
        or config.get("policy_provider")
        or ""
    )
    provider_name = str(provider_name).strip().lower()
    mock_policy = bool(playtest_cfg.get("mock_policy", False))
    if not provider_name:
        provider_name = "mock" if mock_policy else DEFAULT_POLICY_PROVIDER

    bridge_module = playtest_cfg.get("policy_bridge_module")
    bridge_args = _coerce_str_list(playtest_cfg.get("policy_bridge_args"))
    env = playtest_cfg.get("policy_bridge_env")
    env = {str(k): str(v) for k, v in env.items()} if isinstance(env, dict) else {}

    policy_kind = str(playtest_cfg.get("policy_kind") or "").strip()
    if not policy_kind:
        if provider_name == "nitrogen":
            policy_kind = "nitrogen"
        elif provider_name == "gamevla":
            policy_kind = "gamevla"
        else:
            policy_kind = "unknown"

    if provider_name in {"nitrogen", "mock"}:
        bridge_module = bridge_module or DEFAULT_POLICY_BRIDGE_MODULE
        nitrogen_cfg = config.get("nitrogen", {}) if isinstance(config.get("nitrogen"), dict) else {}
        host = str(nitrogen_cfg.get("host", "localhost"))
        port = int(nitrogen_cfg.get("port", 5555))
        _append_flag(bridge_args, "--nitrogen-host", host)
        _append_flag(bridge_args, "--nitrogen-port", str(port))
        mock_mode = mock_policy or provider_name == "mock"
        kind = policy_kind if not mock_mode else "unknown"
        return PolicyProviderSpec(
            name=provider_name,
            kind=kind,
            bridge_module=bridge_module,
            bridge_args=bridge_args,
            mock_mode=mock_mode,
            env=env,
            upstream_host=host,
            upstream_port=port,
            upstream_required=not mock_mode,
            upstream_failure_code="PLAY_NITROGEN_TIMEOUT",
        )

    if not bridge_module:
        raise PolicyProviderError(
            "PLAY_POLICY_UNSUPPORTED",
            f"policy_provider '{provider_name}' requires playtest.policy_bridge_module",
        )

    upstream_host = playtest_cfg.get("policy_upstream_host")
    upstream_port = playtest_cfg.get("policy_upstream_port")
    upstream_required = bool(playtest_cfg.get("policy_upstream_required", False))
    failure_code = str(playtest_cfg.get("policy_upstream_failure_code") or "PLAY_POLICY_UNAVAILABLE")

    return PolicyProviderSpec(
        name=provider_name,
        kind=policy_kind or "unknown",
        bridge_module=str(bridge_module),
        bridge_args=bridge_args,
        mock_mode=mock_policy,
        env=env,
        upstream_host=str(upstream_host) if upstream_host else None,
        upstream_port=int(upstream_port) if upstream_port else None,
        upstream_required=upstream_required,
        upstream_failure_code=failure_code,
    )


def build_policy_reproducibility(spec: PolicyProviderSpec, config: dict[str, Any]) -> dict[str, Any]:
    playtest_cfg = config.get("playtest", {}) if isinstance(config.get("playtest"), dict) else {}
    policy_meta = playtest_cfg.get("policy_metadata")
    policy_meta = policy_meta if isinstance(policy_meta, dict) else {}

    if spec.name == "nitrogen":
        nitrogen_cfg = config.get("nitrogen", {}) if isinstance(config.get("nitrogen"), dict) else {}
        policy = {
            "kind": spec.kind,
            "model_id": str(nitrogen_cfg.get("model_id", "")),
            "endpoint": f"{nitrogen_cfg.get('host', 'localhost')}:{nitrogen_cfg.get('port', 5555)}",
            "weights_hash": str(nitrogen_cfg.get("weights_hash", "")),
            "provider": spec.name,
        }
    else:
        policy = {
            "kind": spec.kind,
            "model_id": str(playtest_cfg.get("policy_model_id", "")),
            "endpoint": str(playtest_cfg.get("policy_endpoint", "")),
            "weights_hash": str(playtest_cfg.get("policy_weights_hash", "")),
            "provider": spec.name,
        }

    if policy_meta:
        policy["metadata"] = policy_meta

    return policy
