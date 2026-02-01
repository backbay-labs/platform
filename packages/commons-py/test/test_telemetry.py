"""Tests for telemetry module."""

import logging

from segrada_commons.config.telemetry import TelemetryConfig
from segrada_commons.telemetry.context import (
    clear_context,
    get_context_dict,
    get_correlation_id,
    get_request_id,
    get_user_id,
    new_correlation_id,
    set_correlation_id,
    set_request_id,
    set_user_id,
)
from segrada_commons.telemetry.logging import (
    configure_logging,
    get_logger,
    reset_logging_config,
)
from segrada_commons.telemetry.tracing import is_tracing_available, start_span


class TestContext:
    """Tests for context module."""

    def setup_method(self) -> None:
        """Clear context before each test."""
        clear_context()

    def teardown_method(self) -> None:
        """Clear context after each test."""
        clear_context()

    def test_correlation_id(self) -> None:
        """Can set and get correlation ID."""
        assert get_correlation_id() is None
        set_correlation_id("corr-123")
        assert get_correlation_id() == "corr-123"

    def test_user_id(self) -> None:
        """Can set and get user ID."""
        assert get_user_id() is None
        set_user_id("user-456")
        assert get_user_id() == "user-456"

    def test_request_id(self) -> None:
        """Can set and get request ID."""
        assert get_request_id() is None
        set_request_id("req-789")
        assert get_request_id() == "req-789"

    def test_new_correlation_id(self) -> None:
        """new_correlation_id generates and sets ID."""
        cid = new_correlation_id()
        assert cid is not None
        assert get_correlation_id() == cid

    def test_get_context_dict(self) -> None:
        """get_context_dict returns all set values."""
        set_correlation_id("corr-123")
        set_user_id("user-456")
        set_request_id("req-789")

        ctx = get_context_dict()
        assert ctx["correlation_id"] == "corr-123"
        assert ctx["user_id"] == "user-456"
        assert ctx["request_id"] == "req-789"

    def test_get_context_dict_excludes_none(self) -> None:
        """get_context_dict excludes None values."""
        set_correlation_id("corr-123")
        # user_id and request_id are None

        ctx = get_context_dict()
        assert "correlation_id" in ctx
        assert "user_id" not in ctx
        assert "request_id" not in ctx

    def test_clear_context(self) -> None:
        """clear_context resets all values."""
        set_correlation_id("corr-123")
        set_user_id("user-456")
        set_request_id("req-789")

        clear_context()

        assert get_correlation_id() is None
        assert get_user_id() is None
        assert get_request_id() is None


class TestLogging:
    """Tests for logging module."""

    def setup_method(self) -> None:
        """Reset logging config before each test."""
        reset_logging_config()

    def teardown_method(self) -> None:
        """Reset logging config after each test."""
        reset_logging_config()

    def test_get_logger(self) -> None:
        """get_logger returns a Logger instance."""
        logger = get_logger("test.module")
        assert isinstance(logger, logging.Logger)
        assert logger.name == "test.module"

    def test_get_logger_root(self) -> None:
        """get_logger with None returns root logger."""
        logger = get_logger(None)
        assert logger.name == "root"

    def test_configure_logging_structured(self) -> None:
        """configure_logging sets up structured logging."""
        config = TelemetryConfig(
            log_level="DEBUG",
            structured_logging=True,
            service_name="test-service",
        )
        configure_logging(config)

        logger = get_logger("test")
        assert logger.level == logging.DEBUG or logging.getLogger().level == logging.DEBUG

    def test_configure_logging_human_readable(self) -> None:
        """configure_logging can use human-readable format."""
        config = TelemetryConfig(
            log_level="INFO",
            structured_logging=False,
        )
        configure_logging(config)

        logger = get_logger("test")
        # Just verify it doesn't crash
        assert logger is not None

    def test_configure_logging_idempotent(self) -> None:
        """configure_logging only configures once."""
        config1 = TelemetryConfig(log_level="DEBUG")
        config2 = TelemetryConfig(log_level="ERROR")

        configure_logging(config1)
        configure_logging(config2)  # Should be ignored

        # Level should still be DEBUG from first call
        root = logging.getLogger()
        assert root.level == logging.DEBUG


class TestTracing:
    """Tests for tracing module."""

    def test_is_tracing_available(self) -> None:
        """is_tracing_available returns bool."""
        result = is_tracing_available()
        assert isinstance(result, bool)

    def test_start_span_without_tracer(self) -> None:
        """start_span works without tracer configured."""
        with start_span("test.operation", {"key": "value"}) as span:
            # span is None when tracing not configured
            assert span is None

    def test_start_span_context_manager(self) -> None:
        """start_span can be used as context manager."""
        # Should not raise even without tracer
        with start_span("test.operation"):
            pass

