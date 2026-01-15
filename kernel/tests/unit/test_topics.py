import math

from cyntra.eval.bench.schema import Domain, Scenario, TaskConfig
from cyntra.cognition.evolve.curriculum import CurriculumController
from cyntra.cognition.topics.config import (
    TopicClusteringConfig,
    TopicEmbeddingConfig,
    TopicStoreConfig,
    TopicSystemConfig,
    TopicWeightsConfig,
)
from cyntra.cognition.topics.embedding import hash_bow_embedding
from cyntra.cognition.topics.models import TopicCandidate, TopicRunContext, utc_now_iso
from cyntra.cognition.topics.system import TopicSystem


def _dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=False))


def test_hash_embedding_deterministic_and_overlap_driven():
    emb1 = hash_bow_embedding("scheduler bug fix", dim=64)
    emb2 = hash_bow_embedding("scheduler bug fix", dim=64)
    assert emb1 == emb2

    overlap = _dot(
        hash_bow_embedding("scheduler bug fix", dim=64),
        hash_bow_embedding("fix scheduler bug", dim=64),
    )
    disjoint = _dot(
        hash_bow_embedding("scheduler bug fix", dim=64),
        hash_bow_embedding("render pbr textures", dim=64),
    )
    assert overlap > disjoint


def test_topic_clusterer_groups_similar_candidates(tmp_path):
    cfg = TopicSystemConfig(
        store=TopicStoreConfig(db_path=tmp_path / "topics.db"),
        embedding=TopicEmbeddingConfig(provider="hash", hash_dim=64),
        clustering=TopicClusteringConfig(assign_threshold=0.15, max_keywords=8),
    )
    system = TopicSystem(config=cfg)
    try:
        ctx = TopicRunContext(
            run_id="run1",
            generation=0,
            genome_id="g1",
            scenario_id="s1",
            domain="code",
            passed=False,
        )

        c1 = TopicCandidate(
            candidate_id="cand1",
            domain="code",
            source_type="scenario",
            source_ref="s1",
            text="Scheduler: fix race condition in dispatcher",
            keywords=["scheduler", "race", "dispatcher"],
            created_at=utc_now_iso(),
            context=ctx,
        )
        c2 = TopicCandidate(
            candidate_id="cand2",
            domain="code",
            source_type="scenario",
            source_ref="s2",
            text="Dispatcher: scheduler race condition fix",
            keywords=["dispatcher", "scheduler", "race"],
            created_at=utc_now_iso(),
            context=ctx,
        )

        cl1, _ = system.clusterer.ingest_candidate(c1)
        cl2, _ = system.clusterer.ingest_candidate(c2)
        assert cl1 == cl2
    finally:
        system.close()


def test_topic_mastery_increases_weight_for_failing_clusters(tmp_path):
    cfg = TopicSystemConfig(
        store=TopicStoreConfig(db_path=tmp_path / "topics.db"),
        embedding=TopicEmbeddingConfig(provider="hash", hash_dim=64),
        clustering=TopicClusteringConfig(assign_threshold=0.2),
        weights=TopicWeightsConfig(
            novelty_weight=1.4,
            mastery_weight=1.0,
            coverage_weight=0.5,
            max_scenario_weight=3.0,
            min_cluster_attempts_for_mastery=3,
        ),
    )
    system = TopicSystem(config=cfg)
    try:
        s_fail = Scenario(
            id="code-scheduler-001",
            name="Fix scheduler race condition",
            domain=Domain.CODE,
            task=TaskConfig(prompt="Fix the scheduler race condition in the dispatcher."),
        )
        s_pass = Scenario(
            id="code-docs-001",
            name="Update docs formatting",
            domain=Domain.CODE,
            task=TaskConfig(prompt="Reformat the documentation and update headings."),
        )

        scenarios_by_id = {s_fail.id: s_fail, s_pass.id: s_pass}

        def _ge(genome_id: str, scenario: Scenario, passed: bool) -> dict:
            return {
                "genome_id": genome_id,
                "scenario_results": [
                    {
                        "scenario_id": scenario.id,
                        "passed": passed,
                        "score": 1.0 if passed else 0.0,
                        "time_seconds": 1.0,
                        "tokens_used": 100,
                        "cost_usd": 0.01,
                    }
                ],
            }

        # 3 failing attempts for the scheduler topic.
        system.ingest_generation(
            run_id="run1",
            generation=0,
            genome_evaluations=[
                _ge("g1", s_fail, False),
                _ge("g2", s_fail, False),
                _ge("g3", s_fail, False),
                _ge("g4", s_pass, True),
                _ge("g5", s_pass, True),
                _ge("g6", s_pass, True),
            ],
            scenarios_by_id=scenarios_by_id,
            run_dir=tmp_path,  # no archives, scenario text only
        )

        weights = system.compute_external_scenario_weights(run_id="run1", scenarios=[s_fail, s_pass])
        assert weights[s_fail.id] > weights[s_pass.id]
        assert weights[s_fail.id] >= 1.0
        assert weights[s_pass.id] >= 0.0
    finally:
        system.close()


def test_curriculum_external_weights_are_applied():
    controller = CurriculumController(state_path=None)

    s1 = Scenario(id="s1", name="A", domain=Domain.CODE, task=TaskConfig(prompt="a"))
    s2 = Scenario(id="s2", name="B", domain=Domain.CODE, task=TaskConfig(prompt="b"))

    controller.set_external_weights({"s1": 2.0})
    w1 = controller.get_scenario_weight(s1, strategy="weighted")
    w2 = controller.get_scenario_weight(s2, strategy="weighted")
    assert math.isclose(w1, 2.0, rel_tol=0, abs_tol=1e-9)
    assert math.isclose(w2, 1.0, rel_tol=0, abs_tol=1e-9)

