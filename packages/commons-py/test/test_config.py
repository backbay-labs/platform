"""Tests for config module."""


import pytest

from segrada_commons.config.base import BaseSettings
from segrada_commons.config.db import DatabaseConfig
from segrada_commons.config.openai import LLMDeployment, OpenAIConfig
from segrada_commons.config.telemetry import TelemetryConfig


class TestBaseSettings:
    """Tests for BaseSettings."""

    def test_basic_settings(self) -> None:
        """BaseSettings loads values from init."""

        class TestSettings(BaseSettings):
            debug: bool = False
            name: str = "test"

        settings = TestSettings()
        assert settings.debug is False
        assert settings.name == "test"

    def test_from_env_with_overrides(self) -> None:
        """from_env applies overrides."""

        class TestSettings(BaseSettings):
            debug: bool = False
            name: str = "default"

        settings = TestSettings.from_env(debug=True, name="overridden")
        assert settings.debug is True
        assert settings.name == "overridden"

    def test_loads_from_env_vars(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """BaseSettings loads from environment variables."""
        monkeypatch.setenv("DEBUG", "true")
        monkeypatch.setenv("APP_NAME", "from_env")

        class TestSettings(BaseSettings):
            debug: bool = False
            app_name: str = "default"

        settings = TestSettings()
        assert settings.debug is True
        assert settings.app_name == "from_env"


class TestDatabaseConfig:
    """Tests for DatabaseConfig."""

    def test_minimal_config(self) -> None:
        """DatabaseConfig works with just DSN."""
        config = DatabaseConfig(dsn="postgresql+asyncpg://user:pass@localhost/db")
        assert config.dsn == "postgresql+asyncpg://user:pass@localhost/db"
        assert config.echo is False
        assert config.pool_size == 5

    def test_full_config(self) -> None:
        """DatabaseConfig accepts all fields."""
        config = DatabaseConfig(
            dsn="postgresql+asyncpg://localhost/db",
            echo=True,
            pool_size=10,
            max_overflow=20,
            pool_timeout=60,
            pool_recycle=1800,
        )
        assert config.echo is True
        assert config.pool_size == 10
        assert config.max_overflow == 20
        assert config.pool_timeout == 60
        assert config.pool_recycle == 1800


class TestLLMDeployment:
    """Tests for LLMDeployment."""

    def test_minimal_config(self) -> None:
        """LLMDeployment works with just model."""
        config = LLMDeployment(model="gpt-4o")
        assert config.model == "gpt-4o"
        assert config.base_url is None
        assert config.temperature == 0.4

    def test_full_config(self) -> None:
        """LLMDeployment accepts all fields."""
        config = LLMDeployment(
            model="gpt-4o",
            base_url="https://api.example.com",
            api_key="sk-test",
            temperature=0.7,
            max_tokens=1000,
            timeout=120.0,
        )
        assert config.base_url == "https://api.example.com"
        assert config.api_key == "sk-test"
        assert config.temperature == 0.7
        assert config.max_tokens == 1000
        assert config.timeout == 120.0


class TestOpenAIConfig:
    """Tests for OpenAIConfig."""

    def test_minimal_config(self) -> None:
        """OpenAIConfig works with just default."""
        config = OpenAIConfig(default=LLMDeployment(model="gpt-4o-mini"))
        assert config.default.model == "gpt-4o-mini"
        assert config.planner is None
        assert config.coach is None

    def test_get_deployment_default(self) -> None:
        """get_deployment returns default for None role."""
        config = OpenAIConfig(default=LLMDeployment(model="gpt-4o-mini"))
        deployment = config.get_deployment(None)
        assert deployment.model == "gpt-4o-mini"

    def test_get_deployment_specific_role(self) -> None:
        """get_deployment returns specific role deployment."""
        config = OpenAIConfig(
            default=LLMDeployment(model="gpt-4o-mini"),
            planner=LLMDeployment(model="gpt-4o"),
        )
        deployment = config.get_deployment("planner")
        assert deployment.model == "gpt-4o"

    def test_get_deployment_falls_back(self) -> None:
        """get_deployment falls back to default for missing role."""
        config = OpenAIConfig(default=LLMDeployment(model="gpt-4o-mini"))
        deployment = config.get_deployment("unknown_role")
        assert deployment.model == "gpt-4o-mini"


class TestTelemetryConfig:
    """Tests for TelemetryConfig."""

    def test_defaults(self) -> None:
        """TelemetryConfig has sensible defaults."""
        config = TelemetryConfig()
        assert config.log_level == "INFO"
        assert config.structured_logging is True
        assert config.otel_enabled is False

    def test_custom_config(self) -> None:
        """TelemetryConfig accepts custom values."""
        config = TelemetryConfig(
            log_level="DEBUG",
            structured_logging=False,
            service_name="test-service",
            otel_endpoint="http://localhost:4317",
            otel_enabled=True,
        )
        assert config.log_level == "DEBUG"
        assert config.structured_logging is False
        assert config.service_name == "test-service"
        assert config.otel_endpoint == "http://localhost:4317"
        assert config.otel_enabled is True

