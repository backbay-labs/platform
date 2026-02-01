"""Tests for manifest schema."""

import pytest
from datetime import timedelta

from cyntra.core.manifests.schema import (
    ToolchainManifest,
    TaskSpec,
    RuntimeConfig,
    GateSpec,
    ContextSpec,
    SecurityPolicy,
    ShieldSpec,
    DEFAULT_CODE_GATES,
    DEFAULT_FAB_GATES,
    create_code_manifest,
    create_fab_manifest,
    create_drill_manifest,
    create_workbench_manifest,
)
from cyntra.core.providers.capabilities import ExecutionCapabilities


class TestTaskSpec:
    """Test TaskSpec dataclass."""

    def test_required_fields(self):
        """Test creating TaskSpec with required fields."""
        task = TaskSpec(issue_id="TEST-001", title="Test task")

        assert task.issue_id == "TEST-001"
        assert task.title == "Test task"
        assert task.description == ""
        assert task.job_type == "code"

    def test_full_task_spec(self):
        """Test creating TaskSpec with all fields."""
        task = TaskSpec(
            issue_id="TEST-002",
            title="Full task",
            description="A detailed description",
            acceptance_criteria=["Criterion 1", "Criterion 2"],
            repo_url="https://github.com/test/repo",
            branch="feature-branch",
            commit="abc123",
            context_files=["src/main.py", "tests/test_main.py"],
            forbidden_paths=["/etc", "/root"],
            job_type="fab-world",
            entrypoint="python",
            entrypoint_args=["script.py", "--verbose"],
            tags=["priority:high", "team:platform"],
        )

        assert task.issue_id == "TEST-002"
        assert task.repo_url == "https://github.com/test/repo"
        assert task.branch == "feature-branch"
        assert task.commit == "abc123"
        assert len(task.context_files) == 2
        assert task.job_type == "fab-world"
        assert task.entrypoint == "python"
        assert len(task.tags) == 2

    def test_task_spec_to_dict(self):
        """Test TaskSpec serialization."""
        task = TaskSpec(
            issue_id="TEST-003",
            title="Serialization test",
            tags=["tag1", "tag2"],
        )

        data = task.to_dict()

        assert data["issue_id"] == "TEST-003"
        assert data["title"] == "Serialization test"
        assert data["tags"] == ["tag1", "tag2"]
        assert "job_type" in data

    def test_task_spec_from_dict(self):
        """Test TaskSpec deserialization."""
        data = {
            "issue_id": "TEST-004",
            "title": "Deserialization test",
            "job_type": "review",
            "branch": "main",
        }

        task = TaskSpec.from_dict(data)

        assert task.issue_id == "TEST-004"
        assert task.title == "Deserialization test"
        assert task.job_type == "review"
        assert task.branch == "main"

    def test_task_spec_roundtrip(self):
        """Test TaskSpec serialization roundtrip."""
        original = TaskSpec(
            issue_id="TEST-005",
            title="Roundtrip test",
            description="Test description",
            context_files=["file1.py", "file2.py"],
            job_type="custom",
            entrypoint="./run.sh",
        )

        data = original.to_dict()
        restored = TaskSpec.from_dict(data)

        assert restored.issue_id == original.issue_id
        assert restored.title == original.title
        assert restored.description == original.description
        assert restored.context_files == original.context_files
        assert restored.job_type == original.job_type
        assert restored.entrypoint == original.entrypoint


class TestRuntimeConfig:
    """Test RuntimeConfig dataclass."""

    def test_default_values(self):
        """Test RuntimeConfig default values."""
        config = RuntimeConfig()

        assert config.model is None
        assert config.timeout == timedelta(minutes=30)
        assert config.max_retries == 3
        assert config.working_dir == "/workspace"
        assert config.prefer_gpu is False

    def test_custom_config(self):
        """Test RuntimeConfig with custom values."""
        config = RuntimeConfig(
            model="claude-opus-4-5-20251101",
            timeout=timedelta(hours=2),
            max_tokens=100000,
            max_retries=5,
            env_vars={"DEBUG": "1"},
            secrets=["API_KEY", "DB_PASSWORD"],
            image="custom-image:latest",
            prefer_gpu=True,
        )

        assert config.model == "claude-opus-4-5-20251101"
        assert config.timeout == timedelta(hours=2)
        assert config.max_tokens == 100000
        assert config.max_retries == 5
        assert config.env_vars == {"DEBUG": "1"}
        assert "API_KEY" in config.secrets
        assert config.image == "custom-image:latest"
        assert config.prefer_gpu is True

    def test_runtime_config_to_dict(self):
        """Test RuntimeConfig serialization."""
        config = RuntimeConfig(
            timeout=timedelta(hours=1),
            retry_delay=timedelta(seconds=10),
        )

        data = config.to_dict()

        assert data["timeout"] == 3600  # seconds
        assert data["retry_delay"] == 10  # seconds

    def test_runtime_config_from_dict(self):
        """Test RuntimeConfig deserialization."""
        data = {
            "timeout": 7200,  # 2 hours
            "retry_delay": 30,
            "max_retries": 10,
        }

        config = RuntimeConfig.from_dict(data)

        assert config.timeout == timedelta(hours=2)
        assert config.retry_delay == timedelta(seconds=30)
        assert config.max_retries == 10


