"""Tests for provider registry."""

import pytest
from datetime import timedelta
from unittest.mock import MagicMock, AsyncMock

from cyntra.core.providers.base import ExecutionProvider, ExecutionContext, ExecutionResult
from cyntra.core.providers.capabilities import ExecutionCapabilities
from cyntra.core.providers.registry import (
    register_provider,
    unregister_provider,
    get_provider,
    list_providers,
    get_provider_class,
    get_providers_by_capability,
    clear_registry,
    clear_instances,
    ProviderRegistry,
)


class MockProvider(ExecutionProvider):
    """Mock provider for testing."""

    name = "mock"
    capabilities = ExecutionCapabilities(
        gpu=False,
        isolation_level="process",
        network_egress=True,
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "log line"

    async def cancel(self, ctx: ExecutionContext) -> bool:
        return True

    async def health_check(self) -> bool:
        return True


class MockGPUProvider(ExecutionProvider):
    """Mock GPU provider for testing."""

    name = "mock-gpu"
    capabilities = ExecutionCapabilities(
        gpu=True,
        gpu_types=["A100", "H100"],
        isolation_level="container",
        max_runtime=timedelta(hours=24),
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        return ExecutionResult(status="success", exit_code=0)

    async def stream_logs(self, ctx: ExecutionContext):
        yield "gpu log"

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


class TestProviderRegistration:
    """Test provider registration functions."""

    def test_register_provider(self):
        """Test registering a provider."""
        register_provider("mock", MockProvider)

        assert "mock" in list_providers()

    def test_register_duplicate_raises(self):
        """Test that duplicate registration raises."""
        register_provider("mock", MockProvider)

        with pytest.raises(ValueError, match="already registered"):
            register_provider("mock", MockProvider)

    def test_register_duplicate_with_override(self):
        """Test that override allows duplicate registration."""
        register_provider("mock", MockProvider)
        register_provider("mock", MockGPUProvider, override=True)

        # Should have the new provider
        cls = get_provider_class("mock")
        assert cls == MockGPUProvider

    def test_unregister_provider(self):
        """Test unregistering a provider."""
        register_provider("mock", MockProvider)
        unregister_provider("mock")

        assert "mock" not in list_providers()

    def test_unregister_nonexistent_no_error(self):
        """Test that unregistering nonexistent provider doesn't error."""
        unregister_provider("nonexistent")  # Should not raise

    def test_list_providers_empty(self):
        """Test listing providers when none registered."""
        providers = list_providers()

        assert providers == []

    def test_list_providers_multiple(self):
        """Test listing multiple providers."""
        register_provider("mock1", MockProvider)
        register_provider("mock2", MockGPUProvider)

        providers = list_providers()

        assert len(providers) == 2
        assert "mock1" in providers
        assert "mock2" in providers


class TestProviderRetrieval:
    """Test provider retrieval functions."""

    def test_get_provider(self):
        """Test getting a provider instance."""
        register_provider("mock", MockProvider)

        provider = get_provider("mock")

        assert isinstance(provider, MockProvider)
        assert provider.name == "mock"

    def test_get_provider_not_found(self):
        """Test getting nonexistent provider raises."""
        with pytest.raises(KeyError, match="not registered"):
            get_provider("nonexistent")

    def test_get_provider_with_config(self):
        """Test getting provider with config."""
        register_provider("mock", MockProvider)

        provider = get_provider("mock", config={"key": "value"})

        assert provider.config == {"key": "value"}

    def test_get_provider_caching(self):
        """Test that providers are cached by default."""
        register_provider("mock", MockProvider)

        provider1 = get_provider("mock")
        provider2 = get_provider("mock")

        assert provider1 is provider2

    def test_get_provider_no_caching(self):
        """Test getting new instance with cached=False."""
        register_provider("mock", MockProvider)

        provider1 = get_provider("mock")
        provider2 = get_provider("mock", cached=False)

        assert provider1 is not provider2

    def test_get_provider_class(self):
        """Test getting provider class without instantiation."""
        register_provider("mock", MockProvider)

        cls = get_provider_class("mock")

        assert cls == MockProvider

    def test_get_provider_class_not_found(self):
        """Test getting nonexistent provider class raises."""
        with pytest.raises(KeyError, match="not registered"):
            get_provider_class("nonexistent")


class TestCapabilityBasedLookup:
    """Test capability-based provider lookup."""

    def test_get_providers_by_capability_empty(self):
        """Test lookup with no matching providers."""
        requirements = ExecutionCapabilities(gpu=True)

        matches = get_providers_by_capability(requirements)

        assert matches == []

    def test_get_providers_by_capability_match(self):
        """Test lookup with matching provider."""
        register_provider("mock-gpu", MockGPUProvider)
        requirements = ExecutionCapabilities(gpu=True)

        matches = get_providers_by_capability(requirements)

        assert len(matches) == 1
        assert matches[0][0] == "mock-gpu"
        assert matches[0][1] == MockGPUProvider

    def test_get_providers_by_capability_no_match(self):
        """Test lookup with non-matching provider."""
        register_provider("mock", MockProvider)  # No GPU
        requirements = ExecutionCapabilities(gpu=True)

        matches = get_providers_by_capability(requirements)

        assert matches == []

    def test_get_providers_by_capability_multiple(self):
        """Test lookup with multiple matching providers."""
        register_provider("mock1", MockProvider)
        register_provider("mock2", MockProvider)
        requirements = ExecutionCapabilities()  # Empty requirements

        matches = get_providers_by_capability(requirements)

        assert len(matches) == 2


class TestRegistryClear:
    """Test registry clearing functions."""

    def test_clear_registry(self):
        """Test clearing entire registry."""
        register_provider("mock", MockProvider)
        get_provider("mock")  # Create instance

        clear_registry()

        assert list_providers() == []

    def test_clear_instances(self):
        """Test clearing only instances."""
        register_provider("mock", MockProvider)
        provider1 = get_provider("mock")

        clear_instances()

        # Provider should still be registered
        assert "mock" in list_providers()
        # But new instance should be created
        provider2 = get_provider("mock")
        assert provider1 is not provider2


class TestProviderRegistryClass:
    """Test ProviderRegistry class."""

    def test_registry_register(self):
        """Test registry instance registration."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)

        assert "mock" in registry.list()

    def test_registry_register_duplicate_raises(self):
        """Test duplicate registration raises."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)

        with pytest.raises(ValueError):
            registry.register("mock", MockProvider)

    def test_registry_register_override(self):
        """Test registration with override."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)
        registry.register("mock", MockGPUProvider, override=True)

        # New class should be registered
        provider = registry.get("mock")
        assert isinstance(provider, MockGPUProvider)

    def test_registry_unregister(self):
        """Test registry instance unregistration."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)
        registry.unregister("mock")

        assert "mock" not in registry.list()

    def test_registry_get(self):
        """Test getting provider from registry instance."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)

        provider = registry.get("mock")

        assert isinstance(provider, MockProvider)

    def test_registry_get_cached(self):
        """Test registry caching."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)

        provider1 = registry.get("mock")
        provider2 = registry.get("mock")

        assert provider1 is provider2

    def test_registry_get_uncached(self):
        """Test registry without caching."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)

        provider1 = registry.get("mock")
        provider2 = registry.get("mock", cached=False)

        assert provider1 is not provider2

    def test_registry_get_by_capability(self):
        """Test capability-based lookup on registry instance."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)
        registry.register("mock-gpu", MockGPUProvider)

        requirements = ExecutionCapabilities(gpu=True)
        matches = registry.get_by_capability(requirements)

        assert len(matches) == 1
        assert matches[0][0] == "mock-gpu"

    def test_registry_clear(self):
        """Test clearing registry instance."""
        registry = ProviderRegistry()
        registry.register("mock", MockProvider)
        registry.get("mock")  # Create instance

        registry.clear()

        assert registry.list() == []

    def test_registry_isolation(self):
        """Test that registry instances are isolated."""
        registry1 = ProviderRegistry()
        registry2 = ProviderRegistry()

        registry1.register("mock", MockProvider)

        assert "mock" in registry1.list()
        assert "mock" not in registry2.list()
