"""Tests for simulation clock and time acceleration."""

from datetime import timedelta

import pytest

from cyntra.eval.scenarios.simulation_clock import (
    SimulationClock,
    TimeAccelerator,
    calculate_acceleration,
    estimate_real_duration,
)


class TestSimulationClock:
    """Tests for SimulationClock."""

    def test_initial_state(self):
        """Test clock starts at zero."""
        clock = SimulationClock()

        assert clock.current_time == timedelta(0)
        assert clock.ticks_processed == 0

    def test_tick_advances_time(self):
        """Test that tick advances simulation time."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))

        clock.tick()
        assert clock.current_time == timedelta(seconds=1)
        assert clock.ticks_processed == 1

        clock.tick()
        assert clock.current_time == timedelta(seconds=2)
        assert clock.ticks_processed == 2

    def test_advance_to(self):
        """Test advancing to a specific time."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))

        ticks = clock.advance_to(timedelta(seconds=5))

        assert ticks == 5
        assert clock.current_time == timedelta(seconds=5)
        assert clock.ticks_processed == 5

    def test_advance_to_past(self):
        """Test that advance_to past current time does nothing."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))
        clock.advance_to(timedelta(seconds=10))

        ticks = clock.advance_to(timedelta(seconds=5))

        assert ticks == 0
        assert clock.current_time == timedelta(seconds=10)

    def test_reset(self):
        """Test clock reset."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))
        clock.advance_to(timedelta(seconds=100))

        clock.reset()

        assert clock.current_time == timedelta(0)
        assert clock.ticks_processed == 0

    def test_format_time(self):
        """Test time formatting."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))

        assert clock.format_time() == "00:00:00"

        clock.advance_to(timedelta(hours=1, minutes=30, seconds=45))
        assert clock.format_time() == "01:30:45"

    def test_get_simulation_minutes(self):
        """Test getting time in minutes."""
        clock = SimulationClock(tick_duration=timedelta(seconds=1))
        clock.advance_to(timedelta(minutes=5))

        assert clock.get_simulation_minutes() == 5.0


class TestTimeAccelerator:
    """Tests for TimeAccelerator."""

    def test_start_initializes_clock(self):
        """Test that start returns a fresh clock."""
        accelerator = TimeAccelerator()

        clock = accelerator.start()

        assert clock.current_time == timedelta(0)
        assert accelerator.running is True

    def test_stop_returns_stats(self):
        """Test that stop returns statistics."""
        accelerator = TimeAccelerator(
            tick_duration=timedelta(seconds=1),
        )
        accelerator.start()

        # Process some ticks manually
        accelerator.clock.tick()
        accelerator.clock.tick()
        accelerator.clock.tick()

        stats = accelerator.stop()

        assert stats["simulation_time_seconds"] == 3.0
        assert stats["ticks_processed"] == 3
        assert accelerator.running is False

    def test_max_simulation_duration(self):
        """Test that max simulation duration is respected."""
        accelerator = TimeAccelerator(
            acceleration=1000.0,  # Fast
            tick_duration=timedelta(seconds=1),
            max_simulation_duration=timedelta(seconds=5),
        )
        accelerator.start()

        # Ticks 1-5 should succeed (time goes 0->1->2->3->4->5)
        for _ in range(5):
            assert accelerator.tick() is True

        # 6th tick should fail (time is already at 5s >= limit)
        assert accelerator.tick() is False

    def test_run_until_complete(self):
        """Test running until completion condition."""
        accelerator = TimeAccelerator(
            acceleration=1000.0,  # Fast
            tick_duration=timedelta(seconds=1),
        )

        ticks = []

        def is_complete():
            return len(ticks) >= 3

        def on_tick(clock):
            ticks.append(clock.current_time)

        stats = accelerator.run_until_complete(is_complete, on_tick)

        assert len(ticks) == 3
        assert stats["simulation_time_seconds"] == 3.0

    def test_pause_and_resume(self):
        """Test pausing and resuming."""
        accelerator = TimeAccelerator()
        accelerator.start()

        accelerator.pause()
        assert accelerator.tick() is False

        accelerator.resume()
        assert accelerator.tick() is True


class TestHelperFunctions:
    """Tests for helper functions."""

    def test_calculate_acceleration(self):
        """Test acceleration calculation."""
        # 30 minute scenario in 5 real minutes = 6x acceleration
        acceleration = calculate_acceleration(
            scenario_timeout_minutes=30,
            target_real_minutes=5,
        )

        assert acceleration == 6.0

    def test_calculate_acceleration_zero_target(self):
        """Test acceleration with zero target returns 1.0."""
        acceleration = calculate_acceleration(
            scenario_timeout_minutes=30,
            target_real_minutes=0,
        )

        assert acceleration == 1.0

    def test_estimate_real_duration(self):
        """Test real duration estimation."""
        # 1 hour simulation at 60x = 1 minute real
        real_duration = estimate_real_duration(
            simulation_duration=timedelta(hours=1),
            acceleration=60.0,
        )

        assert real_duration == timedelta(minutes=1)

    def test_estimate_real_duration_no_acceleration(self):
        """Test estimation with no acceleration."""
        real_duration = estimate_real_duration(
            simulation_duration=timedelta(hours=1),
            acceleration=1.0,
        )

        assert real_duration == timedelta(hours=1)