class TestGateSpec:
    """Test GateSpec dataclass."""

    def test_required_fields(self):
        """Test GateSpec with required fields."""
        gate = GateSpec(name="pytest", command="pytest -v")

        assert gate.name == "pytest"
        assert gate.command == "pytest -v"
        assert gate.blocking is True
        assert gate.expected_exit_code == 0

    def test_full_gate_spec(self):
        """Test GateSpec with all fields."""
        gate = GateSpec(
            name="custom-gate",
            command="./test.sh",
            blocking=False,
            timeout=timedelta(minutes=10),
            working_dir="/app/tests",
            env_vars={"CI": "true"},
            expected_exit_code=0,
            pass_pattern=r"All tests passed",
            fail_pattern=r"FAILED",
        )

        assert gate.name == "custom-gate"
        assert gate.blocking is False
        assert gate.timeout == timedelta(minutes=10)
        assert gate.working_dir == "/app/tests"
        assert gate.pass_pattern == r"All tests passed"

    def test_gate_spec_serialization(self):
        """Test GateSpec serialization."""
        gate = GateSpec(
            name="mypy",
            command="mypy .",
            timeout=timedelta(minutes=5),
        )

        data = gate.to_dict()

        assert data["name"] == "mypy"
        assert data["command"] == "mypy ."
        assert data["timeout"] == 300  # seconds

    def test_gate_spec_deserialization(self):
        """Test GateSpec deserialization."""
        data = {
            "name": "ruff",
            "command": "ruff check .",
            "timeout": 120,
            "blocking": False,
        }

        gate = GateSpec.from_dict(data)

        assert gate.name == "ruff"
        assert gate.timeout == timedelta(minutes=2)
        assert gate.blocking is False


class TestContextSpec:
    """Test ContextSpec dataclass."""

    def test_empty_context(self):
        """Test empty ContextSpec."""
        context = ContextSpec()

        assert context.memory_context is None
        assert context.strategy is None
        assert context.planner is None
        assert context.extra == {}

    def test_full_context(self):
        """Test ContextSpec with all fields."""
        context = ContextSpec(
            memory_context={"patterns": ["pattern1"]},
            strategy={"approach": "careful"},
            planner={"steps": [1, 2, 3]},
            control={"temperature": 0.5},
            extra={"custom": "data"},
        )

        assert context.memory_context == {"patterns": ["pattern1"]}
        assert context.strategy == {"approach": "careful"}
        assert context.extra["custom"] == "data"

    def test_context_serialization(self):
        """Test ContextSpec serialization."""
        context = ContextSpec(
            memory_context={"key": "value"},
            extra={"foo": "bar"},
        )

        data = context.to_dict()

        assert data["memory_context"] == {"key": "value"}
        assert data["extra"] == {"foo": "bar"}


