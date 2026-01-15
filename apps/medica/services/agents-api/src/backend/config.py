"""Application configuration for the backend service.

Loads settings from environment variables with sensible defaults.
Uses segrada_commons BaseSettings for consistent config patterns.
"""

from functools import lru_cache

from pydantic_settings import SettingsConfigDict
from segrada_commons import (
    BaseSettings,
    DatabaseConfig,
    OpenAIConfig,
    TelemetryConfig,
)
from segrada_commons.config.openai import LLMDeployment
from segrada_agents import AgentSettings


class AppSettings(BaseSettings):
    """Main application settings.

    All settings can be overridden via environment variables with
    the BACKEND_ prefix and __ for nested values.

    Example:
        BACKEND_DB__DSN=postgresql+asyncpg://...
        BACKEND_OPENAI__DEFAULT__MODEL=gpt-4o
    """

    model_config = SettingsConfigDict(
        env_prefix="BACKEND_",
        env_nested_delimiter="__",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Environment
    env: str = "dev"
    debug: bool = False

    # Database
    db: DatabaseConfig = DatabaseConfig(
        dsn="postgresql+asyncpg://localhost:5432/segrada"
    )

    # Telemetry
    telemetry: TelemetryConfig = TelemetryConfig(
        service_name="segrada-backend",
        log_level="INFO",
        structured_logging=False,  # Human-readable for dev
    )

    # OpenAI / LLM
    openai: OpenAIConfig = OpenAIConfig(
        default=LLMDeployment(model="gpt-4o"),
    )

    # Auth (MVP: stub mode)
    auth_required: bool = False
    jwt_issuer: str | None = None
    jwt_audience: str | None = None
    jwks_url: str | None = None

    # Server
    host: str = "0.0.0.0"
    port: int = 8000

    def to_agent_settings(self) -> AgentSettings:
        """Convert app settings to agent settings.

        This allows the backend to configure the agent service
        using its own environment variables.
        """
        return AgentSettings(
            llm=self.openai,
        )


@lru_cache
def get_settings() -> AppSettings:
    """Get cached application settings.

    Settings are loaded once and cached for the lifetime of the process.
    This ensures consistent configuration across the application.

    Returns:
        Configured AppSettings instance.
    """
    return AppSettings()
