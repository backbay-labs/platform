"""Tests for ledger writer."""

import asyncio
import json
import pytest
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

from cyntra.trust.ledger.events import LedgerEvent, EventType, RunStartedEvent
from cyntra.trust.ledger.writer import (
    LedgerSink,
    LedgerWriter,
    JSONLSink,
    MemorySink,
    CallbackSink,
    FilteredSink,
)


@pytest.fixture
def sample_event():
    """Create a sample event for testing."""
    return RunStartedEvent(
        run_id="test-run-001",
        manifest_id="manifest-001",
        toolchain="claude",
        issue_id="TEST-001",
    )


@pytest.fixture
def temp_dir():
    """Create a temporary directory."""
    with tempfile.TemporaryDirectory() as tmpdir:
        yield Path(tmpdir)


class TestLedgerWriter:
    """Test LedgerWriter class."""

    @pytest.mark.asyncio
    async def test_writer_no_sinks(self, sample_event):
        """Test writer with no sinks doesn't error."""
        writer = LedgerWriter()

        # Should not raise
        await writer.emit(sample_event)

    @pytest.mark.asyncio
    async def test_writer_with_sink(self, sample_event):
        """Test writer emits to sinks."""
        sink = MemorySink()
        writer = LedgerWriter([sink])

        await writer.emit(sample_event)

        assert len(sink.events) == 1
        assert sink.events[0].run_id == "test-run-001"

    @pytest.mark.asyncio
    async def test_writer_multiple_sinks(self, sample_event):
        """Test writer emits to multiple sinks."""
        sink1 = MemorySink()
        sink2 = MemorySink()
        writer = LedgerWriter([sink1, sink2])

        await writer.emit(sample_event)

        assert len(sink1.events) == 1
        assert len(sink2.events) == 1

    @pytest.mark.asyncio
    async def test_add_sink(self, sample_event):
        """Test adding sink dynamically."""
        writer = LedgerWriter()
        sink = MemorySink()

        writer.add_sink(sink)
        await writer.emit(sample_event)

        assert len(sink.events) == 1

    @pytest.mark.asyncio
    async def test_remove_sink(self, sample_event):
        """Test removing sink dynamically."""
        sink = MemorySink()
        writer = LedgerWriter([sink])

        writer.remove_sink("memory")
        await writer.emit(sample_event)

        assert len(sink.events) == 0

    @pytest.mark.asyncio
    async def test_sink_failure_isolation(self, sample_event):
        """Test that one sink failure doesn't affect others."""

        class FailingSink(LedgerSink):
            name = "failing"

            async def write(self, event):
                raise RuntimeError("Intentional failure")

        good_sink = MemorySink()
        bad_sink = FailingSink()
        writer = LedgerWriter([bad_sink, good_sink])

        # Should not raise
        await writer.emit(sample_event)

        # Good sink should still receive event
        assert len(good_sink.events) == 1

    @pytest.mark.asyncio
    async def test_flush(self, sample_event, temp_dir):
        """Test flushing all sinks."""
        jsonl_path = temp_dir / "events.jsonl"
        sink = JSONLSink(jsonl_path)
        writer = LedgerWriter([sink])

        await writer.emit(sample_event)
        await writer.flush()

        # File should exist and have content
        assert jsonl_path.exists()
        content = jsonl_path.read_text()
        assert "test-run-001" in content

    @pytest.mark.asyncio
    async def test_close(self, sample_event):
        """Test closing writer."""
        sink = MemorySink()
        writer = LedgerWriter([sink])

        await writer.emit(sample_event)
        await writer.close()

        assert len(sink.events) == 1

    @pytest.mark.asyncio
    async def test_context_manager(self, sample_event):
        """Test writer as async context manager."""
        sink = MemorySink()

        async with LedgerWriter([sink]) as writer:
            await writer.emit(sample_event)

        assert len(sink.events) == 1


