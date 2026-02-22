"""Tests for toolchain adapters."""

import asyncio
from datetime import UTC, datetime

import pytest

from cyntra.core.adapters import ClaudeAdapter, CodexAdapter, CrushAdapter, get_adapter
from cyntra.core.adapters.base import PatchProof
from cyntra.core.adapters.codex import CodexOutputStallError, _has_meaningful_output
from cyntra.core.adapters.telemetry import TelemetryWriter


@pytest.fixture
def sample_manifest() -> dict:
    """Create a sample task manifest."""
    return {
        "schema_version": "1.0.0",
        "workcell_id": "wc-42-20250117T120000Z",
        "issue": {
            "id": "42",
            "title": "Add user authentication",
            "description": "Implement JWT-based auth with refresh tokens",
            "acceptance_criteria": [
                "Users can log in with email/password",
                "JWT tokens are issued on successful login",
                "Refresh tokens extend session",
            ],
            "context_files": ["src/auth/", "src/middleware/"],
            "forbidden_paths": ["src/auth/secrets.ts", "migrations/"],
        },
        "toolchain": "codex",
        "toolchain_config": {
            "model": "gpt-5.2",
        },
        "quality_gates": {
            "test": "pytest",
            "typecheck": "mypy .",
            "lint": "ruff check .",
        },
        "branch_name": "wc/42/20250117T120000Z",
    }


class _FakeStdin:
    def __init__(self) -> None:
        self.buffer = b""
        self.closed = False

    def write(self, data: bytes) -> None:
        self.buffer += data

    async def drain(self) -> None:
        return

    def close(self) -> None:
        self.closed = True


class _SequencedStream:
    def __init__(self, sequence: list[tuple[float, bytes]]) -> None:
        self._sequence = list(sequence)

    async def read(self, _size: int) -> bytes:
        if not self._sequence:
            return b""
        delay, payload = self._sequence.pop(0)
        if delay > 0:
            await asyncio.sleep(delay)
        return payload


class _FakeProcess:
    def __init__(
        self,
        *,
        stdout_sequence: list[tuple[float, bytes]],
        stderr_sequence: list[tuple[float, bytes]] | None = None,
        wait_delay_seconds: float = 0.0,
        exit_code: int = 0,
    ) -> None:
        self.stdin = _FakeStdin()
        self.stdout = _SequencedStream(stdout_sequence)
        self.stderr = _SequencedStream(stderr_sequence or [(0.0, b"")])
        self.returncode: int | None = None
        self._wait_delay_seconds = wait_delay_seconds
        self._exit_code = exit_code

    async def wait(self) -> int:
        if self._wait_delay_seconds > 0:
            await asyncio.sleep(self._wait_delay_seconds)
        self.returncode = self._exit_code
        return self._exit_code

    def kill(self) -> None:
        self.returncode = -9


