"""Configuration management for Glia Coach MCP Server."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings  # type: ignore[import-not-found]


class Settings(BaseSettings):  # type: ignore[misc]
    """Application settings loaded from environment variables."""

    # Server settings
    server_host: str = Field(default="0.0.0.0", alias="MCP_SERVER_HOST")
    server_port: int = Field(default=8000, alias="MCP_SERVER_PORT")

    # Authentication mode
    auth_mode: Literal["dev", "oauth"] = Field(default="dev", alias="AUTH_MODE")

    # Dev mode API key
    dev_api_key: str = Field(default="glia-dev-key-change-me", alias="DEV_API_KEY")

    # Glia API settings
    glia_api_url: str = Field(default="http://localhost:8080", alias="GLIA_API_URL")
    glia_api_key: str = Field(default="", alias="GLIA_API_KEY")

    # OAuth 2.1 settings
    oauth_issuer: str = Field(default="", alias="OAUTH_ISSUER")
    oauth_client_id: str = Field(default="", alias="OAUTH_CLIENT_ID")
    oauth_client_secret: str = Field(default="", alias="OAUTH_CLIENT_SECRET")

    # Web UI bundle URL
    web_ui_url: str = Field(default="http://localhost:5173", alias="WEB_UI_URL")

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()
