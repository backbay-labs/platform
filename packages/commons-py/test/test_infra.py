"""Tests for infra module."""

import asyncio

import pytest

from segrada_commons.infra.tasks import fire_and_forget


class TestFireAndForget:
    """Tests for fire_and_forget function."""

    @pytest.mark.asyncio
    async def test_runs_coroutine(self) -> None:
        """fire_and_forget executes the coroutine."""
        result: list[int] = []

        async def append_value() -> None:
            result.append(42)

        task = fire_and_forget(append_value())
        await task
        assert result == [42]

    @pytest.mark.asyncio
    async def test_returns_task(self) -> None:
        """fire_and_forget returns an asyncio.Task."""

        async def noop() -> None:
            pass

        task = fire_and_forget(noop())
        assert isinstance(task, asyncio.Task)
        await task

    @pytest.mark.asyncio
    async def test_handles_exception(self) -> None:
        """fire_and_forget logs but doesn't propagate exceptions."""

        async def raise_error() -> None:
            raise ValueError("Test error")

        task = fire_and_forget(raise_error())
        # Should not raise
        result = await task
        assert result is None  # Returns None on exception

    @pytest.mark.asyncio
    async def test_returns_value(self) -> None:
        """fire_and_forget returns coroutine's return value."""

        async def return_value() -> int:
            return 42

        task = fire_and_forget(return_value())
        result = await task
        assert result == 42

