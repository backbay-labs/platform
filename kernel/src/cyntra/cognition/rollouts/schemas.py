"""
Schema helpers for Cyntra rollouts.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

# NOTE: This module lives at kernel/src/cyntra/cognition/rollouts/schemas.py.
# We want the project-level schemas directory at kernel/schemas/cyntra.
SCHEMAS_ROOT = Path(__file__).resolve().parents[4] / "schemas" / "cyntra"
ROLLOUT_SCHEMA_PATH = SCHEMAS_ROOT / "rollout.schema.json"


def load_rollout_schema() -> dict[str, Any]:
    """Load the rollout JSON schema."""
    with open(ROLLOUT_SCHEMA_PATH) as f:
        return json.load(f)