class TestCodexAdapter:
    """Tests for CodexAdapter."""

    def test_init_default_config(self) -> None:
        """Should initialize with default config."""
        adapter = CodexAdapter()

        assert adapter.name == "codex"
        assert adapter.default_model == "gpt-5.3-codex"
        assert adapter.approval_mode == "full-auto"
        assert adapter.quiescence_timeout_seconds == 300.0
        assert adapter.stall_exit_grace_seconds == 15.0
        assert adapter.post_exit_stream_drain_seconds == 30.0

    def test_init_custom_config(self) -> None:
        """Should accept custom config."""
        adapter = CodexAdapter(
            {
                "model": "gpt-4o",
                "approval_mode": "suggest",
                "quiescence_timeout_seconds": "45",
                "stall_confirmation_seconds": "1.5",
                "stall_exit_grace_seconds": "9",
                "post_exit_stream_drain_seconds": "12",
            }
        )

        assert adapter.default_model == "gpt-4o"
        assert adapter.approval_mode == "suggest"
        assert adapter.quiescence_timeout_seconds == 45.0
        assert adapter.stall_confirmation_seconds == 1.5
        assert adapter.stall_exit_grace_seconds == 9.0
        assert adapter.post_exit_stream_drain_seconds == 12.0

    def test_resolve_quiescence_timeout_with_effort_and_model_overrides(self, sample_manifest: dict) -> None:
        """Model policy should override effort/default timeout when configured."""
        adapter = CodexAdapter(
            {
                "quiescence_timeout_seconds": 90,
                "quiescence_timeout_seconds_by_reasoning_effort": {"medium": 180},
                "quiescence_timeout_seconds_by_model": {"gpt-5.2": 360},
            }
        )
        timeout = adapter._resolve_quiescence_timeout_seconds(sample_manifest)
        assert timeout == 360.0

    def test_resolve_quiescence_timeout_ignores_invalid_policy_values(self) -> None:
        """Invalid timeout map values should be skipped safely."""
        adapter = CodexAdapter(
            {
                "quiescence_timeout_seconds": 75,
                "quiescence_timeout_seconds_by_model": {
                    "gpt-5.3-codex": "bad",
                    "gpt-5.2-codex": -1,
                    "gpt-5.2": 240,
                },
            }
        )
        assert adapter.quiescence_timeout_seconds_by_model == {"gpt-5.2": 240.0}

    def test_build_prompt(self, sample_manifest: dict) -> None:
        """Should build a well-formatted prompt."""
        adapter = CodexAdapter()
        prompt = adapter._build_prompt(sample_manifest)

        assert "Add user authentication" in prompt
        assert "JWT-based auth" in prompt
        assert "Acceptance Criteria" in prompt
        assert "Forbidden Paths" in prompt
        assert "src/auth/secrets.ts" in prompt
        assert "Quality Gates" in prompt
        assert "pytest" in prompt

    def test_estimate_cost(self, sample_manifest: dict) -> None:
        """Should estimate cost correctly."""
        adapter = CodexAdapter()
        estimate = adapter.estimate_cost(sample_manifest)

        assert estimate.model == "gpt-5.2"
        assert estimate.estimated_tokens == 50000  # default
        assert estimate.estimated_cost_usd > 0

    def test_build_command(self) -> None:
        """Should build correct command."""
        adapter = CodexAdapter()

        cmd = adapter._build_command("gpt-5.2")

        assert cmd[0] == "codex"
        assert cmd[1] == "exec"
        assert "-" in cmd  # prompt read from stdin
        assert "--sandbox" in cmd
        assert "workspace-write" in cmd
        assert "--full-auto" in cmd
        assert "--json" in cmd
        assert "--config" in cmd
        assert any("model_reasoning_effort" in str(x) for x in cmd)
        assert "--model" in cmd
        assert "gpt-5.2" in cmd

    def test_parse_diff_stats(self) -> None:
        """Should parse git diff stats correctly."""
        adapter = CodexAdapter()

        # Normal output
        stats = " 3 files changed, 42 insertions(+), 12 deletions(-)"
        files, ins, dels = adapter._parse_diff_stats(stats)
        assert files == 3
        assert ins == 42
        assert dels == 12

        # Single file
        stats = " 1 file changed, 5 insertions(+)"
        files, ins, dels = adapter._parse_diff_stats(stats)
        assert files == 1
        assert ins == 5
        assert dels == 0

        # Empty
        files, ins, dels = adapter._parse_diff_stats("")
        assert files == 0
        assert ins == 0
        assert dels == 0

    def test_check_forbidden_paths(self) -> None:
        """Should detect forbidden path violations."""
        adapter = CodexAdapter()

        files = ["src/auth/login.ts", "src/auth/secrets.ts", "src/api/routes.ts"]
        forbidden = ["src/auth/secrets.ts", "migrations/"]

        violations = adapter._check_forbidden_paths(files, forbidden)

        assert "src/auth/secrets.ts" in violations
        assert "src/auth/login.ts" not in violations

    def test_check_forbidden_paths_with_wildcards(self) -> None:
        """Should handle glob-like patterns."""
        adapter = CodexAdapter()

        files = ["migrations/001_init.sql", "migrations/002_users.sql", "src/db.ts"]
        forbidden = ["migrations/"]

        violations = adapter._check_forbidden_paths(files, forbidden)

        assert "migrations/001_init.sql" in violations
        assert "migrations/002_users.sql" in violations
        assert len(violations) == 2

    def test_classify_risk_critical(self) -> None:
        """Should classify as critical when forbidden paths violated."""
        adapter = CodexAdapter()
        patch_info = {
            "forbidden_path_violations": ["src/secrets.ts"],
            "files_modified": [],
            "diff_stats": {"insertions": 0, "deletions": 0},
        }

        risk = adapter._classify_risk(patch_info, {})
        assert risk == "critical"

    def test_classify_risk_high_sensitive_files(self) -> None:
        """Should classify as high risk for sensitive files."""
        adapter = CodexAdapter()
        patch_info = {
            "forbidden_path_violations": [],
            "files_modified": ["src/auth/password.ts"],
            "diff_stats": {"insertions": 10, "deletions": 5},
        }

        risk = adapter._classify_risk(patch_info, {})
        assert risk == "high"

    def test_classify_risk_high_large_changes(self) -> None:
        """Should classify as high risk for large changes."""
        adapter = CodexAdapter()
        patch_info = {
            "forbidden_path_violations": [],
            "files_modified": ["src/utils.ts"],
            "diff_stats": {"insertions": 400, "deletions": 200},
        }

        risk = adapter._classify_risk(patch_info, {})
        assert risk == "high"

    def test_classify_risk_low(self) -> None:
        """Should classify as low risk for small safe changes."""
        adapter = CodexAdapter()
        patch_info = {
            "forbidden_path_violations": [],
            "files_modified": ["src/utils.ts"],
            "diff_stats": {"insertions": 10, "deletions": 5},
        }

        risk = adapter._classify_risk(patch_info, {})
        assert risk == "low"

    def test_stall_timeout_proof_has_deterministic_reason(self, sample_manifest: dict) -> None:
        """Stall timeout proofs should expose a stable machine-readable reason."""
        adapter = CodexAdapter()
        proof = adapter._create_stall_timeout_proof(
            sample_manifest,
            datetime.now(UTC),
            heartbeat_timeout_seconds=37.5,
        )

        assert proof.status == "timeout"
        assert proof.metadata.get("timeout_reason") == "prompt_stall_no_output"
        assert proof.metadata.get("heartbeat_timeout_seconds") == 37.5
        assert proof.verification.get("blocking_failures") == ["prompt_stall_no_output"]

    def test_has_meaningful_output_filters_spinner_and_whitespace(self) -> None:
        """Heartbeat should ignore spinner/control frames and blank chunks."""
        assert _has_meaningful_output("\x1b[2K\r") is False
        assert _has_meaningful_output(" \n\t\r ") is False
        assert _has_meaningful_output("updated 2 files") is True

    @pytest.mark.asyncio
    async def test_stream_output_allows_post_exit_stdout_drain(self, tmp_path) -> None:
        """Completion should not be misclassified as stall while stdout drains post-exit."""
        adapter = CodexAdapter(
            {
                "quiescence_timeout_seconds": 0.05,
                "stall_confirmation_seconds": 0.0,
                "post_exit_stream_drain_seconds": 0.4,
            }
        )
        telemetry = TelemetryWriter(tmp_path / "telemetry.jsonl")
        process = _FakeProcess(
            stdout_sequence=[(0.12, b"final assistant summary"), (0.0, b"")],
            stderr_sequence=[(0.0, b"")],
            wait_delay_seconds=0.01,
            exit_code=0,
        )

        stdout, stderr = await adapter._stream_output_with_telemetry(
            process=process,
            telemetry=telemetry,
            stdin_data=b"prompt",
            timeout_seconds=2.0,
            quiescence_timeout_seconds=0.05,
        )

        assert "final assistant summary" in stdout
        assert stderr == ""

    @pytest.mark.asyncio
    async def test_stream_output_stalls_when_post_exit_stream_never_drains(self, tmp_path) -> None:
        """When stdout remains stuck after process exit, raise deterministic stall error."""
        adapter = CodexAdapter(
            {
                "quiescence_timeout_seconds": 0.05,
                "stall_confirmation_seconds": 0.0,
                "post_exit_stream_drain_seconds": 0.05,
                "stall_exit_grace_seconds": 0.02,
            }
        )
        telemetry = TelemetryWriter(tmp_path / "telemetry.jsonl")
        process = _FakeProcess(
            stdout_sequence=[(0.5, b"late output that should not arrive in time")],
            stderr_sequence=[(0.0, b"")],
            wait_delay_seconds=0.01,
            exit_code=0,
        )

        with pytest.raises(CodexOutputStallError) as exc_info:
            await adapter._stream_output_with_telemetry(
                process=process,
                telemetry=telemetry,
                stdin_data=b"prompt",
                timeout_seconds=2.0,
                quiescence_timeout_seconds=0.05,
            )

        assert exc_info.value.timeout_seconds == pytest.approx(0.05, abs=0.02)


