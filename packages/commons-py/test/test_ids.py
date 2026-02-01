"""Tests for core/ids.py."""

import uuid

import pytest

from segrada_commons.core.ids import is_valid_id, new_id, parse_id


class TestNewId:
    """Tests for new_id function."""

    def test_returns_string(self) -> None:
        """new_id returns a string."""
        result = new_id()
        assert isinstance(result, str)

    def test_returns_valid_uuid(self) -> None:
        """new_id returns a valid UUID string."""
        result = new_id()
        # Should not raise
        parsed = uuid.UUID(result)
        assert str(parsed) == result

    def test_generates_unique_ids(self) -> None:
        """new_id generates unique IDs each call."""
        ids = [new_id() for _ in range(100)]
        assert len(set(ids)) == 100


class TestParseId:
    """Tests for parse_id function."""

    def test_parses_valid_uuid(self) -> None:
        """parse_id accepts valid UUID strings."""
        valid_id = "550e8400-e29b-41d4-a716-446655440000"
        result = parse_id(valid_id)
        assert result == valid_id

    def test_normalizes_uppercase(self) -> None:
        """parse_id normalizes uppercase to lowercase."""
        upper_id = "550E8400-E29B-41D4-A716-446655440000"
        result = parse_id(upper_id)
        assert result == upper_id.lower()

    def test_rejects_invalid_format(self) -> None:
        """parse_id raises ValueError for invalid format."""
        with pytest.raises(ValueError, match="Invalid ID format"):
            parse_id("not-a-uuid")

    def test_rejects_empty_string(self) -> None:
        """parse_id raises ValueError for empty string."""
        with pytest.raises(ValueError, match="Invalid ID format"):
            parse_id("")

    def test_roundtrip_with_new_id(self) -> None:
        """parse_id can parse IDs from new_id."""
        original = new_id()
        parsed = parse_id(original)
        assert parsed == original


class TestIsValidId:
    """Tests for is_valid_id function."""

    def test_valid_uuid_returns_true(self) -> None:
        """is_valid_id returns True for valid UUID."""
        assert is_valid_id("550e8400-e29b-41d4-a716-446655440000") is True

    def test_invalid_string_returns_false(self) -> None:
        """is_valid_id returns False for invalid strings."""
        assert is_valid_id("not-a-uuid") is False
        assert is_valid_id("") is False
        assert is_valid_id("123") is False

    def test_new_id_is_valid(self) -> None:
        """is_valid_id returns True for new_id output."""
        assert is_valid_id(new_id()) is True

