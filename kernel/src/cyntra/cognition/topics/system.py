from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import Scenario
from cyntra.cognition.topics.clusterer import TopicClusterer
from cyntra.cognition.topics.config import TopicSystemConfig
from cyntra.cognition.topics.embedding import TopicEmbedder
from cyntra.cognition.topics.miner import (
    gate_failure_candidates,
    scenario_topic_candidate,
    skill_candidates,
)
from cyntra.cognition.topics.models import TopicClusterStats, TopicRunContext
from cyntra.cognition.topics.store import TopicStore


logger = structlog.get_logger()


class TopicSystem:
    """
    Domain-scoped topic mining + emergent clustering.

    MVP responsibilities:
    - Mine topic candidates from scenario text + archive artifacts
    - Maintain emergent clusters (online centroid updates)
    - Compute per-scenario external curriculum weights from cluster mastery
    """

    def __init__(self, *, config: TopicSystemConfig | None = None):
        self.config = config or TopicSystemConfig()
        self.store = TopicStore(config=self.config.store)
        self.embedder = TopicEmbedder(self.config.embedding)
        self.clusterer = TopicClusterer(
            store=self.store,
            embedder=self.embedder,
            config=self.config.clustering,
        )

    def close(self) -> None:
        self.store.close()

    def ingest_generation(
        self,
        *,
        run_id: str,
        generation: int,
        genome_evaluations: list[dict[str, Any]],
        scenarios_by_id: dict[str, Scenario],
        run_dir: Path,
    ) -> dict[str, Any]:
        """
        Ingest a generation's scenario runs.

        genome_evaluations: list of dicts with keys:
          - genome_id: str
          - scenario_results: list of ScenarioResult-like dicts (scenario_id, passed, score, tokens_used, cost_usd, time_seconds)
        """
        emb_info = self.embedder.info()
        snapshot_id = f"{run_id}_gen{generation:03d}"
        self.store.upsert_snapshot(
            snapshot_id=snapshot_id,
            run_id=run_id,
            generation=generation,
            embed_model=emb_info.model_id,
            embed_dim=emb_info.dim,
            config={
                "assign_threshold": self.config.clustering.assign_threshold,
                "hash_dim": self.config.embedding.hash_dim,
            },
        )

        ingested = 0
        errors: list[str] = []

        for ge in genome_evaluations:
            genome_id = str(ge.get("genome_id") or "unknown")
            for sr in ge.get("scenario_results") or []:
                scenario_id = str(sr.get("scenario_id") or sr.get("id") or "unknown")
                scenario = scenarios_by_id.get(scenario_id)
                if scenario is None:
                    continue

                domain = scenario.domain.value if hasattr(scenario.domain, "value") else str(scenario.domain)
                passed = sr.get("passed")
                score = sr.get("score")
                tokens_used = sr.get("tokens_used") or sr.get("tokens")
                cost_usd = sr.get("cost_usd")
                duration_ms = None
                time_seconds = sr.get("time_seconds")
                if isinstance(time_seconds, (int, float)):
                    duration_ms = int(float(time_seconds) * 1000)

                # Find archive directory (best-effort)
                archive_dir = _latest_archive_dir(run_dir, genome_id, scenario_id)
                research_actions_total = 0
                docs_actions_total = 0
                error_events_total = 0
                if archive_dir is not None:
                    telemetry_path = archive_dir / "telemetry.jsonl"
                    if telemetry_path.exists():
                        research_actions_total, docs_actions_total, error_events_total = _telemetry_discovery_counts(
                            telemetry_path
                        )

                ctx = TopicRunContext(
                    run_id=run_id,
                    generation=int(generation),
                    genome_id=genome_id,
                    scenario_id=scenario_id,
                    domain=domain,
                    passed=bool(passed) if passed is not None else None,
                    score=float(score) if isinstance(score, (int, float)) else None,
                    cost_usd=float(cost_usd) if isinstance(cost_usd, (int, float)) else None,
                    tokens_used=int(tokens_used) if isinstance(tokens_used, int) else None,
                    duration_ms=duration_ms,
                    metadata={},
                    research_actions_total=research_actions_total,
                    docs_actions_total=docs_actions_total,
                    error_events_total=error_events_total,
                )

                try:
                    candidates = [scenario_topic_candidate(scenario, context=ctx, config=self.config.clustering)]
                    if archive_dir is not None:
                        candidates.extend(gate_failure_candidates(archive_dir, context=ctx, config=self.config.clustering))
                        candidates.extend(skill_candidates(archive_dir, context=ctx, config=self.config.clustering))

                    for cand in candidates:
                        self.clusterer.ingest_candidate(cand, snapshot_id=snapshot_id)
                        ingested += 1
                except Exception as e:
                    errors.append(f"{scenario_id}: {e}")

        return {"snapshot_id": snapshot_id, "candidates_ingested": ingested, "errors": errors}

    def compute_external_scenario_weights(
        self,
        *,
        run_id: str,
        scenarios: list[Scenario],
    ) -> dict[str, float]:
        """
        Produce per-scenario curriculum multipliers based on topic mastery.

        Weight is computed per scenario by mapping it to the nearest topic cluster
        (within its domain) and applying:
          - higher weight for lower pass_rate clusters
          - slight boost for low-coverage clusters
          - novelty boost when scenario doesn't match any cluster
        """
        # Precompute cluster stats per domain.
        by_domain: dict[str, dict[str, TopicClusterStats]] = {}
        for s in scenarios:
            domain = s.domain.value if hasattr(s.domain, "value") else str(s.domain)
            if domain not in by_domain:
                by_domain[domain] = self.store.cluster_stats(run_id=run_id, domain=domain, source_type="scenario")

        weights: dict[str, float] = {}

        for scenario in scenarios:
            domain = scenario.domain.value if hasattr(scenario.domain, "value") else str(scenario.domain)
            text = f"{scenario.name}: {(scenario.task.prompt or '').strip().splitlines()[0] if (scenario.task.prompt or '').strip() else ''}".strip()
            emb = self.embedder.embed(text)
            best, sim = self.clusterer.find_best_cluster(domain=domain, embedding=emb)

            if best is None or sim < self.config.clustering.assign_threshold:
                weight = float(self.config.weights.novelty_weight)
            else:
                stats = by_domain.get(domain, {}).get(best.cluster_id)
                if stats is None or stats.attempts < self.config.weights.min_cluster_attempts_for_mastery:
                    # Under-covered cluster; encourage sampling.
                    weight = 1.0 + float(self.config.weights.coverage_weight)
                else:
                    mastery_deficit = max(0.0, 1.0 - float(stats.pass_rate))
                    weight = 1.0 + (mastery_deficit * float(self.config.weights.mastery_weight))
                    # Coverage bonus: 1/sqrt(attempts)
                    weight += float(self.config.weights.coverage_weight) * (1.0 / (stats.attempts ** 0.5))

            weights[scenario.id] = min(float(self.config.weights.max_scenario_weight), float(weight))

        return weights

    def write_generation_report(
        self,
        *,
        run_id: str,
        generation: int,
        scenarios: list[Scenario],
        out_path: Path,
    ) -> None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        weights = self.compute_external_scenario_weights(run_id=run_id, scenarios=scenarios)

        # Collect clusters + stats per domain for debugging.
        clusters_out: dict[str, list[dict[str, Any]]] = {}
        for s in scenarios:
            domain = s.domain.value if hasattr(s.domain, "value") else str(s.domain)
            if domain in clusters_out:
                continue
            clusters = self.store.list_clusters(domain=domain, embed_model=self.embedder.info().model_id)
            stats = self.store.cluster_stats(run_id=run_id, domain=domain, source_type="scenario")
            clusters_out[domain] = [
                {
                    "cluster_id": c.cluster_id,
                    "label": c.label,
                    "size": c.size,
                    "attempts": stats.get(c.cluster_id).attempts if c.cluster_id in stats else 0,
                    "pass_rate": stats.get(c.cluster_id).pass_rate if c.cluster_id in stats else None,
                    "avg_research_actions_total": stats.get(c.cluster_id).avg_research_actions_total
                    if c.cluster_id in stats
                    else None,
                    "avg_docs_actions_total": stats.get(c.cluster_id).avg_docs_actions_total
                    if c.cluster_id in stats
                    else None,
                    "avg_error_events_total": stats.get(c.cluster_id).avg_error_events_total
                    if c.cluster_id in stats
                    else None,
                }
                for c in clusters
            ]

        report = {
            "run_id": run_id,
            "generation": generation,
            "embed_model": self.embedder.info().model_id,
            "assign_threshold": self.config.clustering.assign_threshold,
            "weights": weights,
            "clusters": clusters_out,
        }
        out_path.write_text(json.dumps(report, indent=2, sort_keys=True))