class TestClaudeAdapter:
    """Tests for ClaudeAdapter."""

    def test_init_default_config(self) -> None:
        """Should initialize with default config."""
        adapter = ClaudeAdapter()

        assert adapter.name == "claude"
        assert adapter.default_model == "opus"
        assert adapter.default_effort_level == "high"
        assert adapter.skip_permissions is True

    def test_estimate_cost(self, sample_manifest: dict) -> None:
        """Should estimate cost correctly."""
        adapter = ClaudeAdapter()
        estimate = adapter.estimate_cost(sample_manifest)

        assert estimate.estimated_tokens == 50000
        assert estimate.estimated_cost_usd > 0


class TestCrushAdapter:
    """Tests for CrushAdapter (Charmbracelet Crush)."""

    def test_init_default_config(self) -> None:
        """Should initialize with default config."""
        adapter = CrushAdapter()

        assert adapter.name == "crush"
        assert (
            "claude" in adapter.default_model.lower() or "sonnet" in adapter.default_model.lower()
        )
        assert adapter.auto_approve is True
        assert adapter.provider == "anthropic"

    def test_init_custom_config(self) -> None:
        """Should accept custom config."""
        adapter = CrushAdapter(
            {
                "model": "gpt-4o",
                "provider": "openai",
                "auto_approve": False,
            }
        )

        assert adapter.default_model == "gpt-4o"
        assert adapter.provider == "openai"
        assert adapter.auto_approve is False

    def test_estimate_cost_anthropic(self, sample_manifest: dict) -> None:
        """Should estimate cost correctly for Anthropic models."""
        adapter = CrushAdapter()
        estimate = adapter.estimate_cost(sample_manifest)

        assert estimate.estimated_tokens == 50000
        assert estimate.estimated_cost_usd > 0

    def test_estimate_cost_openai(self, sample_manifest: dict) -> None:
        """Should estimate cost correctly for OpenAI models."""
        sample_manifest["toolchain_config"] = {"model": "gpt-4o"}
        adapter = CrushAdapter()
        estimate = adapter.estimate_cost(sample_manifest)

        assert estimate.model == "gpt-4o"
        assert estimate.estimated_cost_usd > 0

    def test_estimate_cost_deepseek(self, sample_manifest: dict) -> None:
        """Should estimate cost correctly for Deepseek models."""
        sample_manifest["toolchain_config"] = {"model": "deepseek-chat"}
        adapter = CrushAdapter()
        estimate = adapter.estimate_cost(sample_manifest)

        assert estimate.model == "deepseek-chat"
        # Deepseek is cheap
        assert estimate.estimated_cost_usd < 1.0

    def test_build_prompt(self, sample_manifest: dict) -> None:
        """Should build a well-formatted prompt."""
        adapter = CrushAdapter()
        prompt = adapter._build_prompt(sample_manifest)

        assert "Add user authentication" in prompt
        assert "JWT-based auth" in prompt
        assert "Acceptance Criteria" in prompt

    def test_classify_risk_critical(self) -> None:
        """Should classify as critical when forbidden paths violated."""
        adapter = CrushAdapter()
        patch_info = {
            "forbidden_path_violations": ["src/secrets.ts"],
            "files_modified": [],
            "diff_stats": {"insertions": 0, "deletions": 0},
        }

        risk = adapter._classify_risk(patch_info)
        assert risk == "critical"

    def test_classify_risk_high_sensitive_files(self) -> None:
        """Should classify as high risk for sensitive files."""
        adapter = CrushAdapter()
        patch_info = {
            "forbidden_path_violations": [],
            "files_modified": ["src/auth/password.ts"],
            "diff_stats": {"insertions": 10, "deletions": 5},
        }

        risk = adapter._classify_risk(patch_info)
        assert risk == "high"


