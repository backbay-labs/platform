"""Scene critics."""

from .coverage import SceneCoverageCritic
from .navmesh_coverage import NavmeshCoverageCritic
from .spawn_quality import SpawnQualityCritic

__all__ = ["NavmeshCoverageCritic", "SceneCoverageCritic", "SpawnQualityCritic"]
