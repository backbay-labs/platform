"""Pipeline DAG utilities."""

from __future__ import annotations

from dataclasses import dataclass

from cyntra.fab.core.stage import StageSpec


@dataclass
class DAG:
    """Simple DAG for stage specs."""

    stages: dict[str, StageSpec]

    def topological_order(self) -> list[str]:
        in_degree: dict[str, int] = {sid: 0 for sid in self.stages}
        dependents: dict[str, list[str]] = {sid: [] for sid in self.stages}

        for stage_id, spec in self.stages.items():
            for dep in spec.depends_on:
                if dep not in self.stages:
                    raise ValueError(f"Stage '{stage_id}' depends on unknown stage '{dep}'")
                in_degree[stage_id] += 1
                dependents[dep].append(stage_id)

        queue = [sid for sid, deg in in_degree.items() if deg == 0]
        result: list[str] = []

        while queue:
            current = queue.pop(0)
            result.append(current)
            for dependent in dependents.get(current, []):
                in_degree[dependent] -= 1
                if in_degree[dependent] == 0:
                    queue.append(dependent)

        if len(result) != len(self.stages):
            raise ValueError("Cannot resolve stage execution order (cycle detected)")

        return result