class TestSecurityPolicy:
    """Test SecurityPolicy dataclass."""

    def test_default_policy(self):
        """Test SecurityPolicy defaults."""
        policy = SecurityPolicy()

        assert policy.egress_mode == "open"
        assert policy.allowed_write_roots == ["./"]
        assert policy.redact_in_logs is True
        assert policy.on_violation == "escalate"

    def test_security_policy_serialization(self):
        """Test SecurityPolicy serialization."""
        policy = SecurityPolicy(
            egress_mode="allowlist",
            allowed_domains=["example.com"],
            forbidden_paths=[".cyntra/"],
            deny_exec_patterns=["rm -rf"],
            allow_tools=["fs.read", "fs.write"],
            on_violation="cancel",
        )

        data = policy.to_dict()

        assert data["egress_mode"] == "allowlist"
        assert data["allowed_domains"] == ["example.com"]
        assert data["forbidden_paths"] == [".cyntra/"]
        assert data["deny_exec_patterns"] == ["rm -rf"]
        assert data["allow_tools"] == ["fs.read", "fs.write"]
        assert data["on_violation"] == "cancel"

    def test_security_policy_from_dict(self):
        """Test SecurityPolicy deserialization."""
        data = {
            "egress_mode": "deny_all",
            "allowed_write_roots": ["./"],
            "redact_in_logs": False,
            "on_violation": "escalate",
        }

        policy = SecurityPolicy.from_dict(data)

        assert policy.egress_mode == "deny_all"
        assert policy.allowed_write_roots == ["./"]
        assert policy.redact_in_logs is False
        assert policy.on_violation == "escalate"


class TestShieldSpec:
    """Test ShieldSpec dataclass."""

    def test_default_shield_spec(self):
        """Test ShieldSpec defaults."""
        spec = ShieldSpec(name="aegis")

        assert spec.name == "aegis"
        assert spec.enabled is True
        assert spec.mode is None
        assert spec.config == {}

    def test_shield_spec_serialization(self):
        """Test ShieldSpec serialization."""
        spec = ShieldSpec(
            name="file_exporter",
            enabled=False,
            mode="export",
            config={"path": "/tmp/shields.jsonl"},
        )

        data = spec.to_dict()

        assert data["name"] == "file_exporter"
        assert data["enabled"] is False
        assert data["mode"] == "export"
        assert data["config"]["path"] == "/tmp/shields.jsonl"

    def test_shield_spec_from_dict(self):
        """Test ShieldSpec deserialization."""
        data = {"name": "webhook_exporter", "mode": "export", "config": {"url": "http://x"}}

        spec = ShieldSpec.from_dict(data)

        assert spec.name == "webhook_exporter"
        assert spec.mode == "export"
        assert spec.config["url"] == "http://x"


