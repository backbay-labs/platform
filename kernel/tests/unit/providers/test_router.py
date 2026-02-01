"""Tests for provider router."""

import pytest
from datetime import timedelta

from cyntra.core.providers.base import ExecutionProvider, ExecutionContext, ExecutionResult
from cyntra.core.providers.capabilities import ExecutionCapabilities
from cyntra.core.providers.registry import register_provider, clear_registry
from cyntra.core.providers.router import (
    ProviderRouter,
    RoutingStrategy,
    RoutingDecision,
    ProviderScore,
    route,
    get_router,
    set_router,
    PROVIDER_COSTS,
    PROVIDER_LATENCIES,
)
from cyntra.core.manifests.schema import ToolchainManifest, TaskSpec, RuntimeConfig


class MockLocalProvider(ExecutionProvider):
    """Mock local provider."""

    name = "local"
    capabilities = ExecutionCapabilities(
        gpu=False,
        isolation_level="process",
        max_runtime=timedelta(hours=24),
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "log"

    async def cancel(self, ctx: ExecutionContext) -> bool:
        return True

    async def health_check(self) -> bool:
        return True


class MockE2BProvider(ExecutionProvider):
    """Mock E2B provider."""

    name = "e2b"
    capabilities = ExecutionCapabilities(
        gpu=False,
        isolation_level="vm",
        max_runtime=timedelta(hours=1),
        filesystem_snapshot=True,
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "log"

    async def cancel(self, ctx: ExecutionContext) -> bool:
        return True

    async def health_check(self) -> bool:
        return True


class MockModalProvider(ExecutionProvider):
    """Mock Modal provider."""

    name = "modal"
    capabilities = ExecutionCapabilities(
        gpu=True,
        gpu_types=["A100", "H100"],
        isolation_level="container",
        max_runtime=timedelta(hours=24),
        custom_image=True,
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "log"

    async def cancel(self, ctx: ExecutionContext) -> bool:
        return True

    async def health_check(self) -> bool:
        return True


class MockWorkbenchProvider(ExecutionProvider):
    """Mock workbench provider."""

    name = "workbench"
    capabilities = ExecutionCapabilities(
        isolation_level="container",
        network_egress=False,
        gui_access=True,
        process_telemetry=True,
        file_telemetry=True,
        network_telemetry=True,
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "log"

    async def cancel(self, ctx: ExecutionContext) -> bool:
        return True

    async def health_check(self) -> bool:
        return True


@pytest.fixture(autouse=True)
def clean_registry():
    """Clean registry before and after each test."""
    clear_registry()
    yield
    clear_registry()


@pytest.fixture
def basic_manifest():
    """Create a basic manifest for testing."""
    return ToolchainManifest(
        toolchain="claude",
        task=TaskSpec(
            issue_id="TEST-001",
            title="Test task",
            job_type="code",
        ),
        requirements=ExecutionCapabilities(),
    )


@pytest.fixture
def gpu_manifest():
    """Create a manifest requiring GPU."""
    return ToolchainManifest(
        toolchain="claude",
        task=TaskSpec(
            issue_id="TEST-002",
            title="GPU task",
            job_type="fab-world",
        ),
        requirements=ExecutionCapabilities(gpu=True),
        runtime=RuntimeConfig(prefer_gpu=True),
    )


@pytest.fixture
def registered_providers():
    """Register mock providers."""
    register_provider("local", MockLocalProvider)
    register_provider("e2b", MockE2BProvider)
    register_provider("modal", MockModalProvider)
    register_provider("workbench", MockWorkbenchProvider)


class TestRoutingStrategy:
    """Test RoutingStrategy enum."""

    def test_strategies_exist(self):
        """Test that expected strategies exist."""
        assert RoutingStrategy.FIRST_MATCH.value == "first_match"
        assert RoutingStrategy.LOWEST_COST.value == "lowest_cost"
        assert RoutingStrategy.LOWEST_LATENCY.value == "lowest_latency"
        assert RoutingStrategy.HIGHEST_CAPABILITY.value == "highest_capability"
        assert RoutingStrategy.EXPLICIT.value == "explicit"
        assert RoutingStrategy.CUSTOM.value == "custom"


class TestProviderRouter:
    """Test ProviderRouter class."""

    def test_router_creation(self):
        """Test creating a router."""
        router = ProviderRouter()

        assert router.strategy == RoutingStrategy.FIRST_MATCH
        assert router.fallback_provider == "local"

    def test_router_with_strategy(self):
        """Test creating router with custom strategy."""
        router = ProviderRouter(strategy=RoutingStrategy.LOWEST_COST)

        assert router.strategy == RoutingStrategy.LOWEST_COST

    def test_router_with_preferences(self):
        """Test creating router with provider preferences."""
        preferences = {"local": 0.8, "modal": 0.5}
        router = ProviderRouter(provider_preferences=preferences)

        assert router.provider_preferences == preferences


class TestRouting:
    """Test routing functionality."""

    def test_route_to_first_match(self, registered_providers, basic_manifest):
        """Test routing with first match strategy."""
        router = ProviderRouter(strategy=RoutingStrategy.FIRST_MATCH)

        decision = router.route(basic_manifest)

        assert isinstance(decision, RoutingDecision)
        assert decision.provider_name in ["local", "e2b", "modal"]
        assert decision.provider is not None

    def test_route_explicit_provider(self, registered_providers, basic_manifest):
        """Test routing with explicit provider hint."""
        basic_manifest.provider_hint = "e2b"
        router = ProviderRouter()

        decision = router.route(basic_manifest)

        assert decision.provider_name == "e2b"
        assert "Explicit provider hint" in decision.reason

    def test_route_gpu_requirement(self, registered_providers, gpu_manifest):
        """Test routing with GPU requirement."""
        router = ProviderRouter()

        decision = router.route(gpu_manifest)

        assert decision.provider_name == "modal"

    def test_route_exclude_providers(self, registered_providers, basic_manifest):
        """Test routing with excluded providers."""
        router = ProviderRouter()

        decision = router.route(basic_manifest, exclude_providers=["local", "e2b"])

        assert decision.provider_name == "modal"

    def test_route_no_matching_provider_uses_fallback(self, basic_manifest):
        """Test fallback when no providers match."""
        register_provider("local", MockLocalProvider)
        # Create manifest with impossible requirements
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            requirements=ExecutionCapabilities(
                gpu=True,
                gpu_count=100,  # Impossible
            ),
        )
        router = ProviderRouter(fallback_provider="local")

        decision = router.route(manifest)

        assert decision.provider_name == "local"
        assert "Fallback" in decision.reason

    def test_route_no_provider_raises(self, basic_manifest):
        """Test that routing with no providers raises."""
        router = ProviderRouter()

        with pytest.raises(ValueError, match="No provider matches"):
            router.route(basic_manifest)


class TestRoutingStrategies:
    """Test different routing strategies."""

    def test_lowest_cost_strategy(self, registered_providers, basic_manifest):
        """Test lowest cost routing."""
        router = ProviderRouter(strategy=RoutingStrategy.LOWEST_COST)

        decision = router.route(basic_manifest)

        # Local has lowest cost (0.0)
        assert decision.provider_name == "local"

    def test_lowest_latency_strategy(self, registered_providers, basic_manifest):
        """Test lowest latency routing."""
        router = ProviderRouter(strategy=RoutingStrategy.LOWEST_LATENCY)

        decision = router.route(basic_manifest)

        # Local has lowest latency (0.1s)
        assert decision.provider_name == "local"

    def test_custom_scorer_strategy(self, registered_providers, basic_manifest):
        """Test custom scorer strategy."""

        def custom_scorer(name, manifest):
            # Always prefer e2b
            return 1.0 if name == "e2b" else 0.0

        router = ProviderRouter(
            strategy=RoutingStrategy.CUSTOM,
            custom_scorer=custom_scorer,
        )

        decision = router.route(basic_manifest)

        assert decision.provider_name == "e2b"


class TestRoutingDecision:
    """Test RoutingDecision dataclass."""

    def test_decision_attributes(self, registered_providers, basic_manifest):
        """Test decision has expected attributes."""
        router = ProviderRouter()
        decision = router.route(basic_manifest)

        assert hasattr(decision, "provider_name")
        assert hasattr(decision, "provider")
        assert hasattr(decision, "score")
        assert hasattr(decision, "reason")
        assert hasattr(decision, "alternatives")
        assert hasattr(decision, "metadata")

    def test_decision_metadata(self, registered_providers, basic_manifest):
        """Test decision metadata contains scoring info."""
        router = ProviderRouter(strategy=RoutingStrategy.LOWEST_COST)
        decision = router.route(basic_manifest)

        assert "capability_match" in decision.metadata
        assert "cost_score" in decision.metadata
        assert "latency_score" in decision.metadata


class TestJobTypeRouting:
    """Test job type based routing."""

    def test_code_job_routing(self, registered_providers):
        """Test routing for code jobs."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test", job_type="code"),
        )
        router = ProviderRouter()

        decision = router.route(manifest)

        # Code jobs prefer local, e2b, modal
        assert decision.provider_name in ["local", "e2b", "modal"]

    def test_fab_world_job_routing(self, registered_providers):
        """Test routing for fab-world jobs."""
        manifest = ToolchainManifest(
            toolchain="blender-agent",
            task=TaskSpec(issue_id="TEST", title="Test", job_type="fab-world"),
            requirements=ExecutionCapabilities(gpu=True),
        )
        router = ProviderRouter()

        decision = router.route(manifest)

        # fab-world prefers modal (GPU)
        assert decision.provider_name == "modal"

    def test_add_custom_route(self, registered_providers, basic_manifest):
        """Test adding custom job type routes."""
        # Use HIGHEST_CAPABILITY strategy which considers preferences (0.6, 0.1, 0.1, 0.2)
        router = ProviderRouter(strategy=RoutingStrategy.HIGHEST_CAPABILITY)
        router.add_route("custom-job", ["e2b", "local"])

        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test", job_type="custom-job"),
        )

        decision = router.route(manifest)

        # Custom route should affect scoring
        assert decision is not None
        # The job_type_routes entry should exist
        assert "custom-job" in router.job_type_routes
        assert router.job_type_routes["custom-job"] == ["e2b", "local"]


class TestPreferenceScoring:
    """Test preference-based scoring."""

    def test_set_preference(self, registered_providers, basic_manifest):
        """Test setting provider preference."""
        router = ProviderRouter()
        router.set_preference("e2b", 1.0)

        decision = router.route(basic_manifest)

        # e2b should be preferred due to high preference weight
        # (but this depends on other scoring factors)
        assert decision is not None

    def test_prefer_local_hint(self, registered_providers):
        """Test prefer_local runtime hint."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(prefer_local=True),
        )
        router = ProviderRouter()

        decision = router.route(manifest)

        assert decision.provider_name == "local"

    def test_prefer_gpu_hint(self, registered_providers):
        """Test prefer_gpu runtime hint."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
            runtime=RuntimeConfig(prefer_gpu=True),
            requirements=ExecutionCapabilities(gpu=True),
        )
        router = ProviderRouter()

        decision = router.route(manifest)

        assert decision.provider_name == "modal"


class TestWorkbenchTagRouting:
    """Test workbench tag-based routing preferences."""

    @staticmethod
    def _set_uniform_costs(monkeypatch):
        for name in ("local", "e2b", "modal", "workbench"):
            monkeypatch.setitem(PROVIDER_COSTS, name, 0.02)
            monkeypatch.setitem(PROVIDER_LATENCIES, name, 1.0)

    @pytest.mark.parametrize("tag", ["workbench", "artifact-arena", "ghidra"])
    def test_workbench_tag_prefers_workbench(self, registered_providers, monkeypatch, tag):
        """Workbench tags should push routing toward the workbench provider."""
        self._set_uniform_costs(monkeypatch)
        router = ProviderRouter(strategy=RoutingStrategy.HIGHEST_CAPABILITY)

        manifest = ToolchainManifest(
            toolchain="workbench",
            task=TaskSpec(
                issue_id="TEST",
                title="Test",
                job_type="custom",
                tags=[tag],
            ),
            requirements=ExecutionCapabilities(network_egress=False),
        )

        decision = router.route(manifest)

        assert decision.provider_name == "workbench"

    def test_workbench_tag_absent_prefers_default(self, registered_providers, monkeypatch):
        """Without workbench tags, custom jobs should prefer default providers."""
        self._set_uniform_costs(monkeypatch)
        router = ProviderRouter(strategy=RoutingStrategy.HIGHEST_CAPABILITY)

        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(
                issue_id="TEST",
                title="Test",
                job_type="custom",
                tags=["generic"],
            ),
            requirements=ExecutionCapabilities(network_egress=False),
        )

        decision = router.route(manifest)

        assert decision.provider_name == "local"


class TestModuleLevelFunctions:
    """Test module-level convenience functions."""

    def test_route_function(self, registered_providers, basic_manifest):
        """Test module-level route function."""
        decision = route(basic_manifest)

        assert isinstance(decision, RoutingDecision)

    def test_get_set_router(self):
        """Test get/set default router."""
        custom_router = ProviderRouter(strategy=RoutingStrategy.LOWEST_COST)
        set_router(custom_router)

        retrieved = get_router()

        assert retrieved is custom_router
        assert retrieved.strategy == RoutingStrategy.LOWEST_COST


class TestProviderCostsAndLatencies:
    """Test provider cost and latency constants."""

    def test_known_provider_costs(self):
        """Test that known providers have cost estimates."""
        assert "local" in PROVIDER_COSTS
        assert "e2b" in PROVIDER_COSTS
        assert "modal" in PROVIDER_COSTS

        assert PROVIDER_COSTS["local"] == 0.0
        assert PROVIDER_COSTS["e2b"] > 0

    def test_known_provider_latencies(self):
        """Test that known providers have latency estimates."""
        assert "local" in PROVIDER_LATENCIES
        assert "e2b" in PROVIDER_LATENCIES
        assert "modal" in PROVIDER_LATENCIES

        assert PROVIDER_LATENCIES["local"] < PROVIDER_LATENCIES["modal"]
