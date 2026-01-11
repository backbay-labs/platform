"""Tests for time module."""

from datetime import UTC, datetime, timedelta, timezone

import pytest

from segrada_commons.time.utils import (
    day_range_for,
    format_iso8601,
    now_utc,
    parse_iso8601,
    start_of_day,
    start_of_week,
    to_local,
    to_utc,
)


class TestNowUtc:
    """Tests for now_utc function."""

    def test_returns_datetime(self) -> None:
        """now_utc returns a datetime."""
        result = now_utc()
        assert isinstance(result, datetime)

    def test_is_timezone_aware(self) -> None:
        """now_utc returns timezone-aware datetime."""
        result = now_utc()
        assert result.tzinfo is not None

    def test_is_utc(self) -> None:
        """now_utc returns UTC time."""
        result = now_utc()
        assert result.tzinfo == UTC

    def test_is_recent(self) -> None:
        """now_utc returns approximately current time."""
        before = datetime.now(UTC)
        result = now_utc()
        after = datetime.now(UTC)
        assert before <= result <= after


class TestToUtc:
    """Tests for to_utc function."""

    def test_aware_datetime(self) -> None:
        """to_utc converts aware datetime to UTC."""
        # 5 hours behind UTC
        eastern = timezone(timedelta(hours=-5))
        dt = datetime(2024, 1, 15, 12, 0, 0, tzinfo=eastern)

        result = to_utc(dt)
        assert result.tzinfo == UTC
        assert result.hour == 17  # 12 + 5

    def test_naive_datetime_with_tz(self) -> None:
        """to_utc handles naive datetime with tz parameter."""
        dt = datetime(2024, 1, 15, 12, 0, 0)  # naive
        result = to_utc(dt, tz="America/New_York")

        assert result.tzinfo == UTC
        # During January, Eastern is UTC-5
        assert result.hour == 17

    def test_naive_datetime_without_tz_raises(self) -> None:
        """to_utc raises ValueError for naive datetime without tz."""
        dt = datetime(2024, 1, 15, 12, 0, 0)
        with pytest.raises(ValueError, match="Timezone required"):
            to_utc(dt)


class TestToLocal:
    """Tests for to_local function."""

    def test_utc_to_local(self) -> None:
        """to_local converts UTC to local timezone."""
        dt = datetime(2024, 1, 15, 17, 0, 0, tzinfo=UTC)
        result = to_local(dt, "America/New_York")

        # During January, Eastern is UTC-5
        assert result.hour == 12

    def test_naive_assumed_utc(self) -> None:
        """to_local assumes naive datetime is UTC."""
        dt = datetime(2024, 1, 15, 17, 0, 0)  # naive
        result = to_local(dt, "America/New_York")

        assert result.hour == 12


class TestStartOfDay:
    """Tests for start_of_day function."""

    def test_returns_midnight_utc(self) -> None:
        """start_of_day returns start of day in UTC."""
        dt = datetime(2024, 1, 15, 14, 30, 0, tzinfo=UTC)
        result = start_of_day(dt, "America/New_York")

        # Midnight in New York during January is 05:00 UTC
        assert result.tzinfo == UTC
        assert result.hour == 5
        assert result.minute == 0
        assert result.second == 0

    def test_handles_different_timezones(self) -> None:
        """start_of_day works with various timezones."""
        dt = datetime(2024, 1, 15, 12, 0, 0, tzinfo=UTC)

        # Tokyo is UTC+9
        tokyo_start = start_of_day(dt, "Asia/Tokyo")
        assert tokyo_start.hour == 15  # Previous day 00:00 Tokyo = 15:00 UTC day before


class TestStartOfWeek:
    """Tests for start_of_week function."""

    def test_monday_start(self) -> None:
        """start_of_week returns Monday by default."""
        # January 17, 2024 is a Wednesday
        dt = datetime(2024, 1, 17, 12, 0, 0, tzinfo=UTC)
        result = start_of_week(dt, "UTC", week_start=0)

        # Should be January 15, 2024 (Monday)
        assert result.day == 15
        assert result.hour == 0

    def test_sunday_start(self) -> None:
        """start_of_week can use Sunday as week start."""
        # January 17, 2024 is a Wednesday
        dt = datetime(2024, 1, 17, 12, 0, 0, tzinfo=UTC)
        result = start_of_week(dt, "UTC", week_start=6)

        # Should be January 14, 2024 (Sunday)
        assert result.day == 14


class TestParseIso8601:
    """Tests for parse_iso8601 function."""

    def test_basic_format(self) -> None:
        """parse_iso8601 parses basic ISO format."""
        result = parse_iso8601("2024-01-15T12:30:00")
        assert result.year == 2024
        assert result.month == 1
        assert result.day == 15
        assert result.hour == 12
        assert result.minute == 30

    def test_with_z_suffix(self) -> None:
        """parse_iso8601 handles Z suffix."""
        result = parse_iso8601("2024-01-15T12:30:00Z")
        assert result.tzinfo is not None
        assert result.utcoffset() == timedelta(0)

    def test_with_offset(self) -> None:
        """parse_iso8601 handles timezone offset."""
        result = parse_iso8601("2024-01-15T12:30:00+05:00")
        assert result.tzinfo is not None
        assert result.utcoffset() == timedelta(hours=5)


class TestFormatIso8601:
    """Tests for format_iso8601 function."""

    def test_utc_uses_z_suffix(self) -> None:
        """format_iso8601 uses Z for UTC times."""
        dt = datetime(2024, 1, 15, 12, 30, 0, tzinfo=UTC)
        result = format_iso8601(dt)
        assert result.endswith("Z")
        assert "2024-01-15T12:30:00Z" == result

    def test_naive_datetime(self) -> None:
        """format_iso8601 handles naive datetime."""
        dt = datetime(2024, 1, 15, 12, 30, 0)
        result = format_iso8601(dt)
        assert "2024-01-15T12:30:00" in result


class TestDayRangeFor:
    """Tests for day_range_for function."""

    def test_returns_tuple(self) -> None:
        """day_range_for returns start and end tuple."""
        dt = datetime(2024, 1, 15, 12, 0, 0, tzinfo=UTC)
        start, end = day_range_for(dt, "UTC")

        assert isinstance(start, datetime)
        assert isinstance(end, datetime)

    def test_range_is_24_hours(self) -> None:
        """day_range_for returns exactly 24 hour range."""
        dt = datetime(2024, 1, 15, 12, 0, 0, tzinfo=UTC)
        start, end = day_range_for(dt, "UTC")

        diff = end - start
        assert diff == timedelta(days=1)

    def test_end_is_exclusive(self) -> None:
        """day_range_for end is start of next day."""
        dt = datetime(2024, 1, 15, 12, 0, 0, tzinfo=UTC)
        start, end = day_range_for(dt, "UTC")

        assert start.day == 15
        assert end.day == 16