class TestGetAdapter:
    """Tests for get_adapter helper."""

    def test_get_codex(self) -> None:
        """Should return CodexAdapter for 'codex'."""
        adapter = get_adapter("codex")
        assert adapter is not None
        assert isinstance(adapter, CodexAdapter)

    def test_get_claude(self) -> None:
        """Should return ClaudeAdapter for 'claude'."""
        adapter = get_adapter("claude")
        assert adapter is not None
        assert isinstance(adapter, ClaudeAdapter)

    def test_get_crush(self) -> None:
        """Should return CrushAdapter for 'crush'."""
        adapter = get_adapter("crush")
        assert adapter is not None
        assert isinstance(adapter, CrushAdapter)

    def test_get_unknown(self) -> None:
        """Should return None for unknown adapter."""
        adapter = get_adapter("unknown")
        assert adapter is None

    def test_case_insensitive(self) -> None:
        """Should be case-insensitive."""
        assert get_adapter("CODEX") is not None
        assert get_adapter("Claude") is not None
        assert get_adapter("CRUSH") is not None


class TestPatchProof:
    """Tests for PatchProof dataclass."""

    def test_to_dict(self) -> None:
        """Should serialize to dictionary."""
        proof = PatchProof(
            schema_version="1.0.0",
            workcell_id="wc-42",
            issue_id="42",
            status="success",
            patch={"files_modified": ["file.ts"]},
            verification={"all_passed": True},
            metadata={"toolchain": "codex"},
            confidence=0.9,
            risk_classification="low",
        )

        d = proof.to_dict()

        assert d["schema_version"] == "1.0.0"
        assert d["workcell_id"] == "wc-42"
        assert d["status"] == "success"
        assert d["confidence"] == 0.9
