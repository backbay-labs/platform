"""Pytest configuration for segrada_commons tests."""

import pytest


@pytest.fixture(autouse=True)
def reset_logging() -> None:
    """Reset logging configuration between tests."""
    from segrada_commons.telemetry.logging import reset_logging_config

    reset_logging_config()
    yield
    reset_logging_config()


@pytest.fixture(autouse=True)
def clear_context() -> None:
    """Clear context variables between tests."""
    from segrada_commons.telemetry.context import clear_context

    clear_context()
    yield
    clear_context()
