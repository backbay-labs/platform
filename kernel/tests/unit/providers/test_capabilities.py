"""Tests for ExecutionCapabilities."""

import pytest
from datetime import timedelta

from cyntra.core.providers.capabilities import (
    ExecutionCapabilities,
    CAPABILITY_PRESETS,
    get_preset,
)


class TestExecutionCapabilities:
    """Test ExecutionCapabilities dataclass."""

    def test_default_capabilities(self):
        """Test default capability values."""
        caps = ExecutionCapabilities()

        assert caps.gpu is False
        assert caps.gpu_types == []
        assert caps.gpu_count == 0
        assert caps.isolation_level == "none"
        assert caps.network_egress is True
        assert caps.network_ingress is False
        assert caps.persistent_volume is False
        assert caps.secrets_injection is True
        assert caps.process_telemetry is False
        assert caps.file_telemetry is False
        assert caps.network_telemetry is False
        assert caps.network_policy is False
        assert caps.secrets_redaction is False
        assert caps.forensics_snapshot is False
        assert caps.attestation is False

    def test_custom_capabilities(self):
        """Test creating capabilities with custom values."""
        caps = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A100", "H100"],
            gpu_count=2,
            isolation_level="container",
            max_runtime=timedelta(hours=2),
            max_memory_gb=64,
        )

        assert caps.gpu is True
        assert caps.gpu_types == ["A100", "H100"]
        assert caps.gpu_count == 2
        assert caps.isolation_level == "container"
        assert caps.max_runtime == timedelta(hours=2)
        assert caps.max_memory_gb == 64


class TestCapabilityMatching:
    """Test capability matching logic."""

    def test_empty_requirements_always_match(self):
        """Empty requirements should match any capabilities."""
        provider_caps = ExecutionCapabilities(gpu=True, isolation_level="vm")
        requirements = ExecutionCapabilities()

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True
        assert unmet == []

    def test_gpu_requirement_matches_gpu_provider(self):
        """GPU requirement should match GPU-enabled provider."""
        provider_caps = ExecutionCapabilities(gpu=True)
        requirements = ExecutionCapabilities(gpu=True)

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True
        assert unmet == []

    def test_gpu_requirement_fails_non_gpu_provider(self):
        """GPU requirement should fail non-GPU provider."""
        provider_caps = ExecutionCapabilities(gpu=False)
        requirements = ExecutionCapabilities(gpu=True)

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert "gpu" in unmet

    def test_gpu_type_matching(self):
        """GPU type requirements should be checked."""
        provider_caps = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A100", "H100"],
        )
        requirements = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A100"],
        )

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True

    def test_gpu_type_mismatch(self):
        """Missing GPU type should fail."""
        provider_caps = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A10G"],
        )
        requirements = ExecutionCapabilities(
            gpu=True,
            gpu_types=["H100"],
        )

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert any("gpu_types" in u for u in unmet)

    def test_isolation_level_matching(self):
        """Higher isolation level should satisfy lower requirements."""
        provider_caps = ExecutionCapabilities(isolation_level="vm")
        requirements = ExecutionCapabilities(isolation_level="container")

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True

    def test_isolation_level_insufficient(self):
        """Lower isolation level should fail higher requirements."""
        provider_caps = ExecutionCapabilities(isolation_level="process")
        requirements = ExecutionCapabilities(isolation_level="vm")

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert "isolation:vm" in unmet

    def test_runtime_matching(self):
        """Runtime requirement should be checked."""
        provider_caps = ExecutionCapabilities(max_runtime=timedelta(hours=24))
        requirements = ExecutionCapabilities(max_runtime=timedelta(hours=1))

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True

    def test_runtime_insufficient(self):
        """Insufficient runtime should fail."""
        provider_caps = ExecutionCapabilities(max_runtime=timedelta(minutes=30))
        requirements = ExecutionCapabilities(max_runtime=timedelta(hours=2))

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert any("runtime" in u for u in unmet)

    def test_network_egress_matching(self):
        """Network egress requirement should be checked."""
        provider_caps = ExecutionCapabilities(network_egress=True)
        requirements = ExecutionCapabilities(network_egress=True)

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True

    def test_network_egress_missing(self):
        """Missing network egress should fail."""
        provider_caps = ExecutionCapabilities(network_egress=False)
        requirements = ExecutionCapabilities(network_egress=True)

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert "network_egress" in unmet

    def test_persistent_volume_matching(self):
        """Persistent volume requirement should be checked."""
        provider_caps = ExecutionCapabilities(persistent_volume=True)
        requirements = ExecutionCapabilities(persistent_volume=True)

        matches, unmet = provider_caps.matches(requirements)

        assert matches is True

    def test_multiple_unmet_requirements(self):
        """Multiple unmet requirements should all be reported."""
        provider_caps = ExecutionCapabilities(
            gpu=False,
            network_egress=False,
            persistent_volume=False,
        )
        requirements = ExecutionCapabilities(
            gpu=True,
            network_egress=True,
            persistent_volume=True,
        )

        matches, unmet = provider_caps.matches(requirements)

        assert matches is False
        assert len(unmet) == 3
        assert "gpu" in unmet
        assert "network_egress" in unmet
        assert "persistent_volume" in unmet


