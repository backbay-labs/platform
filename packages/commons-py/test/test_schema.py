"""Tests for schema module."""

import pytest
from pydantic import ValidationError

from segrada_commons.schema.base import BaseSchema
from segrada_commons.schema.errors import ErrorCode, ErrorPayload, ServiceError


class TestBaseSchema:
    """Tests for BaseSchema."""

    def test_basic_model(self) -> None:
        """BaseSchema works as a base class."""

        class TestModel(BaseSchema):
            name: str
            value: int

        model = TestModel(name="test", value=42)
        assert model.name == "test"
        assert model.value == 42

    def test_extra_fields_ignored(self) -> None:
        """Extra fields are ignored per config."""

        class TestModel(BaseSchema):
            name: str

        model = TestModel(name="test", extra_field="ignored")  # type: ignore[call-arg]
        assert model.name == "test"
        assert not hasattr(model, "extra_field")

    def test_strips_whitespace(self) -> None:
        """String fields have whitespace stripped."""

        class TestModel(BaseSchema):
            name: str

        model = TestModel(name="  test  ")
        assert model.name == "test"

    def test_to_dict(self) -> None:
        """to_dict returns dictionary representation."""

        class TestModel(BaseSchema):
            name: str
            value: int

        model = TestModel(name="test", value=42)
        result = model.to_dict()
        assert result == {"name": "test", "value": 42}

    def test_to_json(self) -> None:
        """to_json returns JSON string."""

        class TestModel(BaseSchema):
            name: str

        model = TestModel(name="test")
        result = model.to_json()
        assert '"name":"test"' in result or '"name": "test"' in result

    def test_validate_assignment(self) -> None:
        """Assignment validation is enabled."""

        class TestModel(BaseSchema):
            value: int

        model = TestModel(value=42)
        with pytest.raises(ValidationError):
            model.value = "not an int"  # type: ignore[assignment]


class TestErrorCode:
    """Tests for ErrorCode enum."""

    def test_client_error_codes(self) -> None:
        """Client error codes exist."""
        assert ErrorCode.VALIDATION_ERROR.value == "validation_error"
        assert ErrorCode.NOT_FOUND.value == "not_found"
        assert ErrorCode.PERMISSION_DENIED.value == "permission_denied"
        assert ErrorCode.RATE_LIMITED.value == "rate_limited"

    def test_server_error_codes(self) -> None:
        """Server error codes exist."""
        assert ErrorCode.INTERNAL_ERROR.value == "internal_error"
        assert ErrorCode.DEPENDENCY_FAILURE.value == "dependency_failure"


class TestErrorPayload:
    """Tests for ErrorPayload model."""

    def test_minimal_payload(self) -> None:
        """ErrorPayload works with minimal fields."""
        payload = ErrorPayload(
            code=ErrorCode.NOT_FOUND,
            message="Resource not found",
        )
        assert payload.code == ErrorCode.NOT_FOUND
        assert payload.message == "Resource not found"
        assert payload.details is None
        assert payload.request_id is None

    def test_full_payload(self) -> None:
        """ErrorPayload works with all fields."""
        payload = ErrorPayload(
            code=ErrorCode.VALIDATION_ERROR,
            message="Invalid input",
            details={"field": "email", "reason": "invalid format"},
            request_id="req-123",
        )
        assert payload.details == {"field": "email", "reason": "invalid format"}
        assert payload.request_id == "req-123"


class TestServiceError:
    """Tests for ServiceError exception."""

    def test_basic_error(self) -> None:
        """ServiceError can be raised and caught."""
        error = ServiceError(
            code=ErrorCode.NOT_FOUND,
            message="User not found",
        )
        assert error.code == ErrorCode.NOT_FOUND
        assert error.message == "User not found"
        assert str(error) == "User not found"

    def test_error_with_details(self) -> None:
        """ServiceError accepts details."""
        error = ServiceError(
            code=ErrorCode.VALIDATION_ERROR,
            message="Invalid input",
            details={"field": "email"},
        )
        assert error.details == {"field": "email"}

    def test_to_payload(self) -> None:
        """to_payload converts to ErrorPayload."""
        error = ServiceError(
            code=ErrorCode.NOT_FOUND,
            message="User not found",
            details={"user_id": "123"},
        )
        payload = error.to_payload(request_id="req-456")

        assert isinstance(payload, ErrorPayload)
        assert payload.code == ErrorCode.NOT_FOUND
        assert payload.message == "User not found"
        assert payload.details == {"user_id": "123"}
        assert payload.request_id == "req-456"

    def test_repr(self) -> None:
        """ServiceError has useful repr."""
        error = ServiceError(
            code=ErrorCode.INTERNAL_ERROR,
            message="Something broke",
        )
        repr_str = repr(error)
        assert "internal_error" in repr_str
        assert "Something broke" in repr_str

    def test_can_be_raised(self) -> None:
        """ServiceError can be raised and caught as Exception."""
        with pytest.raises(ServiceError) as exc_info:
            raise ServiceError(code=ErrorCode.NOT_FOUND, message="Not found")

        assert exc_info.value.code == ErrorCode.NOT_FOUND

