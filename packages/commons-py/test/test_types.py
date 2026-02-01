"""Tests for core/types.py."""

from segrada_commons.core.types import Environment, SurfaceType


class TestSurfaceType:
    """Tests for SurfaceType enum."""

    def test_values_exist(self) -> None:
        """SurfaceType has expected values."""
        assert SurfaceType.FOCUS_DOCK.value == "focus_dock"
        assert SurfaceType.OUTORA_LIBRARY.value == "outora_library"
        assert SurfaceType.SIDEGLYPH.value == "sideglyph"
        assert SurfaceType.MOBILE.value == "mobile"
        assert SurfaceType.OTHER.value == "other"

    def test_is_str_enum(self) -> None:
        """SurfaceType inherits from str."""
        assert isinstance(SurfaceType.FOCUS_DOCK, str)
        assert SurfaceType.FOCUS_DOCK == "focus_dock"

    def test_can_create_from_string(self) -> None:
        """SurfaceType can be created from string value."""
        surface = SurfaceType("focus_dock")
        assert surface == SurfaceType.FOCUS_DOCK


class TestEnvironment:
    """Tests for Environment enum."""

    def test_values_exist(self) -> None:
        """Environment has expected values."""
        assert Environment.DEVELOPMENT.value == "development"
        assert Environment.STAGING.value == "staging"
        assert Environment.PRODUCTION.value == "production"
        assert Environment.TEST.value == "test"

    def test_is_str_enum(self) -> None:
        """Environment inherits from str."""
        assert isinstance(Environment.PRODUCTION, str)
        assert Environment.PRODUCTION == "production"

