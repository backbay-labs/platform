"""Tests for manifest validator."""

import pytest
from datetime import timedelta

from cyntra.core.manifests.schema import ToolchainManifest, TaskSpec, RuntimeConfig, GateSpec, ShieldSpec
from cyntra.core.manifests.validator import (
    validate_manifest,
    validate_manifest_dict,
    ValidationResult,
    ManifestValidationError,
)
from cyntra.core.providers.capabilities import ExecutionCapabilities


class TestValidationResult:
    """Test ValidationResult dataclass."""

    def test_valid_result(self):
        """Test creating valid result."""
        result = ValidationResult(valid=True, errors=[], warnings=[])

        assert result.valid is True
        assert result.errors == []
        assert result.warnings == []

    def test_invalid_result(self):
        """Test creating invalid result."""
        result = ValidationResult(
            valid=False,
            errors=["Error 1", "Error 2"],
            warnings=["Warning 1"],
        )

        assert result.valid is False
        assert len(result.errors) == 2
        assert len(result.warnings) == 1

    def test_raise_if_invalid_passes(self):
        """Test raise_if_invalid with valid result."""
        result = ValidationResult(valid=True, errors=[], warnings=[])

        # Should not raise
        result.raise_if_invalid()

    def test_raise_if_invalid_raises(self):
        """Test raise_if_invalid with invalid result."""
        result = ValidationResult(
            valid=False,
            errors=["Something went wrong"],
            warnings=[],
        )

        with pytest.raises(ManifestValidationError) as exc_info:
            result.raise_if_invalid()

        assert "Something went wrong" in str(exc_info.value)
        assert exc_info.value.errors == ["Something went wrong"]


class TestManifestValidationError:
    """Test ManifestValidationError exception."""

    def test_error_message(self):
        """Test error message formatting."""
        error = ManifestValidationError(["Error 1", "Error 2"])

        assert "Error 1" in str(error)
        assert "Error 2" in str(error)
        assert error.errors == ["Error 1", "Error 2"]


class TestValidateManifest:
    """Test validate_manifest function."""

    def test_valid_manifest(self):
        """Test validating a valid manifest."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(
                issue_id="TEST-001",
                title="Test task",
                description="A description",
            ),
        )

        result = validate_manifest(manifest)

        assert result.valid is True
        assert result.errors == []

    def test_missing_schema_version(self):
        """Test validation with missing schema version."""
        manifest = ToolchainManifest(
            schema_version="",  # Empty
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("schema_version" in e for e in result.errors)

    def test_unsupported_schema_version_warning(self):
        """Test validation with unsupported schema version."""
        manifest = ToolchainManifest(
            schema_version="1.0.0",  # Old version
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        result = validate_manifest(manifest)

        # Should still be valid but with warning
        assert any("may not be fully supported" in w for w in result.warnings)

    def test_missing_toolchain(self):
        """Test validation with missing toolchain."""
        manifest = ToolchainManifest(
            toolchain="",  # Empty
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("toolchain" in e for e in result.errors)

    def test_missing_task_issue_id(self):
        """Test validation with missing task issue_id."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="", title="Test"),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("issue_id" in e for e in result.errors)

    def test_missing_task_title(self):
        """Test validation with missing task title."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title=""),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("title" in e for e in result.errors)

    def test_code_task_without_description_warning(self):
        """Test warning for code task without description."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(
                issue_id="TEST",
                title="Test",
                description="",  # Empty
                job_type="code",
            ),
        )

        result = validate_manifest(manifest)

        assert any("description" in w for w in result.warnings)

    def test_custom_job_without_entrypoint(self):
        """Test error for custom job without entrypoint."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(
                issue_id="TEST",
                title="Test",
                job_type="custom",
                entrypoint=None,  # Missing
            ),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("entrypoint" in e for e in result.errors)


class TestRuntimeValidation:
    """Test runtime configuration validation."""

    def test_timeout_too_short(self):
        """Test error for timeout < 10 seconds."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(timeout=timedelta(seconds=5)),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("timeout" in e and "at least 10" in e for e in result.errors)

    def test_short_timeout_warning(self):
        """Test warning for timeout < 60 seconds."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(timeout=timedelta(seconds=30)),
        )

        result = validate_manifest(manifest)

        assert any("Short timeout" in w for w in result.warnings)

    def test_very_long_timeout_warning(self):
        """Test warning for timeout > 24 hours."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(timeout=timedelta(hours=48)),
        )

        result = validate_manifest(manifest)

        assert any("Very long timeout" in w for w in result.warnings)

    def test_negative_max_retries(self):
        """Test error for negative max_retries."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(max_retries=-1),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("max_retries" in e for e in result.errors)

    def test_high_max_retries_warning(self):
        """Test warning for max_retries > 10."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(max_retries=20),
        )

        result = validate_manifest(manifest)

        assert any("High max_retries" in w for w in result.warnings)

    def test_invalid_temperature(self):
        """Test error for invalid temperature."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(sampling={"temperature": 3.0}),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("temperature" in e for e in result.errors)

    def test_invalid_top_p(self):
        """Test error for invalid top_p."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(sampling={"top_p": 1.5}),
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("top_p" in e for e in result.errors)


