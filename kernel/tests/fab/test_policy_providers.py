import pytest

from cyntra.fab.policy_providers import (
    PolicyProviderError,
    build_policy_reproducibility,
    resolve_policy_provider,
)


def test_resolve_policy_provider_defaults_to_nitrogen():
    spec = resolve_policy_provider({})

    assert spec.name == "nitrogen"
    assert spec.bridge_module == "cyntra.fab.gamevla_bridge"
    assert spec.upstream_required is True
    assert spec.mock_mode is False
    assert spec.upstream_host == "localhost"
    assert spec.upstream_port == 5555
    assert "--nitrogen-host" in spec.bridge_args
    assert "--nitrogen-port" in spec.bridge_args

    cmd = spec.build_bridge_command(vla_host="127.0.0.1", vla_port=8765)
    assert "--godot-host" in cmd
    assert "--godot-port" in cmd
    assert "127.0.0.1" in cmd
    assert "8765" in cmd


def test_resolve_policy_provider_mock_mode():
    spec = resolve_policy_provider({"playtest": {"mock_policy": True}})

    assert spec.name == "mock"
    assert spec.mock_mode is True
    assert spec.upstream_required is False
    assert spec.kind == "unknown"


def test_resolve_policy_provider_requires_bridge_module_for_custom():
    with pytest.raises(PolicyProviderError):
        resolve_policy_provider({"playtest": {"policy_provider": "monet"}})


def test_resolve_policy_provider_custom_module_and_upstream():
    spec = resolve_policy_provider(
        {
            "playtest": {
                "policy_provider": "monet",
                "policy_kind": "monet",
                "policy_bridge_module": "custom.bridge",
                "policy_bridge_args": ["--foo", "bar"],
                "policy_upstream_host": "127.0.0.1",
                "policy_upstream_port": 7777,
                "policy_upstream_required": True,
                "policy_upstream_failure_code": "PLAY_POLICY_UNAVAILABLE",
            }
        }
    )

    assert spec.name == "monet"
    assert spec.kind == "monet"
    assert spec.bridge_module == "custom.bridge"
    assert spec.bridge_args == ["--foo", "bar"]
    assert spec.upstream_required is True
    assert spec.upstream_host == "127.0.0.1"
    assert spec.upstream_port == 7777
    assert spec.upstream_failure_code == "PLAY_POLICY_UNAVAILABLE"


def test_build_policy_reproducibility_nitrogen():
    config = {
        "nitrogen": {
            "host": "localhost",
            "port": 7777,
            "model_id": "nitrogen-v1",
            "weights_hash": "abc123",
        }
    }
    spec = resolve_policy_provider(config)
    policy = build_policy_reproducibility(spec, config)

    assert policy["provider"] == "nitrogen"
    assert policy["kind"] == "nitrogen"
    assert policy["model_id"] == "nitrogen-v1"
    assert policy["weights_hash"] == "abc123"
    assert policy["endpoint"] == "localhost:7777"


def test_build_policy_reproducibility_custom():
    config = {
        "playtest": {
            "policy_provider": "monet",
            "policy_kind": "monet",
            "policy_bridge_module": "custom.bridge",
            "policy_model_id": "monet-7b",
            "policy_endpoint": "http://localhost:8000",
            "policy_weights_hash": "def456",
        }
    }
    spec = resolve_policy_provider(config)
    policy = build_policy_reproducibility(spec, config)

    assert policy["provider"] == "monet"
    assert policy["kind"] == "monet"
    assert policy["model_id"] == "monet-7b"
    assert policy["weights_hash"] == "def456"
    assert policy["endpoint"] == "http://localhost:8000"
