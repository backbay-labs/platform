"""
Simulation Clock and Time Acceleration.

Provides time management for scenario execution:
- SimulationClock: Tracks simulation time independent of real time
- TimeAccelerator: Runs scenarios with accelerated time
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

import structlog

logger = structlog.get_logger()


@dataclass
class SimulationClock:
    """
    Manages simulation time for scenario execution.

    The simulation clock tracks time independently of wall clock time,
    allowing scenarios to be run at accelerated speeds.

    Attributes:
        current_time: Current simulation time as timedelta from start.
        real_start_time: Wall clock time when simulation started.
        tick_duration: Duration of each simulation tick.
        acceleration: Ratio of simulation time to real time (60.0 = 60x speed).
    """

    current_time: timedelta = field(default_factory=lambda: timedelta(0))
    real_start_time: datetime = field(default_factory=datetime.now)
    tick_duration: timedelta = field(default_factory=lambda: timedelta(seconds=1))
    acceleration: float = 1.0

    # Statistics
    ticks_processed: int = 0
    real_time_elapsed: timedelta = field(default_factory=lambda: timedelta(0))

    def tick(self) -> timedelta:
        """
        Advance simulation time by one tick.

        Returns:
            New current simulation time.
        """
        self.current_time += self.tick_duration
        self.ticks_processed += 1
        return self.current_time

    def advance_to(self, target_time: timedelta) -> int:
        """
        Advance simulation time to a target time.

        Args:
            target_time: Target simulation time.

        Returns:
            Number of ticks processed.
        """
        if target_time <= self.current_time:
            return 0

        ticks = 0
        while self.current_time < target_time:
            self.tick()
            ticks += 1

        return ticks

    def reset(self) -> None:
        """Reset the clock to initial state."""
        self.current_time = timedelta(0)
        self.real_start_time = datetime.now()
        self.ticks_processed = 0
        self.real_time_elapsed = timedelta(0)

    def get_real_elapsed(self) -> timedelta:
        """Get real time elapsed since start."""
        return datetime.now() - self.real_start_time

    def get_simulation_seconds(self) -> float:
        """Get current simulation time in seconds."""
        return self.current_time.total_seconds()

    def get_simulation_minutes(self) -> float:
        """Get current simulation time in minutes."""
        return self.current_time.total_seconds() / 60

    def format_time(self) -> str:
        """Format current simulation time as HH:MM:SS."""
        total_seconds = int(self.current_time.total_seconds())
        hours, remainder = divmod(total_seconds, 3600)
        minutes, seconds = divmod(remainder, 60)
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"


class TimeAccelerator:
    """
    Runs scenarios with accelerated time.

    The accelerator manages the relationship between real time and
    simulation time, allowing scenarios that would take hours to
    complete in minutes.

    Example:
        # 60x acceleration: 1 real minute = 1 simulated hour
        accelerator = TimeAccelerator(acceleration=60.0)

        with accelerator.run() as clock:
            while not scenario_complete:
                clock.tick()
                process_events(clock.current_time)
    """

    def __init__(
        self,
        acceleration: float = 1.0,
        tick_duration: timedelta = timedelta(seconds=1),
        max_real_duration: timedelta | None = None,
        max_simulation_duration: timedelta | None = None,
    ):
        """
        Initialize time accelerator.

        Args:
            acceleration: Time acceleration factor (60.0 = 60x).
            tick_duration: Simulation time per tick.
            max_real_duration: Maximum real time to run.
            max_simulation_duration: Maximum simulation time to run.
        """
        self.acceleration = acceleration
        self.tick_duration = tick_duration
        self.max_real_duration = max_real_duration
        self.max_simulation_duration = max_simulation_duration

        self.clock = SimulationClock(
            tick_duration=tick_duration,
            acceleration=acceleration,
        )

        # State
        self.running = False
        self.paused = False

    def start(self) -> SimulationClock:
        """Start the accelerator and return the clock."""
        self.clock.reset()
        self.running = True
        self.paused = False
        return self.clock

    def stop(self) -> dict[str, Any]:
        """Stop the accelerator and return statistics."""
        self.running = False
        self.clock.real_time_elapsed = self.clock.get_real_elapsed()

        return {
            "simulation_time_seconds": self.clock.get_simulation_seconds(),
            "real_time_seconds": self.clock.real_time_elapsed.total_seconds(),
            "ticks_processed": self.clock.ticks_processed,
            "effective_acceleration": (
                self.clock.get_simulation_seconds() /
                max(0.001, self.clock.real_time_elapsed.total_seconds())
            ),
        }

    def tick(self) -> bool:
        """
        Process one tick with appropriate real-time delay.

        Returns:
            True if should continue, False if should stop.
        """
        if not self.running or self.paused:
            return False

        # Check real time limit
        if self.max_real_duration:
            if self.clock.get_real_elapsed() >= self.max_real_duration:
                logger.info("real_time_limit_reached")
                return False

        # Check simulation time limit
        if self.max_simulation_duration:
            if self.clock.current_time >= self.max_simulation_duration:
                logger.info("simulation_time_limit_reached")
                return False

        # Advance simulation time
        self.clock.tick()

        # Calculate real-time delay based on acceleration
        if self.acceleration > 0:
            real_tick_duration = self.tick_duration.total_seconds() / self.acceleration
            if real_tick_duration > 0.001:  # Don't sleep for < 1ms
                time.sleep(real_tick_duration)

        return True

    def run_until_complete(
        self,
        is_complete: callable,
        on_tick: callable | None = None,
    ) -> dict[str, Any]:
        """
        Run until completion condition is met.

        Args:
            is_complete: Callable returning True when done.
            on_tick: Optional callback for each tick.

        Returns:
            Execution statistics.
        """
        self.start()

        try:
            while self.tick():
                if on_tick:
                    on_tick(self.clock)

                if is_complete():
                    break
        finally:
            return self.stop()

    def pause(self) -> None:
        """Pause the accelerator."""
        self.paused = True

    def resume(self) -> None:
        """Resume the accelerator."""
        self.paused = False


def calculate_acceleration(
    scenario_timeout_minutes: int,
    target_real_minutes: int,
) -> float:
    """
    Calculate acceleration needed to fit scenario in target time.

    Args:
        scenario_timeout_minutes: Scenario's simulated duration.
        target_real_minutes: Desired real-world execution time.

    Returns:
        Acceleration factor.
    """
    if target_real_minutes <= 0:
        return 1.0
    return scenario_timeout_minutes / target_real_minutes


def estimate_real_duration(
    simulation_duration: timedelta,
    acceleration: float,
) -> timedelta:
    """
    Estimate real-world duration for a simulation.

    Args:
        simulation_duration: Total simulation time.
        acceleration: Acceleration factor.

    Returns:
        Estimated real-world duration.
    """
    if acceleration <= 0:
        return simulation_duration
    real_seconds = simulation_duration.total_seconds() / acceleration
    return timedelta(seconds=real_seconds)
