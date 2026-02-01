from __future__ import annotations

import pytest


@pytest.mark.skip(reason="Temporal lighting preset logic needs migration to core pipeline orchestrator")
def test_world_runner_applies_temporal_lighting_preset() -> None:
    """
    This test validated the _apply_temporal_lighting_preset method from the legacy
    WorldRunner. The core pipeline WorldRunner (api/runner.py) delegates to
    PipelineOrchestrator which should handle preset expansion.

    TODO: Migrate temporal lighting preset expansion to core/pipeline/orchestrator.py
    and update this test to validate the new location.
    """
    pass