class TestCapabilitySerialization:
    """Test capability serialization."""

    def test_to_dict(self):
        """Test serialization to dictionary."""
        caps = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A100"],
            isolation_level="container",
            max_runtime=timedelta(hours=2),
        )

        data = caps.to_dict()

        assert data["gpu"] is True
        assert data["gpu_types"] == ["A100"]
        assert data["isolation_level"] == "container"
        assert data["max_runtime"] == 7200  # seconds

    def test_from_dict(self):
        """Test deserialization from dictionary."""
        data = {
            "gpu": True,
            "gpu_types": ["A100", "H100"],
            "isolation_level": "vm",
            "max_runtime": 3600,  # 1 hour in seconds
        }

        caps = ExecutionCapabilities.from_dict(data)

        assert caps.gpu is True
        assert caps.gpu_types == ["A100", "H100"]
        assert caps.isolation_level == "vm"
        assert caps.max_runtime == timedelta(hours=1)

    def test_roundtrip_serialization(self):
        """Test that serialization round-trips correctly."""
        original = ExecutionCapabilities(
            gpu=True,
            gpu_types=["A100"],
            gpu_count=2,
            max_memory_gb=128,
            isolation_level="container",
            max_runtime=timedelta(hours=4),
            network_egress=True,
            persistent_volume=True,
            custom_image=True,
            process_telemetry=True,
            file_telemetry=True,
        )

        data = original.to_dict()
        restored = ExecutionCapabilities.from_dict(data)

        assert restored.gpu == original.gpu
        assert restored.gpu_types == original.gpu_types
        assert restored.gpu_count == original.gpu_count
        assert restored.max_memory_gb == original.max_memory_gb
        assert restored.isolation_level == original.isolation_level
        assert restored.max_runtime == original.max_runtime
        assert restored.network_egress == original.network_egress
        assert restored.persistent_volume == original.persistent_volume
        assert restored.custom_image == original.custom_image
        assert restored.process_telemetry == original.process_telemetry
        assert restored.file_telemetry == original.file_telemetry


class TestCapabilityPresets:
    """Test capability presets."""

    def test_presets_exist(self):
        """Test that expected presets exist."""
        assert "minimal" in CAPABILITY_PRESETS
        assert "sandbox" in CAPABILITY_PRESETS
        assert "gpu_inference" in CAPABILITY_PRESETS
        assert "gpu_training" in CAPABILITY_PRESETS
        assert "distributed" in CAPABILITY_PRESETS

    def test_get_preset_minimal(self):
        """Test minimal preset."""
        caps = get_preset("minimal")

        assert caps.isolation_level == "none"
        assert caps.network_egress is True
        assert caps.gpu is False

    def test_get_preset_sandbox(self):
        """Test sandbox preset."""
        caps = get_preset("sandbox")

        assert caps.isolation_level == "vm"
        assert caps.filesystem_snapshot is True
        assert caps.code_interpreter is True

    def test_get_preset_gpu_inference(self):
        """Test GPU inference preset."""
        caps = get_preset("gpu_inference")

        assert caps.gpu is True
        assert "A100" in caps.gpu_types
        assert caps.isolation_level == "container"

    def test_get_preset_unknown_raises(self):
        """Test that unknown preset raises ValueError."""
        with pytest.raises(ValueError, match="Unknown capability preset"):
            get_preset("nonexistent")