class TestJSONLSink:
    """Test JSONLSink class."""

    @pytest.mark.asyncio
    async def test_write_single_event(self, sample_event, temp_dir):
        """Test writing a single event."""
        path = temp_dir / "events.jsonl"
        sink = JSONLSink(path, buffer_size=1)

        await sink.write(sample_event)
        await sink.flush()

        assert path.exists()
        lines = path.read_text().strip().split("\n")
        assert len(lines) == 1

        data = json.loads(lines[0])
        assert data["run_id"] == "test-run-001"

    @pytest.mark.asyncio
    async def test_write_multiple_events(self, temp_dir):
        """Test writing multiple events."""
        path = temp_dir / "events.jsonl"
        sink = JSONLSink(path, buffer_size=2)

        for i in range(5):
            event = RunStartedEvent(
                run_id=f"run-{i}",
                manifest_id=f"manifest-{i}",
                toolchain="claude",
                issue_id=f"TEST-{i}",
            )
            await sink.write(event)

        await sink.flush()

        lines = path.read_text().strip().split("\n")
        assert len(lines) == 5

    @pytest.mark.asyncio
    async def test_buffering(self, sample_event, temp_dir):
        """Test that events are buffered."""
        path = temp_dir / "events.jsonl"
        sink = JSONLSink(path, buffer_size=5)

        # Write fewer than buffer size
        await sink.write(sample_event)

        # File shouldn't exist yet (not flushed)
        # Note: Depending on implementation, file might be created but empty
        await sink.flush()

        assert path.exists()

    @pytest.mark.asyncio
    async def test_creates_parent_directory(self, temp_dir):
        """Test that parent directory is created if needed."""
        path = temp_dir / "subdir" / "deep" / "events.jsonl"
        sink = JSONLSink(path, buffer_size=1)
        event = RunStartedEvent(
            run_id="test",
            manifest_id="manifest",
            toolchain="claude",
            issue_id="TEST",
        )

        await sink.write(event)
        await sink.flush()

        assert path.exists()


class TestMemorySink:
    """Test MemorySink class."""

    @pytest.mark.asyncio
    async def test_stores_events(self, sample_event):
        """Test that events are stored in memory."""
        sink = MemorySink()

        await sink.write(sample_event)

        assert len(sink.events) == 1
        assert sink.events[0] is sample_event

    @pytest.mark.asyncio
    async def test_max_events_limit(self):
        """Test that max_events limit is enforced."""
        sink = MemorySink(max_events=5)

        for i in range(10):
            event = LedgerEvent(run_id=f"run-{i}")
            await sink.write(event)

        # Should only keep last 5
        assert len(sink.events) == 5
        assert sink.events[0].run_id == "run-5"
        assert sink.events[4].run_id == "run-9"

    def test_get_events_no_filter(self, sample_event):
        """Test getting events without filter."""
        sink = MemorySink()
        sink.events = [sample_event]

        events = sink.get_events()

        assert len(events) == 1

    @pytest.mark.asyncio
    async def test_get_events_by_run_id(self):
        """Test filtering events by run_id."""
        sink = MemorySink()

        await sink.write(LedgerEvent(run_id="run-1"))
        await sink.write(LedgerEvent(run_id="run-2"))
        await sink.write(LedgerEvent(run_id="run-1"))

        events = sink.get_events(run_id="run-1")

        assert len(events) == 2
        assert all(e.run_id == "run-1" for e in events)

    @pytest.mark.asyncio
    async def test_get_events_by_event_type(self):
        """Test filtering events by type."""
        sink = MemorySink()

        await sink.write(LedgerEvent(run_id="run", type=EventType.RUN_STARTED))
        await sink.write(LedgerEvent(run_id="run", type=EventType.STEP_STARTED))
        await sink.write(LedgerEvent(run_id="run", type=EventType.RUN_STARTED))

        events = sink.get_events(event_type="run_started")

        assert len(events) == 2

    def test_clear_events(self, sample_event):
        """Test clearing events."""
        sink = MemorySink()
        sink.events = [sample_event]

        sink.clear()

        assert len(sink.events) == 0


class TestCallbackSink:
    """Test CallbackSink class."""

    @pytest.mark.asyncio
    async def test_sync_callback(self, sample_event):
        """Test with synchronous callback."""
        received = []

        def callback(event):
            received.append(event)

        sink = CallbackSink(callback)
        await sink.write(sample_event)

        assert len(received) == 1
        assert received[0] is sample_event

    @pytest.mark.asyncio
    async def test_async_callback(self, sample_event):
        """Test with asynchronous callback."""
        received = []

        async def callback(event):
            received.append(event)

        sink = CallbackSink(callback)
        await sink.write(sample_event)

        assert len(received) == 1

    @pytest.mark.asyncio
    async def test_custom_name(self, sample_event):
        """Test custom sink name."""
        sink = CallbackSink(lambda e: None, name="custom-callback")

        assert sink.name == "custom-callback"