def _latest_archive_dir(run_dir: Path, genome_id: str, scenario_id: str) -> Path | None:
    bench_dir = run_dir / "workcells" / genome_id / scenario_id
    archives_dir = bench_dir / "archives"
    if not archives_dir.exists():
        return None
    archives = [p for p in archives_dir.iterdir() if p.is_dir()]
    if not archives:
        return None
    # Prefer most recently modified archive.
    archives.sort(key=lambda p: p.stat().st_mtime)
    return archives[-1]


def _telemetry_discovery_counts(telemetry_path: Path) -> tuple[int, int, int]:
    """
    Best-effort extraction of research/discovery signals from telemetry.

    Returns:
      (research_actions_total, docs_actions_total, error_events_total)
    """
    research_actions_total = 0
    docs_actions_total = 0
    error_events_total = 0

    try:
        with telemetry_path.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    event = json.loads(line)
                except Exception:
                    continue

                event_type = str(event.get("type") or "")
                if event_type == "error":
                    error_events_total += 1
                    continue

                if event_type == "tool_call":
                    tool = str(event.get("tool") or "")
                    tl = tool.lower()
                    if any(x in tl for x in ("search", "retrieve", "docs", "manual", "reference", "crawl", "scrape", "web")):
                        research_actions_total += 1
                    if any(x in tl for x in ("docs", "manual", "reference")):
                        docs_actions_total += 1
                    continue

                if event_type == "bash_command":
                    cmd = str(event.get("command") or "")
                    cl = cmd.lower().lstrip()
                    if cl.startswith("rg ") or "ripgrep" in cl:
                        research_actions_total += 1
                    if cl.startswith("curl ") or cl.startswith("wget "):
                        research_actions_total += 1
                    continue

                if event_type == "file_read":
                    path = str(event.get("path") or "")
                    pl = path.lower()
                    if "/docs/" in pl or pl.endswith(".md") or pl.endswith(".pdf"):
                        research_actions_total += 1
                        docs_actions_total += 1
    except Exception:
        return 0, 0, 0

    return research_actions_total, docs_actions_total, error_events_total
