"""Pytest configuration for Glia Coach MCP Server tests."""

import pytest


@pytest.fixture
def mock_settings():
    """Provide mock settings for testing."""
    from src.config import Settings

    return Settings(
        server_host="127.0.0.1",
        server_port=8000,
        auth_mode="dev",
        dev_api_key="test-key",
        glia_api_url="http://localhost:8080",
        web_ui_url="http://localhost:5173",
    )