class TestToolchainManifest:
    """Test ToolchainManifest dataclass."""

    def test_minimal_manifest(self):
        """Test creating minimal manifest."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST-001", title="Test"),
        )

        assert manifest.schema_version == "2.0.0"
        assert manifest.toolchain == "claude"
        assert manifest.task.issue_id == "TEST-001"
        assert manifest.manifest_id is not None

    def test_full_manifest(self):
        """Test creating manifest with all fields."""
        manifest = ToolchainManifest(
            schema_version="2.0.0",
            toolchain="claude",
            provider_hint="e2b",
            task=TaskSpec(issue_id="TEST-002", title="Full test"),
            requirements=ExecutionCapabilities(gpu=True),
            runtime=RuntimeConfig(timeout=timedelta(hours=1)),
            gates=[GateSpec(name="pytest", command="pytest")],
            context=ContextSpec(extra={"key": "value"}),
            security=SecurityPolicy(egress_mode="allowlist"),
            shields=[ShieldSpec(name="aegis"), ShieldSpec(name="file_exporter", mode="export")],
            speculate=True,
            speculate_parallelism=3,
            metadata={"author": "test"},
        )

        assert manifest.toolchain == "claude"
        assert manifest.provider_hint == "e2b"
        assert manifest.requirements.gpu is True
        assert manifest.runtime.timeout == timedelta(hours=1)
        assert len(manifest.gates) == 1
        assert manifest.speculate is True
        assert manifest.speculate_parallelism == 3
        assert manifest.metadata["author"] == "test"
        assert manifest.security.egress_mode == "allowlist"
        assert len(manifest.shields) == 2

    def test_manifest_to_dict(self):
        """Test manifest serialization."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST-003", title="Serialize test"),
            gates=[GateSpec(name="test", command="test")],
        )

        data = manifest.to_dict()

        assert data["toolchain"] == "claude"
        assert data["task"]["issue_id"] == "TEST-003"
        assert len(data["gates"]) == 1
        assert "manifest_id" in data
        assert data["security"]["egress_mode"] == "open"
        assert data["shields"] == []

    def test_manifest_from_dict(self):
        """Test manifest deserialization."""
        data = {
            "toolchain": "codex",
            "task": {
                "issue_id": "TEST-004",
                "title": "Deserialize test",
            },
            "runtime": {
                "timeout": 3600,
            },
            "speculate": True,
            "security": {
                "egress_mode": "deny_all",
                "allowed_write_roots": ["./"],
            },
            "shields": [
                {"name": "aegis"},
                {"name": "webhook_exporter", "mode": "export", "config": {"url": "http://x"}},
            ],
        }

        manifest = ToolchainManifest.from_dict(data)

        assert manifest.toolchain == "codex"
        assert manifest.task.issue_id == "TEST-004"
        assert manifest.runtime.timeout == timedelta(hours=1)
        assert manifest.speculate is True
        assert manifest.security.egress_mode == "deny_all"
        assert manifest.shields[1].name == "webhook_exporter"

    def test_manifest_with_task(self):
        """Test creating new manifest with different task."""
        original = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="ORIG-001", title="Original"),
            runtime=RuntimeConfig(timeout=timedelta(hours=2)),
        )

        new_task = TaskSpec(issue_id="NEW-001", title="New task")
        new_manifest = original.with_task(new_task)

        assert new_manifest.task.issue_id == "NEW-001"
        assert new_manifest.runtime.timeout == timedelta(hours=2)
        assert new_manifest.manifest_id != original.manifest_id

    def test_manifest_with_provider(self):
        """Test creating new manifest with different provider."""
        original = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST-005", title="Provider test"),
        )

        new_manifest = original.with_provider("modal")

        assert new_manifest.provider_hint == "modal"
        assert new_manifest.task.issue_id == "TEST-005"

    def test_manifest_add_gate(self):
        """Test adding gate to manifest."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST-006", title="Gate test"),
        )

        gate = GateSpec(name="new-gate", command="./gate.sh")
        manifest.add_gate(gate)

        assert len(manifest.gates) == 1
        assert manifest.gates[0].name == "new-gate"


class TestDefaultGates:
    """Test default gate configurations."""

    def test_default_code_gates(self):
        """Test DEFAULT_CODE_GATES."""
        assert len(DEFAULT_CODE_GATES) == 3

        gate_names = [g.name for g in DEFAULT_CODE_GATES]
        assert "ruff" in gate_names
        assert "mypy" in gate_names
        assert "pytest" in gate_names

    def test_default_fab_gates(self):
        """Test DEFAULT_FAB_GATES."""
        assert len(DEFAULT_FAB_GATES) == 2

        gate_names = [g.name for g in DEFAULT_FAB_GATES]
        assert "fab-realism" in gate_names
        assert "fab-geometry" in gate_names


class TestManifestFactories:
    """Test manifest factory functions."""

    def test_create_code_manifest(self):
        """Test create_code_manifest factory."""
        manifest = create_code_manifest(
            issue_id="CODE-001",
            title="Code task",
            description="A code task description",
        )

        assert manifest.task.issue_id == "CODE-001"
        assert manifest.task.title == "Code task"
        assert manifest.task.job_type == "code"
        assert len(manifest.gates) == 3  # DEFAULT_CODE_GATES

    def test_create_code_manifest_with_toolchain(self):
        """Test create_code_manifest with custom toolchain."""
        manifest = create_code_manifest(
            issue_id="CODE-002",
            title="Codex task",
            description="",
            toolchain="codex",
        )

        assert manifest.toolchain == "codex"

    def test_create_fab_manifest(self):
        """Test create_fab_manifest factory."""
        manifest = create_fab_manifest(
            issue_id="FAB-001",
            title="Fab task",
            description="A 3D asset task",
        )

        assert manifest.task.issue_id == "FAB-001"
        assert manifest.task.job_type == "fab-world"
        assert manifest.toolchain == "blender-agent"
        assert manifest.requirements.gpu is True
        assert len(manifest.gates) == 2  # DEFAULT_FAB_GATES

    def test_create_drill_manifest_has_no_workbench_tag(self):
        """Test create_drill_manifest does not add workbench tags."""
        manifest = create_drill_manifest(
            issue_id="DRILL-001",
            title="Drill task",
            description="A drill task",
        )

        assert "workbench" not in manifest.task.tags

    def test_create_workbench_manifest_sets_tag(self):
        """Test create_workbench_manifest sets workbench tag."""
        manifest = create_workbench_manifest(
            issue_id="WB-001",
            title="Workbench task",
            description="A workbench task",
        )

        assert "workbench" in manifest.task.tags
        assert manifest.provider_hint == "workbench"