class TestGateValidation:
    """Test gate validation."""

    def test_missing_gate_name(self):
        """Test error for gate without name."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            gates=[GateSpec(name="", command="pytest")],
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("gates[0].name" in e for e in result.errors)

    def test_missing_gate_command(self):
        """Test error for gate without command."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            gates=[GateSpec(name="pytest", command="")],
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("gates[0].command" in e for e in result.errors)

    def test_gate_timeout_too_short(self):
        """Test error for gate timeout < 1 second."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            gates=[GateSpec(
                name="pytest",
                command="pytest",
                timeout=timedelta(milliseconds=500),
            )],
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("timeout" in e and "at least 1" in e for e in result.errors)

    def test_gate_timeout_too_long_warning(self):
        """Test warning for gate timeout > 1 hour."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            gates=[GateSpec(
                name="long-gate",
                command="./slow-test.sh",
                timeout=timedelta(hours=2),
            )],
        )

        result = validate_manifest(manifest)

        assert any("very long" in w for w in result.warnings)

    def test_dangerous_gate_command_warning(self):
        """Test warning for dangerous gate commands."""
        dangerous_commands = [
            "rm -rf /",
            "sudo apt-get install",
            "echo test > /dev/sda",
        ]

        for cmd in dangerous_commands:
            manifest = ToolchainManifest(
                toolchain="claude",
                task=TaskSpec(issue_id="TEST", title="Test"),
                gates=[GateSpec(name="danger", command=cmd)],
            )

            result = validate_manifest(manifest)

            assert any("dangerous" in w.lower() for w in result.warnings), f"No warning for: {cmd}"


class TestSpeculationValidation:
    """Test speculate configuration validation."""

    def test_speculate_with_low_parallelism(self):
        """Test error for speculate with parallelism < 2."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            speculate=True,
            speculate_parallelism=1,
        )

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("speculate_parallelism" in e for e in result.errors)

    def test_speculate_with_high_parallelism_warning(self):
        """Test warning for speculate with parallelism > 5."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            speculate=True,
            speculate_parallelism=10,
        )

        result = validate_manifest(manifest)

        assert any("High speculate_parallelism" in w for w in result.warnings)


class TestRequirementsValidation:
    """Test requirements consistency validation."""

    def test_prefer_gpu_without_gpu_requirement_warning(self):
        """Test warning for prefer_gpu without GPU requirement."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(prefer_gpu=True),
            requirements=ExecutionCapabilities(gpu=False),
        )

        result = validate_manifest(manifest)

        assert any("prefer_gpu" in w and "gpu=False" in w for w in result.warnings)

    def test_fab_world_without_gpu_warning(self):
        """Test warning for fab-world without GPU."""
        manifest = ToolchainManifest(
            toolchain="blender-agent",
            task=TaskSpec(issue_id="TEST", title="Test", job_type="fab-world"),
            requirements=ExecutionCapabilities(gpu=False),
        )

        result = validate_manifest(manifest)

        assert any("fab-world" in w and "GPU" in w for w in result.warnings)

    def test_unknown_provider_hint_warning(self):
        """Test warning for unknown provider hint."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            provider_hint="unknown-provider",
        )

        result = validate_manifest(manifest)

        assert any("Unknown provider hint" in w for w in result.warnings)


class TestSecurityValidation:
    """Test security policy validation."""

    def test_allowlist_empty_warning(self):
        """Test warning for allowlist with empty entries."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        manifest.security.egress_mode = "allowlist"
        manifest.security.allowed_domains = []
        manifest.security.allowed_ip_cidrs = []

        result = validate_manifest(manifest)

        assert any("allowlist" in w for w in result.warnings)

    def test_invalid_on_violation_error(self):
        """Test error for invalid on_violation."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        manifest.security.on_violation = "block"  # type: ignore[assignment]

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("security.on_violation" in e for e in result.errors)

    def test_empty_allowed_write_roots_error(self):
        """Test error for empty allowed_write_roots."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        manifest.security.allowed_write_roots = []

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("allowed_write_roots" in e for e in result.errors)


class TestShieldValidation:
    """Test shield configuration validation."""

    def test_missing_shield_name(self):
        """Test error for shield without name."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        manifest.shields = [ShieldSpec(name="")]

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("shields[0].name" in e for e in result.errors)

    def test_invalid_shield_mode(self):
        """Test error for invalid shield mode."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        manifest.shields = [ShieldSpec(name="aegis", mode="invalid")]  # type: ignore[arg-type]

        result = validate_manifest(manifest)

        assert result.valid is False
        assert any("shields[0].mode" in e for e in result.errors)


class TestValidateManifestDict:
    """Test validate_manifest_dict function."""

    def test_valid_dict(self):
        """Test validating a valid manifest dict."""
        data = {
            "toolchain": "claude",
            "task": {
                "issue_id": "TEST-001",
                "title": "Test task",
            },
        }

        result = validate_manifest_dict(data)

        assert result.valid is True

    def test_missing_required_field(self):
        """Test error for missing required field."""
        data = {
            "task": {
                "issue_id": "TEST",
                "title": "Test",
            },
            # Missing "toolchain"
        }

        result = validate_manifest_dict(data)

        assert result.valid is False
        assert any("toolchain" in e for e in result.errors)

    def test_missing_task_field(self):
        """Test error for missing task field."""
        data = {
            "toolchain": "claude",
            # Missing "task"
        }

        result = validate_manifest_dict(data)

        assert result.valid is False
        assert any("task" in e for e in result.errors)

    def test_missing_task_issue_id(self):
        """Test error for missing task.issue_id."""
        data = {
            "toolchain": "claude",
            "task": {
                "title": "Test",
                # Missing "issue_id"
            },
        }

        result = validate_manifest_dict(data)

        assert result.valid is False
        assert any("issue_id" in e for e in result.errors)

    def test_invalid_manifest_structure(self):
        """Test error for invalid manifest structure."""
        data = {
            "toolchain": "claude",
            "task": "not a dict",  # Should be dict
        }

        result = validate_manifest_dict(data)

        assert result.valid is False