class TestFilteredSink:
    """Test FilteredSink class."""

    @pytest.mark.asyncio
    async def test_filter_by_event_type(self):
        """Test filtering by event type."""
        inner = MemorySink()
        sink = FilteredSink(inner, event_types=["run_started"])

        await sink.write(LedgerEvent(run_id="run", type=EventType.RUN_STARTED))
        await sink.write(LedgerEvent(run_id="run", type=EventType.STEP_STARTED))
        await sink.write(LedgerEvent(run_id="run", type=EventType.RUN_COMPLETED))

        # Only run_started should pass through
        assert len(inner.events) == 1
        assert inner.events[0].type == EventType.RUN_STARTED

    @pytest.mark.asyncio
    async def test_filter_by_run_id(self):
        """Test filtering by run_id."""
        inner = MemorySink()
        sink = FilteredSink(inner, run_ids=["run-1", "run-2"])

        await sink.write(LedgerEvent(run_id="run-1"))
        await sink.write(LedgerEvent(run_id="run-2"))
        await sink.write(LedgerEvent(run_id="run-3"))

        assert len(inner.events) == 2

    @pytest.mark.asyncio
    async def test_filter_multiple_criteria(self):
        """Test filtering by multiple criteria."""
        inner = MemorySink()
        sink = FilteredSink(
            inner,
            event_types=["run_started"],
            run_ids=["run-1"],
        )

        await sink.write(LedgerEvent(run_id="run-1", type=EventType.RUN_STARTED))
        await sink.write(LedgerEvent(run_id="run-1", type=EventType.STEP_STARTED))
        await sink.write(LedgerEvent(run_id="run-2", type=EventType.RUN_STARTED))

        # Only matches both criteria
        assert len(inner.events) == 1

    @pytest.mark.asyncio
    async def test_no_filter_passes_all(self):
        """Test that no filter passes all events."""
        inner = MemorySink()
        sink = FilteredSink(inner)

        await sink.write(LedgerEvent(run_id="run-1", type=EventType.RUN_STARTED))
        await sink.write(LedgerEvent(run_id="run-2", type=EventType.ERROR))

        assert len(inner.events) == 2

    @pytest.mark.asyncio
    async def test_flush_propagates(self, sample_event, temp_dir):
        """Test that flush propagates to inner sink."""
        path = temp_dir / "filtered.jsonl"
        inner = JSONLSink(path, buffer_size=10)
        sink = FilteredSink(inner)

        await sink.write(sample_event)
        await sink.flush()

        assert path.exists()

    @pytest.mark.asyncio
    async def test_close_propagates(self, sample_event):
        """Test that close propagates to inner sink."""
        inner = MemorySink()
        sink = FilteredSink(inner)

        await sink.write(sample_event)
        await sink.close()

        # Should complete without error
        assert len(inner.events) == 1

    def test_custom_name(self):
        """Test custom name for filtered sink."""
        inner = MemorySink()
        sink = FilteredSink(inner, name="my-filter")

        assert sink.name == "my-filter"

    def test_auto_name(self):
        """Test auto-generated name."""
        inner = MemorySink()
        sink = FilteredSink(inner)

        assert sink.name == "filtered:memory"


class TestConcurrentWrites:
    """Test concurrent write handling."""

    @pytest.mark.asyncio
    async def test_concurrent_writes_to_memory_sink(self):
        """Test concurrent writes don't lose events."""
        sink = MemorySink()
        writer = LedgerWriter([sink])

        async def write_events(prefix, count):
            for i in range(count):
                event = LedgerEvent(run_id=f"{prefix}-{i}")
                await writer.emit(event)

        # Run multiple concurrent writers
        await asyncio.gather(
            write_events("a", 50),
            write_events("b", 50),
            write_events("c", 50),
        )

        # All events should be captured
        assert len(sink.events) == 150

    @pytest.mark.asyncio
    async def test_concurrent_writes_to_jsonl_sink(self, temp_dir):
        """Test concurrent writes to JSONL file."""
        path = temp_dir / "concurrent.jsonl"
        sink = JSONLSink(path, buffer_size=5)
        writer = LedgerWriter([sink])

        async def write_events(prefix, count):
            for i in range(count):
                event = LedgerEvent(run_id=f"{prefix}-{i}")
                await writer.emit(event)

        await asyncio.gather(
            write_events("a", 20),
            write_events("b", 20),
        )

        await writer.flush()

        # Count lines in file
        lines = path.read_text().strip().split("\n")
        assert len(lines) == 40
